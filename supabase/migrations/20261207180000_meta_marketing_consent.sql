-- Consentimento e identificadores de atribuição de publicidade da Meta por agendamento.
-- O padrão é false: registros antigos e novos sem escolha explícita não são enviados à Meta.
ALTER TABLE public.bookings
  ADD COLUMN IF NOT EXISTS marketing_consent boolean NOT NULL DEFAULT false,
  ADD COLUMN IF NOT EXISTS marketing_consent_at timestamptz,
  ADD COLUMN IF NOT EXISTS meta_fbc text,
  ADD COLUMN IF NOT EXISTS meta_fbp text,
  ADD COLUMN IF NOT EXISTS meta_client_user_agent text;

COMMENT ON COLUMN public.bookings.marketing_consent IS
  'Consentimento explícito do cliente para cookies e medição de publicidade da Meta.';
COMMENT ON COLUMN public.bookings.marketing_consent_at IS
  'Data/hora do registro do consentimento de publicidade da Meta.';
