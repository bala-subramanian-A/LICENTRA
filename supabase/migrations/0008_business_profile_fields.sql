
-- LICENTRA: Extend business profiles to preserve frontend form data.

-- 1. Add business profile fields.
ALTER TABLE public.businesses
    ADD COLUMN IF NOT EXISTS legal_name text,
    ADD COLUMN IF NOT EXISTS food_category text,
    ADD COLUMN IF NOT EXISTS food_category_summary text,
    ADD COLUMN IF NOT EXISTS annual_turnover_band text,
    ADD COLUMN IF NOT EXISTS contact_email text,
    ADD COLUMN IF NOT EXISTS contact_phone text;

-- 2. Accept the frontend's combined trust/society option.
ALTER TABLE public.businesses
    DROP CONSTRAINT IF EXISTS chk_businesses_legal_structure;

ALTER TABLE public.businesses
    ADD CONSTRAINT chk_businesses_legal_structure
    CHECK (
        legal_structure IN (
            'proprietorship',
            'partnership',
            'llp',
            'private_limited',
            'public_limited',
            'opc',
            'huf',
            'cooperative',
            'trust',
            'society',
            'trust_or_society',
            'other'
        )
    );

-- 3. Keep onboarding categories separate from regulatory activities.
ALTER TABLE public.businesses
    ADD CONSTRAINT chk_businesses_food_category
    CHECK (
        food_category IS NULL OR food_category IN (
            'cloud_kitchen',
            'restaurant_cafe',
            'bakery_confectionery',
            'dairy_processing',
            'packaged_foods_manufacturing',
            'wholesale_distribution',
            'retail_grocery',
            'catering_events'
        )
    );

-- 4. Grant authenticated users access to the new fields.
-- Existing SELECT permission already covers all columns.
GRANT INSERT (
    legal_name,
    food_category,
    food_category_summary,
    annual_turnover_band,
    contact_email,
    contact_phone
)
ON TABLE public.businesses TO authenticated;

GRANT UPDATE (
    legal_name,
    food_category,
    food_category_summary,
    annual_turnover_band,
    contact_email,
    contact_phone
)
ON TABLE public.businesses TO authenticated;
