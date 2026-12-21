-- 0009_fssai_assessment_documents_reports.sql
-- Versioned FSSAI questionnaire catalog, user business document uploads + private storage,
-- pre-filled FSSAI Form A / Form B packet tracking, and initial FSSAI 2026.1 draft rule-set seed.

-- 1. Versioned questionnaire catalog
CREATE TABLE IF NOT EXISTS public.questionnaire_versions (
    regulatory_domain text NOT NULL DEFAULT 'fssai',
    questionnaire_version text NOT NULL,
    title text NOT NULL,
    description text,
    is_active boolean NOT NULL DEFAULT true,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT pk_questionnaire_versions PRIMARY KEY (regulatory_domain, questionnaire_version),
    CONSTRAINT chk_questionnaire_versions_nonblank CHECK (
        pg_catalog.length(pg_catalog.btrim(regulatory_domain)) > 0
        AND pg_catalog.length(pg_catalog.btrim(questionnaire_version)) > 0
        AND pg_catalog.length(pg_catalog.btrim(title)) > 0
    )
);

CREATE TRIGGER trg_questionnaire_versions_set_updated_at
    BEFORE UPDATE ON public.questionnaire_versions
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.questionnaire_questions (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    regulatory_domain text NOT NULL DEFAULT 'fssai',
    questionnaire_version text NOT NULL,
    question_id text NOT NULL,
    section text NOT NULL,
    display_order integer NOT NULL,
    prompt text NOT NULL,
    help_text text,
    input_type text NOT NULL,
    required boolean NOT NULL DEFAULT true,
    options jsonb,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT fk_questionnaire_questions_version FOREIGN KEY (regulatory_domain, questionnaire_version)
        REFERENCES public.questionnaire_versions(regulatory_domain, questionnaire_version)
        ON DELETE RESTRICT,
    CONSTRAINT uq_questionnaire_questions_id UNIQUE (regulatory_domain, questionnaire_version, question_id),
    CONSTRAINT uq_questionnaire_questions_order UNIQUE (regulatory_domain, questionnaire_version, display_order),
    CONSTRAINT chk_questionnaire_questions_input_type CHECK (
        input_type IN ('single_select', 'multi_select', 'text', 'number', 'boolean')
    ),
    CONSTRAINT chk_questionnaire_questions_options_array CHECK (
        options IS NULL OR pg_catalog.jsonb_typeof(options) = 'array'
    )
);

CREATE TRIGGER trg_questionnaire_questions_set_updated_at
    BEFORE UPDATE ON public.questionnaire_questions
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- 2. User-uploaded business document metadata (separate from assessment rule document_checklists)
CREATE TABLE IF NOT EXISTS public.business_documents (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    assessment_id uuid REFERENCES public.licensing_assessments(id) ON DELETE RESTRICT,
    checklist_document_id text,
    title text NOT NULL,
    category text NOT NULL,
    status text NOT NULL DEFAULT 'pending',
    storage_bucket text NOT NULL DEFAULT 'business-documents',
    storage_path text,
    file_name text,
    file_type text,
    file_size_bytes bigint,
    content_sha256 text,
    notes text,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT chk_business_documents_nonblank CHECK (
        pg_catalog.length(pg_catalog.btrim(title)) > 0
        AND pg_catalog.length(pg_catalog.btrim(category)) > 0
    ),
    CONSTRAINT chk_business_documents_status CHECK (
        status IN ('pending', 'uploaded', 'verified', 'needs_attention')
    ),
    CONSTRAINT chk_business_documents_bucket CHECK (storage_bucket = 'business-documents'),
    CONSTRAINT chk_business_documents_sha256 CHECK (
        content_sha256 IS NULL OR content_sha256 ~ '^[0-9a-f]{64}$'
    ),
    CONSTRAINT chk_business_documents_file_size CHECK (
        file_size_bytes IS NULL OR file_size_bytes >= 0
    )
);

CREATE INDEX IF NOT EXISTS idx_business_documents_owner_business
    ON public.business_documents (owner_id, business_id, created_at DESC);

CREATE INDEX IF NOT EXISTS idx_business_documents_assessment
    ON public.business_documents (assessment_id, checklist_document_id)
    WHERE assessment_id IS NOT NULL;

CREATE TRIGGER trg_business_documents_set_updated_at
    BEFORE UPDATE ON public.business_documents
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- 3. Verified Pre-Filled FSSAI Registration Application Packet (Form A / Form B)
CREATE TABLE IF NOT EXISTS public.fssai_application_packets (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    assessment_id uuid NOT NULL UNIQUE REFERENCES public.licensing_assessments(id) ON DELETE RESTRICT,
    form_type text NOT NULL,
    tier_classification text NOT NULL,
    packet_payload jsonb NOT NULL DEFAULT '{}'::jsonb,
    verified_by_user boolean NOT NULL DEFAULT false,
    verified_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT chk_fssai_packets_form_type CHECK (form_type IN ('form_a', 'form_b')),
    CONSTRAINT chk_fssai_packets_tier CHECK (
        tier_classification IN (
            'basic_registration',
            'state_license',
            'central_license',
            'manual_review_required',
            'insufficient_data'
        )
    ),
    CONSTRAINT chk_fssai_packets_payload_obj CHECK (pg_catalog.jsonb_typeof(packet_payload) = 'object'),
    CONSTRAINT chk_fssai_packets_verification_sync CHECK (
        (verified_by_user = false AND verified_at IS NULL)
        OR (verified_by_user = true AND verified_at IS NOT NULL)
    )
);

CREATE TRIGGER trg_fssai_application_packets_set_updated_at
    BEFORE UPDATE ON public.fssai_application_packets
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- 4. Least-privilege grants & RLS
REVOKE ALL ON TABLE public.questionnaire_versions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.questionnaire_questions FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.business_documents FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.fssai_application_packets FROM PUBLIC, anon, authenticated;

GRANT SELECT ON TABLE public.questionnaire_versions TO authenticated;
GRANT ALL ON TABLE public.questionnaire_versions TO service_role;

GRANT SELECT ON TABLE public.questionnaire_questions TO authenticated;
GRANT ALL ON TABLE public.questionnaire_questions TO service_role;

GRANT SELECT ON TABLE public.business_documents TO authenticated;
GRANT ALL ON TABLE public.business_documents TO service_role;

GRANT SELECT ON TABLE public.fssai_application_packets TO authenticated;
GRANT ALL ON TABLE public.fssai_application_packets TO service_role;

ALTER TABLE public.questionnaire_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.questionnaire_questions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.fssai_application_packets ENABLE ROW LEVEL SECURITY;

CREATE POLICY questionnaire_versions_select_active
    ON public.questionnaire_versions
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = (SELECT auth.uid()) AND p.account_status = 'active'
        )
    );

CREATE POLICY questionnaire_questions_select_active
    ON public.questionnaire_questions
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = (SELECT auth.uid()) AND p.account_status = 'active'
        )
    );

CREATE POLICY business_documents_select_own_active
    ON public.business_documents
    FOR SELECT
    TO authenticated
    USING (
        owner_id = (SELECT auth.uid())
        AND EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = (SELECT auth.uid()) AND p.account_status = 'active'
        )
    );

CREATE POLICY fssai_packets_select_own_active
    ON public.fssai_application_packets
    FOR SELECT
    TO authenticated
    USING (
        owner_id = (SELECT auth.uid())
        AND EXISTS (
            SELECT 1 FROM public.profiles p
            WHERE p.id = (SELECT auth.uid()) AND p.account_status = 'active'
        )
    );

-- 5. Private storage bucket for uploaded business supporting documents
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'business-documents',
    'business-documents',
    false,
    10485760,
    ARRAY['application/pdf', 'image/jpeg', 'image/png', 'image/webp']
)
ON CONFLICT (id) DO UPDATE
SET public = false,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS business_documents_storage_select_own ON storage.objects;
CREATE POLICY business_documents_storage_select_own
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'business-documents'
        AND (storage.foldername(name))[1] = (SELECT auth.uid()::text)
    );

-- 6. Seed FSSAI Questionnaire Version 2026.1
INSERT INTO public.questionnaire_versions (regulatory_domain, questionnaire_version, title, description, is_active)
VALUES (
    'fssai',
    '2026.1',
    'FSSAI Eligibility & Filing Readiness Questionnaire',
    'Structured statutory intake used by the deterministic Python FSSAI classification engine and Form A / Form B packet generator.',
    true
)
ON CONFLICT (regulatory_domain, questionnaire_version) DO NOTHING;

INSERT INTO public.questionnaire_questions (
    regulatory_domain, questionnaire_version, question_id, section, display_order,
    prompt, help_text, input_type, required, options
) VALUES
(
    'fssai', '2026.1', 'kob_role', 'Kind of Business (FoSCoS)', 1,
    'What is the primary Food Business activity conducted at this premise?',
    'Select the primary Kind of Business (KoB) classification closest to your daily operations.',
    'single_select', true,
    '[
        {"value": "food_services", "label": "Food Services / Cloud Kitchen / Restaurant / Catering", "description": "Preparing and serving ready-to-eat meals, beverages, or catering."},
        {"value": "manufacturer_processor", "label": "Manufacturer / Processor / Bakery / Repacker", "description": "Producing, processing, baking, or repacking packaged food products."},
        {"value": "dairy_processing", "label": "Dairy Unit / Milk Chilling / Milk Products", "description": "Handling, chilling, pasteurizing, or processing liquid milk & dairy."},
        {"value": "wholesale_storage", "label": "Wholesaler / Distributor / Cold Storage / Transporter", "description": "Bulk storage, warehousing, wholesale trade, or food transport."},
        {"value": "retail_trade", "label": "Retailer / Kirana / Grocery Store", "description": "Selling pre-packaged or retail food directly to end consumers."}
    ]'::jsonb
),
(
    'fssai', '2026.1', 'premises_scope', 'Operating Footprint', 2,
    'Does your food business operate in one state only or across multiple states?',
    'Food businesses operating branches or units in more than one Indian state require a Central FSSAI License for the head office.',
    'single_select', true,
    '[
        {"value": "single_state", "label": "Single State / Union Territory Only", "description": "All operations are within a single State or UT."},
        {"value": "multi_state", "label": "Multiple States / Union Territories", "description": "Registered office or outlets span 2 or more States."}
    ]'::jsonb
),
(
    'fssai', '2026.1', 'special_central_triggers', 'Central Licensing Triggers', 3,
    'Do any of the following special activities apply to this business?',
    'Select all that apply. Any of these statutory activities typically triggers Central FSSAI Licensing.',
    'multi_select', true,
    '[
        {"value": "none", "label": "None of the below apply", "description": "Domestic single-state food business without import/export or e-commerce platform status."},
        {"value": "importer", "label": "Food Importer (with IEC)", "description": "Importing food ingredients or finished food products into India."},
        {"value": "exporter", "label": "Food Exporter / 100% EOU", "description": "Exporting manufactured or traded food products outside India."},
        {"value": "ecommerce_operator", "label": "E-Commerce Food Marketplace / Operator", "description": "Operating an online food marketplace/aggregator or proprietary D2C brand selling nationwide."},
        {"value": "central_govt_premises", "label": "Railway, Airport, Seaport, or Defence Premise", "description": "Premises located inside Central Government / Defence / Airport / Railway areas."}
    ]'::jsonb
),
(
    'fssai', '2026.1', 'annual_turnover_exact_band', 'Annual Turnover Scale', 4,
    'What is your expected or actual annual food business turnover?',
    'FSSAI statutory thresholds separate Basic Registration (up to ₹12 Lakhs), State License (₹12 Lakhs – ₹20 Crores), and Central License (above ₹20 Crores).',
    'single_select', true,
    '[
        {"value": "up_to_12_lakhs", "label": "Up to ₹12 Lakhs per year", "description": "Eligible for Basic FSSAI Registration (Form A) unless other Central/State triggers apply."},
        {"value": "12_lakhs_to_20_crores", "label": "₹12 Lakhs to ₹20 Crores per year", "description": "Typically requires State FSSAI License (Form B) for single-state premises."},
        {"value": "above_20_crores", "label": "Above ₹20 Crores per year", "description": "Mandatory Central FSSAI License (Form B)."}
    ]'::jsonb
),
(
    'fssai', '2026.1', 'production_capacity_band', 'Daily Production / Processing Capacity', 5,
    'If manufacturing, baking, or processing dairy, what is your daily installed capacity?',
    'Statutory FSSAI capacity limits determine whether a manufacturer or dairy unit needs Registration, State License, or Central License.',
    'single_select', true,
    '[
        {"value": "not_applicable", "label": "Not a manufacturer / food service only", "description": "Retail, restaurant, cloud kitchen, trader, or distributor without manufacturing capacity."},
        {"value": "up_to_100_kg_l", "label": "Up to 100 kg / litres per day", "description": "Petty food manufacturing scale (within Basic Registration threshold if turnover <= ₹12L)."},
        {"value": "101_to_2000_kg_l", "label": "101 kg/L to 2 MT (2,000 kg/L) per day", "description": "Small/medium manufacturing scale triggering State FSSAI License."},
        {"value": "above_2000_kg_l", "label": "Above 2 MT (2,000 kg/L) per day", "description": "Large manufacturing scale triggering Central FSSAI License."},
        {"value": "milk_up_to_500_lpd", "label": "Dairy: Up to 500 litres of milk per day", "description": "Petty dairy scale."},
        {"value": "milk_501_to_50000_lpd", "label": "Dairy: 501 to 50,000 litres per day", "description": "State-licensed dairy unit scale."},
        {"value": "milk_above_50000_lpd", "label": "Dairy: Above 50,000 litres per day", "description": "Central-licensed dairy unit scale."}
    ]'::jsonb
),
(
    'fssai', '2026.1', 'premises_ownership', 'Premises Possession & Address Proof', 6,
    'How is your operating premise held?',
    'Rented or leased premises require a Rental Agreement plus a signed Landlord NOC in addition to utility/tax proof.',
    'single_select', true,
    '[
        {"value": "owned", "label": "Owned by Applicant / Business", "description": "Sale deed, property tax receipt, or utility bill is in business/owner name."},
        {"value": "rented_or_leased", "label": "Rented / Leased Premise", "description": "Requires registered/valid Rent Agreement + Landlord No Objection Certificate (NOC)."},
        {"value": "shared_or_noc", "label": "Family / Co-Working / NOC Premise", "description": "Operated with explicit owner NOC and premises utility proof."}
    ]'::jsonb
),
(
    'fssai', '2026.1', 'food_safety_plan_status', 'Food Safety & Hygiene Readiness', 7,
    'Do you have a Food Safety Management System (FSMS) declaration / FoSTaC supervisor plan ready?',
    'Required under FSSAI Licensing Conditions (Schedule 4 hygiene declaration and FoSTaC supervisor details for licenses).',
    'single_select', true,
    '[
        {"value": "yes_ready", "label": "Yes, prepared or trained", "description": "FSMS declaration / FoSTaC supervisor details are available."},
        {"value": "need_template", "label": "Need guided FSMS declaration template", "description": "Include FSMS declaration checklist item in preparation packet."}
    ]'::jsonb
),
(
    'fssai', '2026.1', 'signatory_kyc_ready', 'Applicant Identity Readiness', 8,
    'Are the Authorized Signatory PAN, Government Photo ID, and Aadhaar-linked mobile number ready?',
    'FoSCoS requires passport photo, valid photo ID (PAN/Aadhaar/Voter ID), and OTP verification on the applicant mobile/email.',
    'single_select', true,
    '[
        {"value": "yes_ready", "label": "Yes, KYC documents & OTP mobile ready", "description": "Ready for Form A / Form B upload and FoSCoS verification."},
        {"value": "gathering", "label": "Still gathering KYC documents", "description": "Mark identity documents as pending in the checklist."}
    ]'::jsonb
)
ON CONFLICT (regulatory_domain, questionnaire_version, question_id) DO NOTHING;

-- 7. Seed FSSAI Rule-Set Release 2026.1 (draft; activated cleanly via governance RPCs)
INSERT INTO public.regulatory_rule_sets (regulatory_domain, rule_set_version, status, release_notes)
VALUES (
    'fssai',
    '2026.1',
    'draft',
    'Initial deterministic FSSAI Basic Registration (Form A), State License (Form B), Central License (Form B), and statutory document applicability rules.'
)
ON CONFLICT (regulatory_domain, rule_set_version) DO NOTHING;

INSERT INTO public.regulatory_rules (
    regulatory_domain, rule_code, version, is_current, rule_set_version,
    category, title, rule_content, conditions, source_url, clause_reference,
    effective_date, review_status
) VALUES
(
    'fssai', 'FSSAI_TIER_BASIC', 1, false, '2026.1',
    'licensing_tier',
    'Petty Food Business Basic Registration (Form A)',
    'Annual turnover up to INR 12 Lakhs with single-state premises and no Central or State capacity triggers qualifies for Basic FSSAI Registration (Form A).',
    '{"max_turnover_inr": 1200000, "requires_single_state": true, "form": "Form A"}'::jsonb,
    'https://foscos.fssai.gov.in/',
    'FSS (Licensing & Registration of Food Businesses) Regulations, 2011 - Reg 2.1.1 (Form A)',
    DATE '2026-01-01',
    'draft'
),
(
    'fssai', 'FSSAI_TIER_STATE', 1, false, '2026.1',
    'licensing_tier',
    'State FSSAI License (Form B)',
    'Single-state businesses with annual turnover above INR 12 Lakhs up to INR 20 Crores, or medium manufacturing/dairy capacity thresholds, require a State FSSAI License (Form B).',
    '{"min_turnover_inr": 1200001, "max_turnover_inr": 200000000, "requires_single_state": true, "form": "Form B"}'::jsonb,
    'https://foscos.fssai.gov.in/',
    'FSS (Licensing & Registration of Food Businesses) Regulations, 2011 - Reg 2.1.2 & Schedule 1 (State License)',
    DATE '2026-01-01',
    'draft'
),
(
    'fssai', 'FSSAI_TIER_CENTRAL', 1, false, '2026.1',
    'licensing_tier',
    'Central FSSAI License (Form B)',
    'Businesses with turnover above INR 20 Crores, multi-state branches, import/export, e-commerce operator role, Central premises, or high capacity thresholds require a Central FSSAI License (Form B).',
    '{"triggers": ["above_20_crores", "multi_state", "importer", "exporter", "ecommerce_operator", "central_govt_premises"], "form": "Form B"}'::jsonb,
    'https://foscos.fssai.gov.in/',
    'FSS (Licensing & Registration of Food Businesses) Regulations, 2011 - Reg 2.1.2 & Schedule 1 (Central License)',
    DATE '2026-01-01',
    'draft'
),
(
    'fssai', 'FSSAI_DOC_ID_PHOTO', 1, false, '2026.1',
    'document_requirement',
    'Applicant Passport Photograph & Government Photo ID Proof',
    'Every FSSAI Form A and Form B filing requires passport photograph and valid government-issued identity proof (PAN / Aadhaar / Voter ID) of the proprietor or authorized signatory.',
    '{"document_id": "doc_identity_photo", "tiers": ["basic_registration", "state_license", "central_license"]}'::jsonb,
    'https://foscos.fssai.gov.in/',
    'FSS (Licensing & Registration of Food Businesses) Regulations, 2011 - Annexure 2 (Photo ID & Photo)',
    DATE '2026-01-01',
    'draft'
),
(
    'fssai', 'FSSAI_DOC_PREMISES_PROOF', 1, false, '2026.1',
    'document_requirement',
    'Proof of Possession of Food Business Premise',
    'Utility bill (electricity/water/gas), property tax receipt, or sale deed confirming the operating address listed in the FSSAI application.',
    '{"document_id": "doc_premises_proof", "tiers": ["basic_registration", "state_license", "central_license"]}'::jsonb,
    'https://foscos.fssai.gov.in/',
    'FSS (Licensing & Registration of Food Businesses) Regulations, 2011 - Annexure 2 (Premises Proof)',
    DATE '2026-01-01',
    'draft'
),
(
    'fssai', 'FSSAI_DOC_RENT_NOC', 1, false, '2026.1',
    'document_requirement',
    'Valid Rental / Lease Agreement & Signed Landlord NOC',
    'Required whenever the food business operates from a rented, leased, or third-party premise.',
    '{"document_id": "doc_rent_noc", "premises_ownership": ["rented_or_leased", "shared_or_noc"]}'::jsonb,
    'https://foscos.fssai.gov.in/',
    'FSS (Licensing & Registration of Food Businesses) Regulations, 2011 - Annexure 2 (Rent Agreement & NOC)',
    DATE '2026-01-01',
    'draft'
),
(
    'fssai', 'FSSAI_DOC_ENTITY_REG', 1, false, '2026.1',
    'document_requirement',
    'Entity Constitution Document & Board Resolution / Authorization',
    'Certificate of Incorporation + MOA/AOA, LLP Agreement, Partnership Deed, or Trust/Society Registration Certificate plus signatory authorization where not a sole proprietorship.',
    '{"document_id": "doc_entity_incorporation", "excluded_entities": ["proprietorship"]}'::jsonb,
    'https://foscos.fssai.gov.in/',
    'FSS (Licensing & Registration of Food Businesses) Regulations, 2011 - Form B Enclosures (Constitution)',
    DATE '2026-01-01',
    'draft'
),
(
    'fssai', 'FSSAI_DOC_FSMS_FOSTAC', 1, false, '2026.1',
    'document_requirement',
    'Food Safety Management System (FSMS) Declaration / Plan & Form IX',
    'Signed FSMS self-declaration / plan complying with Schedule 4 hygiene standards and Form IX nomination for companies/firms.',
    '{"document_id": "doc_fsms_declaration", "tiers": ["state_license", "central_license"]}'::jsonb,
    'https://foscos.fssai.gov.in/',
    'FSS (Licensing & Registration of Food Businesses) Regulations, 2011 - Schedule 4 & Form IX',
    DATE '2026-01-01',
    'draft'
),
(
    'fssai', 'FSSAI_DOC_TECH_MANUFACTURING', 1, false, '2026.1',
    'document_requirement',
    'Premise Blueprint / Layout, Machinery List, Food Categories & Water Analysis Report',
    'Manufacturing, bakery, and dairy licenses require premise layout plan, installed machinery/horsepower list, food product category list, and NABL-accredited water potability report.',
    '{"document_id": "doc_layout_water_plan", "kob_roles": ["manufacturer_processor", "dairy_processing"], "tiers": ["state_license", "central_license"]}'::jsonb,
    'https://foscos.fssai.gov.in/',
    'FSS (Licensing & Registration of Food Businesses) Regulations, 2011 - Annexure 2 (Manufacturing Units)',
    DATE '2026-01-01',
    'draft'
),
(
    'fssai', 'FSSAI_DOC_IEC_IMPORT_EXPORT', 1, false, '2026.1',
    'document_requirement',
    'DGFT Import Export Code (IEC) Certificate',
    'Mandatory for Food Importers and Exporters applying under Central FSSAI Licensing.',
    '{"document_id": "doc_ie_code", "triggers": ["importer", "exporter"]}'::jsonb,
    'https://foscos.fssai.gov.in/',
    'FSS (Licensing & Registration of Food Businesses) Regulations, 2011 - Central License (Importer/Exporter)',
    DATE '2026-01-01',
    'draft'
)
ON CONFLICT (regulatory_domain, rule_set_version, rule_code) DO NOTHING;
