-- One source of truth for completed cleanings across admin, professional dashboard and public catalog.
-- A cleaning is counted only when its booking status is exactly "completed".
CREATE OR REPLACE FUNCTION public.get_public_professional_booking_counts()
RETURNS TABLE (
  professional_id uuid,
  total_bookings bigint
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    b.professional_id,
    COUNT(*)::bigint AS total_bookings
  FROM public.bookings AS b
  INNER JOIN public.profiles AS p
    ON p.id = b.professional_id
  WHERE b.status = 'completed'
    AND p.is_professional = true
  GROUP BY b.professional_id;
$$;

REVOKE ALL ON FUNCTION public.get_public_professional_booking_counts() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_public_professional_booking_counts() TO anon, authenticated;
