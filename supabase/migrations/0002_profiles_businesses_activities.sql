
-- 0002_profiles_businesses_activities.sql
-- Core identity, business, and business-activity tables, Auth sync triggers,
-- and server-controlled field protection triggers.

CREATE TABLE public.profiles (
    id uuid PRIMARY KEY REFERENCES auth.users(id) ON DELETE RESTRICT,
    full_name text,
    email text,
    phone text,
    governance_role text NOT NULL DEFAULT 'user',
    account_status text NOT NULL DEFAULT 'active',
    deactivation_requested_at timestamptz,
    deactivated_at timestamptz,
    anonymization_requested_at timestamptz,
    anonymized_at timestamptz,
    auth_revoked_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),

    CONSTRAINT chk_profiles_governance_role CHECK (
        governance_role IN ('user', 'regulatory_reviewer', 'regulatory_admin')
    ),

    CONSTRAINT chk_profiles_account_status CHECK (
        account_status IN (
            'active',
            'deactivation_requested',
            'deactivated',
            'anonymization_requested',
            'anonymized'
        )
    ),

    CONSTRAINT chk_profiles_lifecycle_invariants CHECK (
        (
            account_status = 'active'
            AND deactivation_requested_at IS NULL
            AND deactivated_at IS NULL
            AND anonymization_requested_at IS NULL
            AND anonymized_at IS NULL
            AND auth_revoked_at IS NULL
        )
        OR (
            account_status = 'deactivation_requested'
            AND deactivation_requested_at IS NOT NULL
            AND deactivated_at IS NULL
            AND anonymization_requested_at IS NULL
            AND anonymized_at IS NULL
            AND auth_revoked_at IS NULL
        )
        OR (
            account_status = 'deactivated'
            AND deactivation_requested_at IS NOT NULL
            AND deactivated_at IS NOT NULL
            AND auth_revoked_at IS NOT NULL
            AND anonymization_requested_at IS NULL
            AND anonymized_at IS NULL
        )
        OR (
            account_status = 'anonymization_requested'
            AND anonymization_requested_at IS NOT NULL
            AND anonymized_at IS NULL
            AND (
                (
                    deactivation_requested_at IS NULL
                    AND deactivated_at IS NULL
                    AND auth_revoked_at IS NULL
                )
                OR (
                    deactivation_requested_at IS NOT NULL
                    AND deactivated_at IS NULL
                    AND auth_revoked_at IS NULL
                )
                OR (
                    deactivation_requested_at IS NOT NULL
                    AND deactivated_at IS NOT NULL
                    AND auth_revoked_at IS NOT NULL
                )
            )
        )
        OR (
            account_status = 'anonymized'
            AND anonymization_requested_at IS NOT NULL
            AND anonymized_at IS NOT NULL
            AND auth_revoked_at IS NOT NULL
            AND governance_role = 'user'
            AND full_name IS NULL
            AND email IS NULL
            AND phone IS NULL
            AND (
                deactivated_at IS NULL
                OR deactivation_requested_at IS NOT NULL
            )
        )
    )
);

CREATE TRIGGER trg_profiles_set_updated_at
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

-- Automatically provision a profile row when a Supabase Auth user is created.
CREATE OR REPLACE FUNCTION public.handle_new_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_full_name text;
BEGIN
    v_full_name := NULLIF(
        pg_catalog.btrim(COALESCE(NEW.raw_user_meta_data ->> 'full_name', '')),
        ''
    );

    INSERT INTO public.profiles (id, full_name, email, phone)
    VALUES (NEW.id, v_full_name, NEW.email, NEW.phone)
    ON CONFLICT (id) DO NOTHING;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_new_user() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_created
    AFTER INSERT ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_new_user();

-- Keep email and phone synchronized while account is active.
CREATE OR REPLACE FUNCTION public.handle_user_contact_sync()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
BEGIN
    UPDATE public.profiles
    SET
        email = NEW.email,
        phone = NEW.phone
    WHERE id = NEW.id
      AND account_status = 'active'
      AND (email IS DISTINCT FROM NEW.email OR phone IS DISTINCT FROM NEW.phone);

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.handle_user_contact_sync() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER on_auth_user_contact_updated
    AFTER UPDATE OF email, phone ON auth.users
    FOR EACH ROW
    EXECUTE FUNCTION public.handle_user_contact_sync();

-- Protect server-controlled profile fields and enforce lifecycle transitions.
CREATE OR REPLACE FUNCTION public.protect_profile_server_fields()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_jwt_role text;
    v_allow_lifecycle text;
BEGIN
    v_jwt_role := NULLIF(pg_catalog.current_setting('request.jwt.claim.role', true), '');
    v_allow_lifecycle := NULLIF(pg_catalog.current_setting('licentra.allow_profile_lifecycle', true), '');

    IF NEW.id IS DISTINCT FROM OLD.id THEN
        RAISE EXCEPTION 'profiles.id is immutable.';
    END IF;

    IF NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'profiles.created_at is immutable.';
    END IF;

    -- Block client JWT roles from altering server-controlled profile columns.
    IF v_jwt_role IN ('anon', 'authenticated') THEN
        IF NEW.email IS DISTINCT FROM OLD.email
            OR NEW.governance_role IS DISTINCT FROM OLD.governance_role
            OR NEW.account_status IS DISTINCT FROM OLD.account_status
            OR NEW.deactivation_requested_at IS DISTINCT FROM OLD.deactivation_requested_at
            OR NEW.deactivated_at IS DISTINCT FROM OLD.deactivated_at
            OR NEW.anonymization_requested_at IS DISTINCT FROM OLD.anonymization_requested_at
            OR NEW.anonymized_at IS DISTINCT FROM OLD.anonymized_at
            OR NEW.auth_revoked_at IS DISTINCT FROM OLD.auth_revoked_at
        THEN
            RAISE EXCEPTION 'Modification of server-controlled profile fields is forbidden.';
        END IF;
    END IF;

    -- Protect governance_role updates via service_role unless explicitly enabled,
    -- direct admin SQL, or clearing role to 'user' during account anonymization.
    IF NEW.governance_role IS DISTINCT FROM OLD.governance_role THEN
        IF NOT (
            (v_jwt_role IS NULL AND v_allow_lifecycle IS DISTINCT FROM 'on')
            OR (
                v_jwt_role NOT IN ('anon', 'authenticated')
                AND NULLIF(pg_catalog.current_setting('licentra.allow_governance_role_update', true), '') = 'on'
            )
            OR (
                COALESCE(v_jwt_role, '') NOT IN ('anon', 'authenticated')
                AND v_allow_lifecycle = 'on'
                AND NEW.account_status = 'anonymized'
                AND NEW.governance_role = 'user'
            )
        ) THEN
            RAISE EXCEPTION 'governance_role updates require an explicit administrative context.';
        END IF;
    END IF;

    -- Enforce valid lifecycle state transitions and internal guard.
    IF NEW.account_status IS DISTINCT FROM OLD.account_status
        OR NEW.deactivation_requested_at IS DISTINCT FROM OLD.deactivation_requested_at
        OR NEW.deactivated_at IS DISTINCT FROM OLD.deactivated_at
        OR NEW.anonymization_requested_at IS DISTINCT FROM OLD.anonymization_requested_at
        OR NEW.anonymized_at IS DISTINCT FROM OLD.anonymized_at
        OR NEW.auth_revoked_at IS DISTINCT FROM OLD.auth_revoked_at
    THEN
        IF v_jwt_role IN ('anon', 'authenticated') OR v_allow_lifecycle IS DISTINCT FROM 'on' THEN
            RAISE EXCEPTION 'Account lifecycle changes must execute through controlled lifecycle RPCs.';
        END IF;

        IF OLD.account_status = 'anonymized' THEN
            RAISE EXCEPTION 'Anonymized accounts are terminal and cannot transition.';
        END IF;

        IF NEW.account_status IS DISTINCT FROM OLD.account_status THEN
            IF NOT (
                (OLD.account_status = 'active' AND NEW.account_status IN ('deactivation_requested', 'anonymization_requested'))
                OR (OLD.account_status = 'deactivation_requested' AND NEW.account_status IN ('deactivated', 'anonymization_requested'))
                OR (OLD.account_status = 'deactivated' AND NEW.account_status IN ('active', 'anonymization_requested'))
                OR (OLD.account_status = 'anonymization_requested' AND NEW.account_status = 'anonymized')
            ) THEN
                RAISE EXCEPTION 'Invalid account_status transition from % to %.', OLD.account_status, NEW.account_status;
            END IF;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.protect_profile_server_fields() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_profiles_protect_server_fields
    BEFORE UPDATE ON public.profiles
    FOR EACH ROW
    EXECUTE FUNCTION public.protect_profile_server_fields();


CREATE TABLE public.businesses (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    owner_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    name text NOT NULL,
    legal_structure text NOT NULL,
    address_line1 text NOT NULL,
    address_line2 text,
    city text,
    district text NOT NULL,
    state text NOT NULL,
    pin_code char(6) NOT NULL,
    status text NOT NULL DEFAULT 'draft',
    archived_at timestamptz,
    pre_deactivation_status text,
    archived_by_account_deactivation boolean NOT NULL DEFAULT false,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),

    CONSTRAINT chk_businesses_name_nonempty CHECK (pg_catalog.length(pg_catalog.btrim(name)) > 0),
    CONSTRAINT chk_businesses_legal_structure CHECK (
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
            'other'
        )
    ),
    CONSTRAINT chk_businesses_pin_code CHECK (pin_code ~ '^[1-9][0-9]{5}$'),
    CONSTRAINT chk_businesses_status CHECK (status IN ('draft', 'active', 'archived')),
    CONSTRAINT chk_businesses_archived_timestamp CHECK (
        (status = 'archived') = (archived_at IS NOT NULL)
    ),
    CONSTRAINT chk_businesses_pre_deactivation_status CHECK (
        pre_deactivation_status IS NULL OR pre_deactivation_status IN ('draft', 'active', 'archived')
    ),
    CONSTRAINT chk_businesses_deactivation_archive_consistency CHECK (
        archived_by_account_deactivation = false
        OR (status = 'archived' AND pre_deactivation_status IS NOT NULL)
    )
);

CREATE TRIGGER trg_businesses_set_updated_at
    BEFORE UPDATE ON public.businesses
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_business_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_jwt_role text;
    v_allow_lifecycle text;
    v_account_status text;
BEGIN
    v_jwt_role := NULLIF(pg_catalog.current_setting('request.jwt.claim.role', true), '');
    v_allow_lifecycle := NULLIF(pg_catalog.current_setting('licentra.allow_profile_lifecycle', true), '');

    -- Lock owning profile FOR SHARE (order: businesses -> profiles; on INSERT row does not exist yet).
    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = NEW.owner_id
    FOR SHARE;

    IF TG_OP = 'UPDATE'
        AND COALESCE(v_jwt_role, '') NOT IN ('anon', 'authenticated')
        AND v_allow_lifecycle = 'on'
    THEN
        IF NEW.status = 'archived' AND NEW.archived_by_account_deactivation = true THEN
            IF v_account_status NOT IN (
                'deactivation_requested',
                'deactivated',
                'anonymization_requested',
                'anonymized'
            ) THEN
                RAISE EXCEPTION 'Cannot deactivation-archive business while owner account is %.', COALESCE(v_account_status, 'unknown');
            END IF;
        ELSIF NEW.archived_by_account_deactivation = false THEN
            IF v_account_status IS DISTINCT FROM 'active' THEN
                RAISE EXCEPTION 'Cannot restore business while owner account is %.', COALESCE(v_account_status, 'unknown');
            END IF;
        END IF;
    ELSE
        IF v_account_status IS DISTINCT FROM 'active' THEN
            RAISE EXCEPTION 'Cannot create or modify business while owner account is %.', COALESCE(v_account_status, 'unknown');
        END IF;

        IF TG_OP = 'UPDATE' AND OLD.archived_by_account_deactivation = true THEN
            RAISE EXCEPTION 'Business restoration is pending; cannot modify until account restoration completes.';
        END IF;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF v_jwt_role IN ('anon', 'authenticated') AND NEW.owner_id IS DISTINCT FROM auth.uid() THEN
            RAISE EXCEPTION 'businesses.owner_id must match authenticated user.';
        END IF;

        IF (NEW.archived_by_account_deactivation IS TRUE OR NEW.pre_deactivation_status IS NOT NULL)
            AND (v_jwt_role IN ('anon', 'authenticated') OR v_allow_lifecycle IS DISTINCT FROM 'on')
        THEN
            RAISE EXCEPTION 'Deactivation archive metadata cannot be set on business creation.';
        END IF;

        RETURN NEW;
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id
        OR NEW.owner_id IS DISTINCT FROM OLD.owner_id
        OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
        RAISE EXCEPTION 'businesses id, owner_id, and created_at are immutable.';
    END IF;

    IF v_jwt_role IN ('anon', 'authenticated') THEN
        IF NEW.pre_deactivation_status IS DISTINCT FROM OLD.pre_deactivation_status
            OR NEW.archived_by_account_deactivation IS DISTINCT FROM OLD.archived_by_account_deactivation
        THEN
            RAISE EXCEPTION 'Client modification of deactivation metadata is forbidden.';
        END IF;
    END IF;

    IF (NEW.pre_deactivation_status IS DISTINCT FROM OLD.pre_deactivation_status
        OR NEW.archived_by_account_deactivation IS DISTINCT FROM OLD.archived_by_account_deactivation)
        AND (v_jwt_role IN ('anon', 'authenticated') OR v_allow_lifecycle IS DISTINCT FROM 'on')
    THEN
        RAISE EXCEPTION 'Deactivation archive metadata can only be updated by lifecycle RPCs.';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_business_changes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_businesses_guard_changes
    BEFORE INSERT OR UPDATE ON public.businesses
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_business_changes();


-- Internal application activity vocabulary for FSSAI (and future domains).
-- NOTE: activity_code values are internal application identifiers, not verified official
-- FoSCoS portal identifiers. Official FoSCoS KoB mapping must be maintained in the Python layer.
CREATE OR REPLACE FUNCTION public.approved_activity_label(
    p_domain text,
    p_activity_code text
)
RETURNS text
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT CASE
        WHEN p_domain = 'fssai' THEN
            CASE p_activity_code
                WHEN 'manufacturer' THEN 'Manufacturer'
                WHEN 'processor' THEN 'Processor'
                WHEN 'dairy_unit' THEN 'Dairy Unit'
                WHEN 'milk_chilling_unit' THEN 'Milk Chilling Unit'
                WHEN 'slaughter_house' THEN 'Slaughter House'
                WHEN 'meat_processing' THEN 'Meat Processing'
                WHEN 'vegetable_oil_processing' THEN 'Vegetable Oil Processing'
                WHEN 'repacker' THEN 'Repacker'
                WHEN 'relabeller' THEN 'Relabeller'
                WHEN 'proprietary_food' THEN 'Proprietary Food'
                WHEN 'novel_food' THEN 'Novel Food'
                WHEN 'nutraceutical_health_supplement' THEN 'Nutraceutical / Health Supplement'
                WHEN 'importer' THEN 'Importer'
                WHEN 'exporter' THEN 'Exporter'
                WHEN 'e_commerce' THEN 'E-Commerce'
                WHEN 'wholesaler' THEN 'Wholesaler'
                WHEN 'distributor' THEN 'Distributor'
                WHEN 'retailer' THEN 'Retailer'
                WHEN 'supplier' THEN 'Supplier'
                WHEN 'marketer' THEN 'Marketer'
                WHEN 'restaurant' THEN 'Restaurant'
                WHEN 'eating_house_dhaba' THEN 'Eating House / Dhaba'
                WHEN 'caterer' THEN 'Caterer'
                WHEN 'club_canteen' THEN 'Club / Canteen'
                WHEN 'mid_day_meal' THEN 'Mid-Day Meal Canteen'
                WHEN 'food_vending' THEN 'Food Vending'
                WHEN 'mobile_food_vendor' THEN 'Mobile Food Vendor'
                WHEN 'hawker' THEN 'Hawker / Itinerant Vendor'
                WHEN 'petty_retailer' THEN 'Petty Retailer'
                WHEN 'transporter' THEN 'Transporter'
                WHEN 'storage_warehouse' THEN 'Storage / Warehouse'
                WHEN 'cold_storage' THEN 'Cold / Refrigerated Storage'
                ELSE NULL
            END
        ELSE NULL
    END;
$$;

REVOKE ALL ON FUNCTION public.approved_activity_label(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.approved_activity_label(text, text) TO authenticated, service_role;

CREATE OR REPLACE FUNCTION public.is_approved_activity_code(
    p_domain text,
    p_activity_code text
)
RETURNS boolean
LANGUAGE sql
IMMUTABLE
SET search_path = ''
AS $$
    SELECT public.approved_activity_label(p_domain, p_activity_code) IS NOT NULL;
$$;

REVOKE ALL ON FUNCTION public.is_approved_activity_code(text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.is_approved_activity_code(text, text) TO authenticated, service_role;


CREATE TABLE public.business_activities (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    regulatory_domain text NOT NULL DEFAULT 'fssai',
    activity_code text NOT NULL,
    activity_label text NOT NULL,
    is_primary boolean NOT NULL DEFAULT false,
    is_active boolean NOT NULL DEFAULT true,
    archived_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),

    CONSTRAINT uq_business_activities_domain_code UNIQUE (business_id, regulatory_domain, activity_code),
    CONSTRAINT chk_business_activities_code_nonempty CHECK (pg_catalog.length(pg_catalog.btrim(activity_code)) > 0),
    CONSTRAINT chk_business_activities_approved_code CHECK (
        public.is_approved_activity_code(regulatory_domain, activity_code)
    ),
    CONSTRAINT chk_business_activities_label_nonempty CHECK (pg_catalog.length(pg_catalog.btrim(activity_label)) > 0),
    CONSTRAINT chk_business_activities_archived_consistency CHECK (
        (is_active = false) = (archived_at IS NOT NULL)
    ),
    CONSTRAINT chk_business_activities_primary_active CHECK (
        NOT (is_primary = true AND is_active = false)
    )
);

CREATE TRIGGER trg_business_activities_set_updated_at
    BEFORE UPDATE ON public.business_activities
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_business_activity_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_target_business_id uuid;
    v_owner_id uuid;
    v_account_status text;
    v_business_status text;
BEGIN
    IF TG_OP = 'UPDATE' THEN
        IF NEW.id IS DISTINCT FROM OLD.id
            OR NEW.business_id IS DISTINCT FROM OLD.business_id
            OR NEW.regulatory_domain IS DISTINCT FROM OLD.regulatory_domain
            OR NEW.created_at IS DISTINCT FROM OLD.created_at
        THEN
            RAISE EXCEPTION 'business_activities immutable columns cannot be modified.';
        END IF;
    END IF;

    v_target_business_id := COALESCE(NEW.business_id, OLD.business_id);

    -- Canonical lock order: 3. business_activities (on UPDATE/DELETE) -> 4. businesses (FOR SHARE) -> 5. profiles (FOR SHARE)
    SELECT b.owner_id, b.status INTO v_owner_id, v_business_status
    FROM public.businesses b
    WHERE b.id = v_target_business_id
    FOR SHARE;

    IF v_owner_id IS NULL THEN
        RAISE EXCEPTION 'Business % not found.', v_target_business_id;
    END IF;

    IF v_business_status = 'archived' THEN
        RAISE EXCEPTION 'Cannot modify activities for an archived business.';
    END IF;

    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = v_owner_id
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Cannot modify business activities while owner account is %.', COALESCE(v_account_status, 'unknown');
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    -- Always enforce canonical label from internal approved vocabulary.
    NEW.activity_label := public.approved_activity_label(NEW.regulatory_domain, NEW.activity_code);
    IF NEW.activity_label IS NULL THEN
        RAISE EXCEPTION 'Unapproved activity_code % for regulatory_domain %.', NEW.activity_code, NEW.regulatory_domain;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_business_activity_changes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_business_activities_guard_changes
    BEFORE INSERT OR UPDATE OR DELETE ON public.business_activities
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_business_activity_changes();
