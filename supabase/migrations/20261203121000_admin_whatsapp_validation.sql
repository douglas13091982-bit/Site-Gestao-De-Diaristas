ALTER TABLE public.whatsapp_manual_checks
  ADD COLUMN issued_at timestamptz,
  ADD COLUMN attempts integer NOT NULL DEFAULT 0;

-- Existing verified numbers stay valid. Previously self-generated codes expire.
UPDATE public.whatsapp_manual_checks SET code = '', expires_at = now()
WHERE verified_at IS NULL;

CREATE OR REPLACE FUNCTION public.whatsapp_manual_request()
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  professional uuid := auth.uid();
  number text;
BEGIN
  SELECT public.whatsapp_normalize(phone) INTO number
  FROM public.profiles WHERE id = professional AND is_professional FOR UPDATE;
  IF number IS NULL THEN RAISE EXCEPTION 'Salve um WhatsApp válido no perfil.'; END IF;
  IF EXISTS (
    SELECT 1 FROM auth.users u WHERE u.id = professional
      AND NULLIF(u.phone, '') IS NOT NULL
      AND public.whatsapp_normalize(u.phone) IS DISTINCT FROM number
  ) THEN
    RAISE EXCEPTION 'Salve no perfil o mesmo WhatsApp usado para entrar.';
  END IF;
  IF EXISTS (SELECT 1 FROM public.whatsapp_manual_checks
             WHERE phone = number AND verified_at IS NOT NULL AND professional_id <> professional) THEN
    RAISE EXCEPTION 'Este WhatsApp já foi confirmado em outra conta.';
  END IF;

  INSERT INTO public.whatsapp_manual_checks (professional_id, phone, code, expires_at)
  VALUES (professional, number, '', now())
  ON CONFLICT (professional_id) DO UPDATE
    SET phone = excluded.phone, code = '', expires_at = now(), issued_at = NULL, attempts = 0
    WHERE whatsapp_manual_checks.verified_at IS NULL
      AND (whatsapp_manual_checks.expires_at <= now() OR whatsapp_manual_checks.attempts >= 5);
  RETURN 'requested';
END;
$$;

CREATE FUNCTION public.whatsapp_validation_state(p_id uuid)
RETURNS text LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF auth.uid() IS NULL OR (auth.uid() <> p_id AND NOT public.has_role(auth.uid(), 'admin')) THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  RETURN COALESCE((
    SELECT CASE
      WHEN c.verified_at IS NOT NULL THEN 'verified'
      WHEN c.issued_at IS NULL THEN 'requested'
      WHEN c.expires_at <= now() OR c.attempts >= 5 THEN 'expired'
      ELSE 'issued'
    END
    FROM public.whatsapp_manual_checks c
    JOIN public.profiles p ON p.id = c.professional_id
    WHERE p.id = p_id AND c.phone = public.whatsapp_normalize(p.phone)
  ), 'unrequested');
END;
$$;

CREATE FUNCTION public.whatsapp_validation_issue(p_id uuid)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  number text;
  pin text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;
  SELECT public.whatsapp_normalize(phone) INTO number
  FROM public.profiles WHERE id = p_id AND is_professional FOR UPDATE;
  IF number IS NULL THEN RAISE EXCEPTION 'WhatsApp inválido.'; END IF;

  pin := lpad(((('x' || left(gen_random_uuid()::text, 8))::bit(32)::bigint) % 1000000)::text, 6, '0');
  UPDATE public.whatsapp_manual_checks
  SET code = CASE WHEN issued_at IS NOT NULL AND expires_at > now() AND attempts < 5 THEN code ELSE pin END,
      issued_at = CASE WHEN issued_at IS NOT NULL AND expires_at > now() AND attempts < 5 THEN issued_at ELSE now() END,
      expires_at = CASE WHEN issued_at IS NOT NULL AND expires_at > now() AND attempts < 5 THEN expires_at ELSE now() + interval '30 minutes' END,
      attempts = CASE WHEN issued_at IS NOT NULL AND expires_at > now() AND attempts < 5 THEN attempts ELSE 0 END
  WHERE professional_id = p_id AND phone = number AND verified_at IS NULL
  RETURNING code INTO pin;
  IF NOT FOUND THEN RAISE EXCEPTION 'Nenhuma solicitação pendente para este WhatsApp.'; END IF;
  RETURN jsonb_build_object('phone', number, 'code', pin);
END;
$$;

CREATE FUNCTION public.whatsapp_validation_verify(p_code text)
RETURNS boolean LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
DECLARE
  professional uuid := auth.uid();
  number text;
  check_row public.whatsapp_manual_checks%ROWTYPE;
BEGIN
  IF p_code IS NULL OR p_code !~ '^[0-9]{6}$' THEN RETURN false; END IF;
  SELECT public.whatsapp_normalize(phone) INTO number
  FROM public.profiles WHERE id = professional AND is_professional FOR UPDATE;
  SELECT * INTO check_row FROM public.whatsapp_manual_checks
  WHERE professional_id = professional AND phone = number FOR UPDATE;
  IF NOT FOUND OR check_row.issued_at IS NULL OR check_row.verified_at IS NOT NULL
      OR check_row.expires_at <= now() OR check_row.attempts >= 5 THEN RETURN false; END IF;
  IF check_row.code <> p_code THEN
    UPDATE public.whatsapp_manual_checks SET attempts = attempts + 1 WHERE professional_id = professional;
    RETURN false;
  END IF;
  UPDATE public.whatsapp_manual_checks SET verified_at = now(), code = '' WHERE professional_id = professional;
  RETURN true;
EXCEPTION WHEN unique_violation THEN
  RETURN false;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.whatsapp_manual_confirm(uuid,text,text) FROM PUBLIC, anon, authenticated;
REVOKE EXECUTE ON FUNCTION public.whatsapp_validation_state(uuid), public.whatsapp_validation_issue(uuid), public.whatsapp_validation_verify(text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.whatsapp_validation_state(uuid), public.whatsapp_validation_issue(uuid), public.whatsapp_validation_verify(text) TO authenticated;

-- Approval for the directory requires a confirmed number. A changed number
-- clears the approval so an unverified contact cannot inherit it.
CREATE FUNCTION public.require_whatsapp_for_professional_approval()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' AND NEW.is_professional AND OLD.is_professional
      AND public.whatsapp_normalize(OLD.phone) IS DISTINCT FROM public.whatsapp_normalize(NEW.phone) THEN
    NEW.is_verified := false;
  END IF;
  IF NEW.is_professional AND NEW.is_verified
      AND (TG_OP = 'INSERT' OR NOT OLD.is_verified OR NOT OLD.is_professional)
      AND NOT EXISTS (
        SELECT 1 FROM public.whatsapp_manual_checks c
        WHERE c.professional_id = NEW.id AND c.verified_at IS NOT NULL
          AND c.phone = public.whatsapp_normalize(NEW.phone)
      ) THEN
    RAISE EXCEPTION 'Confirme o WhatsApp antes de aprovar o perfil profissional.';
  END IF;
  RETURN NEW;
END;
$$;
REVOKE EXECUTE ON FUNCTION public.require_whatsapp_for_professional_approval() FROM PUBLIC, anon, authenticated;
CREATE TRIGGER require_whatsapp_for_professional_approval
BEFORE INSERT OR UPDATE OF phone, is_verified, is_professional ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.require_whatsapp_for_professional_approval();
