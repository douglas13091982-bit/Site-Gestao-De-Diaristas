-- Persist the professional's state directly on the profile.
-- available_cities remains responsible for enabling customer city selection.
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS state text;

-- Backfill existing profiles from their current city registration when possible.
UPDATE public.profiles AS p
SET state = ac.state
FROM public.available_cities AS ac
WHERE p.city_slug = ac.slug
  AND (p.state IS NULL OR btrim(p.state) = '');
