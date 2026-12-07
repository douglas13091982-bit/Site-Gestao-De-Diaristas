-- Identificação de clientes pessoa física e pessoa jurídica (empresa/condomínio).
ALTER TABLE public.profiles
  ADD COLUMN IF NOT EXISTS customer_type text NOT NULL DEFAULT 'individual',
  ADD COLUMN IF NOT EXISTS business_category text,
  ADD COLUMN IF NOT EXISTS company_name text,
  ADD COLUMN IF NOT EXISTS cnpj text;

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_customer_type_check,
  ADD CONSTRAINT profiles_customer_type_check
    CHECK (customer_type IN ('individual', 'business'));

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_business_category_check,
  ADD CONSTRAINT profiles_business_category_check
    CHECK (business_category IS NULL OR business_category IN ('company', 'condominium'));

ALTER TABLE public.profiles
  DROP CONSTRAINT IF EXISTS profiles_business_data_check,
  ADD CONSTRAINT profiles_business_data_check
    CHECK (
      customer_type <> 'business'
      OR (
        is_professional = false
        AND business_category IS NOT NULL
        AND NULLIF(trim(company_name), '') IS NOT NULL
        AND cnpj IS NOT NULL
        AND cnpj ~ '^[0-9]{14}
      )
    );

CREATE INDEX IF NOT EXISTS profiles_customer_type_idx
  ON public.profiles (customer_type, business_category)
  WHERE is_professional = false;

      )
    );

CREATE INDEX IF NOT EXISTS profiles_customer_type_idx
  ON public.profiles (customer_type, business_category)
  WHERE is_professional = false;
