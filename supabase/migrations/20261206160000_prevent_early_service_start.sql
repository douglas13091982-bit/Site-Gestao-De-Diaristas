-- Impede que a diarista inicie um serviço antes da data e hora agendadas.
-- A validação no banco protege também chamadas diretas à API, fora da interface.

CREATE OR REPLACE FUNCTION public.prevent_early_booking_start()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
BEGIN
  IF NEW.status = 'in_progress'
     AND OLD.status IS DISTINCT FROM 'in_progress'
     AND auth.uid() = OLD.professional_id THEN

    IF OLD.booking_date IS NULL OR OLD.start_time IS NULL THEN
      RAISE EXCEPTION 'Não é possível iniciar: o agendamento não possui data e horário definidos.'
        USING ERRCODE = '23514';
    END IF;

    IF (OLD.booking_date::date + OLD.start_time::time)
       > (now() AT TIME ZONE 'America/Sao_Paulo') THEN
      RAISE EXCEPTION 'Este serviço só pode ser iniciado na data e a partir do horário agendados.'
        USING ERRCODE = '23514';
    END IF;
  END IF;

  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS trg_bookings_prevent_early_start ON public.bookings;
CREATE TRIGGER trg_bookings_prevent_early_start
BEFORE UPDATE OF status ON public.bookings
FOR EACH ROW
EXECUTE FUNCTION public.prevent_early_booking_start();
