-- Comissão guardada em cada agendamento.
--
-- Antes: o saldo da diarista era recalculado com a porcentagem ATUAL de
-- app_settings.commission_percentage. Mudar de 20% para 40% reduzia o saldo de todos
-- os serviços já pagos. Agora a porcentagem vigente no momento do pagamento fica
-- gravada em bookings.commission_pct e é ela que vale para o saldo e para o saque.

-- 1. Leitura segura da porcentagem configurada (NULL se ausente ou inválida).
CREATE OR REPLACE FUNCTION public.commission_pct_or_null()
RETURNS numeric
LANGUAGE sql
STABLE SECURITY DEFINER
SET search_path = ''
AS $$
  SELECT CASE
    WHEN btrim(s.setting_value) ~ '^([0-9]+([.][0-9]+)?|[.][0-9]+)$' THEN
      CASE WHEN btrim(s.setting_value)::numeric BETWEEN 0 AND 100
           THEN btrim(s.setting_value)::numeric END
  END
  FROM public.app_settings s
  WHERE s.setting_key = 'commission_percentage';
$$;

-- 2. Versão estrita: nunca assume 20%. Sem configuração válida, falha com mensagem clara.
CREATE OR REPLACE FUNCTION public.current_commission_pct()
RETURNS numeric
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  pct numeric := public.commission_pct_or_null();
BEGIN
  IF pct IS NULL THEN
    RAISE EXCEPTION 'A porcentagem de comissão não está configurada corretamente (0 a 100).'
      USING ERRCODE = '22023';
  END IF;
  RETURN pct;
END;
$$;

-- 3. Coluna que guarda a comissão de cada agendamento.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS commission_pct numeric
  CHECK (commission_pct IS NULL OR (commission_pct >= 0 AND commission_pct <= 100));

-- 4. Grava a porcentagem quando o pagamento é confirmado e impede qualquer alteração
--    manual (cliente e diarista podem atualizar os próprios agendamentos).
--    Se a configuração estiver inválida, o pagamento NÃO é bloqueado: a coluna fica
--    vazia e é preenchida na próxima atualização do agendamento.
CREATE OR REPLACE FUNCTION public.snapshot_booking_commission()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.commission_pct := NULL;
  ELSE
    NEW.commission_pct := OLD.commission_pct;
  END IF;

  IF NEW.payment_status = 'paid' AND NEW.commission_pct IS NULL THEN
    NEW.commission_pct := public.commission_pct_or_null();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bookings_snapshot_commission ON public.bookings;
CREATE TRIGGER trg_bookings_snapshot_commission
BEFORE INSERT OR UPDATE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.snapshot_booking_commission();

-- Agendamentos já pagos (se houver) recebem a porcentagem de hoje.
UPDATE public.bookings
SET commission_pct = public.commission_pct_or_null()
WHERE payment_status = 'paid' AND commission_pct IS NULL;

-- 5. Validação do saque: usa a comissão gravada em cada serviço e arredonda cada
--    serviço para centavos (igual ao que a diarista vê na carteira).
CREATE OR REPLACE FUNCTION public.validate_withdrawal_balance()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  released numeric;
  reserved numeric;
BEGIN
  IF NEW.amount IS NULL OR NEW.amount::text IN ('NaN', 'Infinity', '-Infinity') OR NEW.amount <= 0 THEN
    RAISE EXCEPTION 'Informe um valor de saque válido.' USING ERRCODE = '23514';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended(NEW.professional_id::text, 0));

  SELECT coalesce(sum(greatest(0, round(
           coalesce(total_price, 0) * (100 - coalesce(commission_pct, public.current_commission_pct())) / 100, 2))), 0)
    INTO released
  FROM public.bookings
  WHERE professional_id = NEW.professional_id AND payment_status = 'paid' AND status = 'completed';

  SELECT coalesce(sum(amount), 0) INTO reserved
  FROM public.withdrawal_requests
  WHERE professional_id = NEW.professional_id AND status IN ('pending', 'approved', 'paid');

  IF NEW.amount > round(greatest(0, released - reserved), 2) THEN
    RAISE EXCEPTION 'Valor maior que o saldo disponível para saque.' USING ERRCODE = '23514';
  END IF;
  RETURN NEW;
END;
$$;

-- 6. Aviso de novo pedido para a diarista: sem porcentagem válida, omite o "Você recebe".
CREATE OR REPLACE FUNCTION public.notify_offer_created()
 RETURNS trigger
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  b RECORD;
  pct numeric;
  payout numeric;
BEGIN
  SELECT service_type, city, booking_date, start_time, total_price INTO b FROM public.bookings WHERE id = NEW.booking_id;
  pct := public.commission_pct_or_null();
  payout := CASE WHEN pct IS NULL THEN NULL
                 ELSE round(COALESCE(b.total_price, 0) * (100 - pct) / 100, 2) END;

  INSERT INTO public.notifications (user_id, title, body, link)
  VALUES (
    NEW.professional_id,
    'Novo pedido disponível!',
    COALESCE(b.service_type,'Serviço') || COALESCE(' em '||b.city,'') ||
      COALESCE(' — '||to_char(b.booking_date::date,'DD/MM'),'') ||
      COALESCE(' às '||substring(b.start_time::text from 1 for 5),'') ||
      COALESCE(' — Você recebe R$ '||to_char(payout,'FM999999990.00'),''),
    '/pro/leads'
  );
  RETURN NEW;
END;
$function$;

-- 7. Totais do painel: só serviços concluídos E pagos (igual à carteira) e a comissão
--    soma a porcentagem gravada em cada serviço.
DROP FUNCTION IF EXISTS public.get_admin_dashboard_totals();
CREATE FUNCTION public.get_admin_dashboard_totals()
RETURNS TABLE(revenue numeric, commission_base numeric, commission_amount numeric, revenue_since timestamptz, commission_since timestamptz)
LANGUAGE plpgsql
STABLE SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NOT coalesce(public.has_role(auth.uid(), 'admin'), false) THEN
    RAISE EXCEPTION 'Apenas administradores podem consultar os indicadores.' USING ERRCODE = '42501';
  END IF;

  RETURN QUERY
  WITH cutoffs AS (
    SELECT
      (SELECT s.setting_value::timestamptz FROM public.app_settings s WHERE s.setting_key = 'admin_dashboard_revenue_since') AS revenue_start,
      (SELECT s.setting_value::timestamptz FROM public.app_settings s WHERE s.setting_key = 'admin_dashboard_commission_since') AS commission_start
  )
  SELECT
    coalesce(sum(b.total_price) FILTER (WHERE c.revenue_start IS NULL OR b.dashboard_completed_at > c.revenue_start), 0),
    coalesce(sum(b.total_price) FILTER (WHERE c.commission_start IS NULL OR b.dashboard_completed_at > c.commission_start), 0),
    coalesce(sum(round(b.total_price * coalesce(b.commission_pct, public.current_commission_pct()) / 100, 2))
             FILTER (WHERE c.commission_start IS NULL OR b.dashboard_completed_at > c.commission_start), 0),
    c.revenue_start, c.commission_start
  FROM cutoffs c
  LEFT JOIN public.bookings b ON b.status = 'completed' AND b.payment_status = 'paid'
  GROUP BY c.revenue_start, c.commission_start;
END;
$$;

REVOKE ALL ON FUNCTION public.get_admin_dashboard_totals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.get_admin_dashboard_totals() TO authenticated;
