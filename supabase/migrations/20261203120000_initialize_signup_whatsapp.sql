-- Copy the authentication phone while the account and profile are being created.
-- Profile contact numbers remain editable afterward.
CREATE FUNCTION public.initialize_profile_whatsapp()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
  IF NEW.phone IS NULL OR NEW.phone = '' THEN
    SELECT public.whatsapp_normalize(u.phone)
      INTO NEW.phone
    FROM auth.users AS u
    WHERE u.id = NEW.id;
  END IF;
  RETURN NEW;
END;
$$;

REVOKE EXECUTE ON FUNCTION public.initialize_profile_whatsapp() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER initialize_profile_whatsapp
BEFORE INSERT ON public.profiles
FOR EACH ROW EXECUTE FUNCTION public.initialize_profile_whatsapp();

UPDATE public.profiles AS p
SET phone = public.whatsapp_normalize(u.phone)
FROM auth.users AS u
WHERE p.id = u.id
  AND (p.phone IS NULL OR p.phone = '')
  AND public.whatsapp_normalize(u.phone) IS NOT NULL;
