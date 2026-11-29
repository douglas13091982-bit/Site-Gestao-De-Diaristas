ALTER TABLE public.bookings ADD COLUMN IF NOT EXISTS dashboard_completed_at timestamptz;

CREATE OR REPLACE FUNCTION public.track_dashboard_booking_completion()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF TG_OP = 'INSERT' THEN
    NEW.dashboard_completed_at := NULL;
  ELSE
    NEW.dashboard_completed_at := OLD.dashboard_completed_at;
    IF NEW.status IS NOT DISTINCT FROM OLD.status THEN RETURN NEW; END IF;
  END IF;

  IF NEW.status = 'completed' THEN
    PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('gersepa:dashboard:completion', 0));
    NEW.dashboard_completed_at := clock_timestamp();
  END IF;
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bookings_track_dashboard_completion ON public.bookings;
CREATE TRIGGER trg_bookings_track_dashboard_completion
BEFORE INSERT OR UPDATE ON public.bookings
FOR EACH ROW EXECUTE FUNCTION public.track_dashboard_booking_completion();

CREATE OR REPLACE FUNCTION public.reset_admin_dashboard_metric(metric text)
RETURNS timestamptz
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  setting text;
  cutoff timestamptz;
BEGIN
  IF NOT coalesce(public.has_role(auth.uid(), 'admin'), false) THEN
    RAISE EXCEPTION 'Apenas administradores podem zerar indicadores.' USING ERRCODE = '42501';
  END IF;

  setting := CASE metric WHEN 'revenue' THEN 'admin_dashboard_revenue_since'
    WHEN 'commission' THEN 'admin_dashboard_commission_since' END;
  IF setting IS NULL THEN
    RAISE EXCEPTION 'Indicador inválido.' USING ERRCODE = '22023';
  END IF;

  PERFORM pg_catalog.pg_advisory_xact_lock(pg_catalog.hashtextextended('gersepa:dashboard:completion', 0));
  cutoff := clock_timestamp();
  INSERT INTO public.app_settings (setting_key, setting_value, is_public)
  VALUES (setting, cutoff::text, false)
  ON CONFLICT (setting_key) DO UPDATE
    SET setting_value = excluded.setting_value, is_public = false;
  RETURN cutoff;
END;
$$;

CREATE OR REPLACE FUNCTION public.get_admin_dashboard_totals()
RETURNS TABLE(revenue numeric, commission_base numeric, revenue_since timestamptz, commission_since timestamptz)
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
    c.revenue_start, c.commission_start
  FROM cutoffs c
  LEFT JOIN public.bookings b ON b.status = 'completed'
  GROUP BY c.revenue_start, c.commission_start;
END;
$$;

REVOKE ALL ON FUNCTION public.reset_admin_dashboard_metric(text), public.get_admin_dashboard_totals() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.reset_admin_dashboard_metric(text), public.get_admin_dashboard_totals() TO authenticated;
