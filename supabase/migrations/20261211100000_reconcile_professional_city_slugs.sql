-- Reattach professionals to an already enabled city record when a duplicate
-- disabled city-uf record was created by the newer profile slug format.
-- Keep the active record's canonical slug so public directory RPCs can find them.
UPDATE public.profiles AS p
SET city_slug = active_city.slug
FROM public.available_cities AS active_city
WHERE p.is_professional IS TRUE
  AND active_city.is_enabled IS TRUE
  AND upper(btrim(active_city.state)) = upper(btrim(p.state))
  AND lower(btrim(active_city.name)) = lower(btrim(p.city))
  AND p.city_slug IS DISTINCT FROM active_city.slug;
