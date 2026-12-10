-- Allow administrators to confirm a professional's WhatsApp manually,
-- without generating or requesting a verification code.
CREATE OR REPLACE FUNCTION public.whatsapp_validation_admin_confirm(p_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  number text;
BEGIN
  IF auth.uid() IS NULL OR NOT public.has_role(auth.uid(), 'admin') THEN
    RAISE EXCEPTION 'Acesso negado';
  END IF;

  SELECT public.whatsapp_normalize(phone) INTO number
  FROM public.profiles
  WHERE id = p_id AND is_professional
  FOR UPDATE;

  IF number IS NULL THEN
    RAISE EXCEPTION 'A profissional não possui um WhatsApp válido cadastrado.';
  END IF;

  IF EXISTS (
    SELECT 1
    FROM public.whatsapp_manual_checks
    WHERE phone = number
      AND verified_at IS NOT NULL
      AND professional_id <> p_id
  ) THEN
    RAISE EXCEPTION 'Este WhatsApp já foi confirmado em outra conta.';
  END IF;

  INSERT INTO public.whatsapp_manual_checks (
    professional_id, phone, code, expires_at, issued_at, verified_at, attempts
  )
  VALUES (p_id, number, '', now(), now(), now(), 0)
  ON CONFLICT (professional_id) DO UPDATE
    SET phone = EXCLUDED.phone,
        code = '',
        expires_at = now(),
        issued_at = now(),
        verified_at = now(),
        attempts = 0;

  RETURN true;
EXCEPTION
  WHEN unique_violation THEN
    RAISE EXCEPTION 'Este WhatsApp já foi confirmado em outra conta.';
END;
$$;

REVOKE ALL ON FUNCTION public.whatsapp_validation_admin_confirm(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.whatsapp_validation_admin_confirm(uuid) TO authenticated;
