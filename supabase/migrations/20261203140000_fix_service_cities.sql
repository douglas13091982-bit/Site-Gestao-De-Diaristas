-- Keep the canonical Joinville row and preserve the old alias as disabled.
DO $$
BEGIN
  IF EXISTS (
    SELECT 1 FROM public.available_cities
    WHERE slug = 'joinville' AND lower(btrim(name)) = 'joinville' AND state = 'SC'
  ) AND EXISTS (
    SELECT 1 FROM public.available_cities
    WHERE slug = 'oinville' AND lower(btrim(name)) = 'joinville' AND state = 'SC'
  ) THEN
    UPDATE public.available_cities
    SET is_enabled = false, manually_disabled = true
    WHERE slug = 'oinville';

    UPDATE public.profiles SET city_slug = 'joinville' WHERE city_slug = 'oinville';
    UPDATE public.bookings SET city_slug = 'joinville' WHERE city_slug = 'oinville';
  END IF;
END;
$$;

CREATE UNIQUE INDEX IF NOT EXISTS available_cities_active_name_state_uidx
ON public.available_cities (lower(btrim(name)), upper(btrim(state)))
WHERE is_enabled = true;

CREATE OR REPLACE FUNCTION public.list_public_professionals(
  _city_slug text DEFAULT NULL,
  _category text DEFAULT NULL,
  _search text DEFAULT NULL,
  _limit int DEFAULT 60
)
RETURNS TABLE (
  id uuid,
  full_name text,
  profile_photo text,
  city text,
  city_slug text,
  bio text,
  rating numeric,
  total_reviews int,
  total_bookings int,
  is_verified boolean,
  is_available boolean,
  profession_category text,
  specialties text[],
  regions text,
  neighborhoods text,
  experience text,
  hourly_rate numeric
)
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT
    p.id, p.full_name, p.profile_photo, p.city, p.city_slug, p.bio,
    p.rating, p.total_reviews, p.total_bookings, p.is_verified, p.is_available,
    p.profession_category, p.specialties, p.regions, p.neighborhoods,
    p.experience, p.hourly_rate
  FROM public.profiles p
  WHERE p.is_professional = true
    AND p.is_verified = true
    AND EXISTS (
      SELECT 1 FROM public.available_cities c
      WHERE c.slug = p.city_slug AND c.is_enabled = true
    )
    AND (_city_slug IS NULL OR p.city_slug = _city_slug)
    AND (_category IS NULL OR p.profession_category = _category)
    AND (_search IS NULL OR p.full_name ILIKE '%' || _search || '%' OR p.city ILIKE '%' || _search || '%')
  ORDER BY p.rating DESC NULLS LAST, p.total_reviews DESC NULLS LAST
  LIMIT GREATEST(1, LEAST(_limit, 200));
$$;
