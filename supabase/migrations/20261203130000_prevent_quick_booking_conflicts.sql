CREATE FUNCTION public.professional_has_booking_conflict(
  professional uuid, service_date date, service_start text, service_hours numeric, excluded_booking bigint
)
RETURNS boolean
LANGUAGE sql
STABLE
SET search_path = ''
AS $$
  SELECT CASE
    WHEN service_start IS NULL OR service_start !~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$' THEN false
    ELSE EXISTS (
    SELECT 1
    FROM public.bookings b
    WHERE b.professional_id = professional
      AND b.id <> excluded_booking
      AND b.booking_date = service_date
      AND b.payment_status = 'paid'
      AND b.status IN ('confirmed', 'in_progress', 'awaiting_client_confirmation')
      AND (
        CASE WHEN b.start_time ~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$'
          THEN extract(epoch FROM b.start_time::time) END
      ) < extract(epoch FROM service_start::time)
          + (service_hours + CASE WHEN service_hours > 4 AND service_start::time = '08:00'::time THEN 1 ELSE 0 END) * 3600
      AND extract(epoch FROM service_start::time) < (
        CASE WHEN b.start_time ~ '^(0[0-9]|1[0-9]|2[0-3]):[0-5][0-9](:[0-5][0-9])?$'
          THEN extract(epoch FROM b.start_time::time)
            + (b.duration_hours + CASE WHEN b.duration_hours > 4 AND b.start_time::time = '08:00'::time THEN 1 ELSE 0 END) * 3600
        END
      )
  ) END;
$$;
REVOKE ALL ON FUNCTION public.professional_has_booking_conflict(uuid, date, text, numeric, bigint)
FROM PUBLIC, anon, authenticated;

CREATE OR REPLACE FUNCTION public.distribute_booking_offers()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.professional_id IS NULL AND NEW.status = 'pending' AND NEW.payment_status = 'paid' THEN
    INSERT INTO public.booking_offers (booking_id, professional_id, status, notified_at)
    SELECT NEW.id, p.id, 'pending', now()
    FROM public.profiles p
    WHERE p.is_professional = true
      AND p.is_available = true
      AND (p.suspended_until IS NULL OR p.suspended_until < now())
      AND (NEW.city_slug IS NULL OR p.city_slug = NEW.city_slug)
      AND public.professional_can_take_slot(p.id, NEW.booking_date, NEW.start_time, NEW.duration_hours)
      AND NOT public.professional_has_booking_conflict(p.id, NEW.booking_date, NEW.start_time, NEW.duration_hours, NEW.id)
    ON CONFLICT (booking_id, professional_id) DO NOTHING;
  END IF;
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.on_offer_accepted()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  booking public.bookings%ROWTYPE;
BEGIN
  IF NEW.status = 'accepted' AND OLD.status IS DISTINCT FROM 'accepted' THEN
    IF OLD.status IS DISTINCT FROM 'pending' THEN
      RAISE EXCEPTION 'Esta oferta não está mais disponível.' USING ERRCODE = '23514';
    END IF;

    SELECT * INTO booking FROM public.bookings WHERE id = NEW.booking_id FOR UPDATE;
    IF NOT FOUND OR booking.professional_id IS NOT NULL
      OR booking.payment_status IS DISTINCT FROM 'paid' OR booking.status IS DISTINCT FROM 'pending' THEN
      RAISE EXCEPTION 'Esta oferta não está mais disponível.' USING ERRCODE = '23514';
    END IF;

    -- Serialize acceptance of different bookings by the same professional.
    PERFORM pg_catalog.pg_advisory_xact_lock(
      pg_catalog.hashtextextended('gersepa:quick-booking:' || NEW.professional_id::text, 0)
    );
    IF NOT EXISTS (
      SELECT 1 FROM public.profiles p
      WHERE p.id = NEW.professional_id
        AND p.is_professional = true
        AND p.is_available = true
        AND (p.suspended_until IS NULL OR p.suspended_until < now())
        AND (booking.city_slug IS NULL OR p.city_slug = booking.city_slug)
    ) THEN
      RAISE EXCEPTION 'Este pedido não está disponível para o seu perfil.' USING ERRCODE = '23514';
    END IF;
    IF NOT public.professional_can_take_slot(NEW.professional_id, booking.booking_date, booking.start_time, booking.duration_hours) THEN
      RAISE EXCEPTION 'O pedido está fora do seu horário de atendimento.' USING ERRCODE = '23514';
    END IF;
    IF public.professional_has_booking_conflict(
      NEW.professional_id, booking.booking_date, booking.start_time, booking.duration_hours, booking.id
    ) THEN
      RAISE EXCEPTION 'Você já tem um agendamento que ocupa esse horário.' USING ERRCODE = '23514';
    END IF;

    UPDATE public.bookings
    SET professional_id = NEW.professional_id, status = 'confirmed', updated_at = now()
    WHERE id = booking.id;

    UPDATE public.booking_offers
    SET status = 'expired', updated_at = now()
    WHERE booking_id = booking.id AND id <> NEW.id AND status = 'pending';
    NEW.responded_at := now();
  ELSIF NEW.status = 'rejected' AND OLD.status IS DISTINCT FROM 'rejected' THEN
    NEW.responded_at := now();
  END IF;
  RETURN NEW;
END;
$$;

CREATE FUNCTION public.respond_to_booking_offer(p_offer_id bigint, p_status text)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  target_booking bigint;
BEGIN
  IF actor IS NULL OR p_status IS NULL OR p_status NOT IN ('accepted', 'rejected') THEN
    RAISE EXCEPTION 'Resposta de oferta inválida.' USING ERRCODE = '42501';
  END IF;

  SELECT booking_id INTO target_booking
  FROM public.booking_offers
  WHERE id = p_offer_id AND professional_id = actor AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Esta oferta não está mais disponível.' USING ERRCODE = '23514';
  END IF;

  -- Take the booking lock before the offer lock. Competing offers can then be
  -- expired by the winning transaction while other responders wait here.
  PERFORM 1 FROM public.bookings WHERE id = target_booking FOR UPDATE;
  UPDATE public.booking_offers
  SET status = p_status, updated_at = now()
  WHERE id = p_offer_id AND booking_id = target_booking AND professional_id = actor AND status = 'pending';
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Esta oferta não está mais disponível.' USING ERRCODE = '23514';
  END IF;
END;
$$;
REVOKE ALL ON FUNCTION public.respond_to_booking_offer(bigint, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.respond_to_booking_offer(bigint, text) TO authenticated;

CREATE OR REPLACE FUNCTION public.cancel_professional_booking(booking_id bigint)
RETURNS text
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
  actor uuid := auth.uid();
  next_status text;
BEGIN
  IF actor IS NULL THEN
    RAISE EXCEPTION 'Faça login para cancelar um serviço.' USING ERRCODE = '42501';
  END IF;

  UPDATE public.bookings b
  SET status = 'cancelled'
  WHERE b.id = booking_id
    AND b.professional_id = actor
    AND b.payment_status = 'paid'
    AND b.status IN ('confirmed', 'in_progress')
  RETURNING b.status INTO next_status;

  IF NOT FOUND THEN
    RAISE EXCEPTION 'Somente serviços pagos e em aberto podem ser cancelados pela diarista responsável.' USING ERRCODE = '42501';
  END IF;

  -- Each newly inserted offer already generates an in-app notification.
  RETURN next_status;
END;
$$;
