-- WhatsApp is now a required contact field only. It is no longer verified by code
-- and must not gate professional profile approval or panel access.
DROP TRIGGER IF EXISTS require_whatsapp_for_professional_approval ON public.profiles;
DROP FUNCTION IF EXISTS public.require_whatsapp_for_professional_approval();

-- Remove the manual-confirmation RPC introduced for the retired admin control.
DROP FUNCTION IF EXISTS public.whatsapp_validation_admin_confirm(uuid);
