-- 0003_regulatory_rule_sets_and_rules.sql
-- Versioned regulatory rule-set releases and immutable reviewed/active rules.

CREATE TABLE public.regulatory_rule_sets (
    regulatory_domain text NOT NULL DEFAULT 'fssai',
    rule_set_version text NOT NULL,
    status text NOT NULL DEFAULT 'draft',
    release_notes text,
    activated_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
    activated_at timestamptz,
    superseded_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT pk_regulatory_rule_sets PRIMARY KEY (regulatory_domain, rule_set_version),
    CONSTRAINT chk_regulatory_rule_sets_domain_nonempty CHECK (pg_catalog.length(pg_catalog.btrim(regulatory_domain)) > 0),
    CONSTRAINT chk_regulatory_rule_sets_version_nonempty CHECK (pg_catalog.length(pg_catalog.btrim(rule_set_version)) > 0),
    CONSTRAINT chk_regulatory_rule_sets_status CHECK (status IN ('draft', 'active', 'superseded')),
    CONSTRAINT chk_regulatory_rule_sets_activation CHECK (
        status = 'draft' OR (activated_by IS NOT NULL AND activated_at IS NOT NULL)
    ),
    CONSTRAINT chk_regulatory_rule_sets_superseded CHECK (
        (status = 'superseded') = (superseded_at IS NOT NULL)
    )
);

CREATE TRIGGER trg_regulatory_rule_sets_set_updated_at
    BEFORE UPDATE ON public.regulatory_rule_sets
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_regulatory_rule_set_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_jwt_role text;
    v_allow_activation text;
BEGIN
    v_jwt_role := NULLIF(pg_catalog.current_setting('request.jwt.claim.role', true), '');
    v_allow_activation := NULLIF(pg_catalog.current_setting('licentra.allow_rule_activation', true), '');

    IF TG_OP = 'DELETE' THEN
        IF OLD.status IN ('active', 'superseded') THEN
            RAISE EXCEPTION 'Cannot delete active or superseded rule-set release % (%).', OLD.rule_set_version, OLD.regulatory_domain;
        END IF;
        RETURN OLD;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'draft' THEN
            RAISE EXCEPTION 'New rule-set releases must start in draft status.';
        END IF;
        RETURN NEW;
    END IF;

    -- TG_OP = 'UPDATE'
    IF OLD.status = 'superseded' THEN
        RAISE EXCEPTION 'Superseded rule-set releases are completely immutable.';
    END IF;

    IF OLD.status = 'active' THEN
        IF NEW.regulatory_domain IS DISTINCT FROM OLD.regulatory_domain
            OR NEW.rule_set_version IS DISTINCT FROM OLD.rule_set_version
            OR NEW.release_notes IS DISTINCT FROM OLD.release_notes
            OR NEW.created_at IS DISTINCT FROM OLD.created_at
            OR NEW.activated_by IS DISTINCT FROM OLD.activated_by
            OR NEW.activated_at IS DISTINCT FROM OLD.activated_at
        THEN
            RAISE EXCEPTION 'Active rule-set metadata is immutable.';
        END IF;

        IF NEW.status IS DISTINCT FROM OLD.status THEN
            IF NEW.status <> 'superseded'
                OR v_jwt_role IN ('anon', 'authenticated')
                OR v_allow_activation IS DISTINCT FROM 'on'
            THEN
                RAISE EXCEPTION 'Active rule-set releases may only transition to superseded via activate_rule_set_release().';
            END IF;
        ELSIF NEW.superseded_at IS DISTINCT FROM OLD.superseded_at THEN
            RAISE EXCEPTION 'superseded_at cannot be modified while release remains active.';
        END IF;

        RETURN NEW;
    END IF;

    -- OLD.status = 'draft'
    IF NEW.superseded_at IS DISTINCT FROM OLD.superseded_at THEN
        RAISE EXCEPTION 'superseded_at cannot be modified on a draft rule-set release.';
    END IF;

    IF NEW.status IS DISTINCT FROM OLD.status THEN
        IF NEW.status <> 'active'
            OR v_jwt_role IN ('anon', 'authenticated')
            OR v_allow_activation IS DISTINCT FROM 'on'
        THEN
            RAISE EXCEPTION 'Draft rule-set releases may only transition to active via activate_rule_set_release().';
        END IF;
    ELSIF NEW.activated_by IS DISTINCT FROM OLD.activated_by
        OR NEW.activated_at IS DISTINCT FROM OLD.activated_at
    THEN
        RAISE EXCEPTION 'activated_by and activated_at cannot be set while release remains in draft.';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_regulatory_rule_set_changes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_regulatory_rule_sets_guard_changes
    BEFORE INSERT OR UPDATE OR DELETE ON public.regulatory_rule_sets
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_regulatory_rule_set_changes();


CREATE TABLE public.regulatory_rules (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    regulatory_domain text NOT NULL DEFAULT 'fssai',
    rule_code text NOT NULL,
    version integer NOT NULL,
    is_current boolean NOT NULL DEFAULT false,
    rule_set_version text NOT NULL,
    category text NOT NULL,
    title text NOT NULL,
    rule_content text,
    conditions jsonb,
    source_url text,
    clause_reference text,
    effective_date date,
    superseded_date date,
    review_status text NOT NULL DEFAULT 'draft',
    last_verified_at timestamptz,
    verified_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
    reviewed_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
    reviewed_at timestamptz,
    approved_by uuid REFERENCES public.profiles(id) ON DELETE RESTRICT,
    activated_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT fk_regulatory_rules_release FOREIGN KEY (regulatory_domain, rule_set_version)
        REFERENCES public.regulatory_rule_sets(regulatory_domain, rule_set_version)
        ON DELETE RESTRICT,
    CONSTRAINT uq_regulatory_rules_code_version UNIQUE (regulatory_domain, rule_code, version),
    CONSTRAINT uq_regulatory_rules_release_code UNIQUE (regulatory_domain, rule_set_version, rule_code),
    CONSTRAINT uq_regulatory_rules_id_domain_release UNIQUE (id, regulatory_domain, rule_set_version),
    CONSTRAINT uq_regulatory_rules_snapshot_match UNIQUE (
        id,
        regulatory_domain,
        rule_set_version,
        rule_code,
        version,
        clause_reference,
        source_url
    ),
    CONSTRAINT chk_regulatory_rules_version_positive CHECK (version > 0),
    CONSTRAINT chk_regulatory_rules_code_nonempty CHECK (pg_catalog.length(pg_catalog.btrim(rule_code)) > 0),
    CONSTRAINT chk_regulatory_rules_title_nonempty CHECK (pg_catalog.length(pg_catalog.btrim(title)) > 0),
    CONSTRAINT chk_regulatory_rules_review_status CHECK (
        review_status IN ('draft', 'reviewed', 'active', 'deprecated')
    ),
    CONSTRAINT chk_regulatory_rules_is_current_sync CHECK (
        is_current = (review_status = 'active')
    ),
    CONSTRAINT chk_regulatory_rules_source_url_format CHECK (
        source_url IS NULL OR source_url ~ '^https?://'
    ),
    CONSTRAINT chk_regulatory_rules_conditions_object CHECK (
        conditions IS NULL OR pg_catalog.jsonb_typeof(conditions) = 'object'
    ),
    CONSTRAINT chk_regulatory_rules_reviewed_completeness CHECK (
        review_status = 'draft'
        OR (
            rule_content IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(rule_content)) > 0
            AND conditions IS NOT NULL
            AND source_url IS NOT NULL AND source_url ~ '^https?://'
            AND clause_reference IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(clause_reference)) > 0
            AND effective_date IS NOT NULL
            AND reviewed_by IS NOT NULL
            AND reviewed_at IS NOT NULL
        )
    ),
    CONSTRAINT chk_regulatory_rules_activation_completeness CHECK (
        review_status NOT IN ('active', 'deprecated')
        OR (
            verified_by IS NOT NULL
            AND last_verified_at IS NOT NULL
            AND approved_by IS NOT NULL
            AND activated_at IS NOT NULL
        )
    ),
    CONSTRAINT chk_regulatory_rules_independent_verifier CHECK (
        reviewed_by IS NULL OR verified_by IS NULL OR verified_by <> reviewed_by
    ),
    CONSTRAINT chk_regulatory_rules_superseded_date_sync CHECK (
        (review_status = 'deprecated') = (superseded_date IS NOT NULL)
    )
);

CREATE TRIGGER trg_regulatory_rules_set_updated_at
    BEFORE UPDATE ON public.regulatory_rules
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();

CREATE OR REPLACE FUNCTION public.guard_regulatory_rule_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_jwt_role text;
    v_allow_activation text;
    v_allow_verification text;
    v_allow_review text;
    v_release_status text;
BEGIN
    v_jwt_role := NULLIF(pg_catalog.current_setting('request.jwt.claim.role', true), '');
    v_allow_activation := NULLIF(pg_catalog.current_setting('licentra.allow_rule_activation', true), '');
    v_allow_verification := NULLIF(pg_catalog.current_setting('licentra.allow_rule_verification', true), '');
    v_allow_review := NULLIF(pg_catalog.current_setting('licentra.allow_rule_review', true), '');

    IF TG_OP = 'DELETE' THEN
        IF OLD.review_status IN ('reviewed', 'active', 'deprecated') THEN
            RAISE EXCEPTION 'Cannot delete reviewed, active, or deprecated regulatory rules.';
        END IF;
        RETURN OLD;
    END IF;

    SELECT rs.status INTO v_release_status
    FROM public.regulatory_rule_sets rs
    WHERE rs.regulatory_domain = NEW.regulatory_domain
      AND rs.rule_set_version = NEW.rule_set_version;

    IF TG_OP = 'INSERT' THEN
        IF v_release_status IS DISTINCT FROM 'draft' THEN
            RAISE EXCEPTION 'Rules may only be inserted into a draft rule-set release.';
        END IF;

        IF NEW.review_status <> 'draft' THEN
            RAISE EXCEPTION 'New regulatory rules must be inserted in draft status.';
        END IF;

        RETURN NEW;
    END IF;

    -- TG_OP = 'UPDATE'
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'regulatory_rules id and created_at are immutable.';
    END IF;

    IF OLD.review_status = 'deprecated' THEN
        RAISE EXCEPTION 'Deprecated regulatory rules are completely immutable.';
    END IF;

    -- Reviewed and active rules have immutable substantive fields and provenance.
    IF OLD.review_status IN ('reviewed', 'active') THEN
        IF NEW.regulatory_domain IS DISTINCT FROM OLD.regulatory_domain
            OR NEW.rule_code IS DISTINCT FROM OLD.rule_code
            OR NEW.version IS DISTINCT FROM OLD.version
            OR NEW.rule_set_version IS DISTINCT FROM OLD.rule_set_version
            OR NEW.category IS DISTINCT FROM OLD.category
            OR NEW.title IS DISTINCT FROM OLD.title
            OR NEW.rule_content IS DISTINCT FROM OLD.rule_content
            OR NEW.conditions IS DISTINCT FROM OLD.conditions
            OR NEW.source_url IS DISTINCT FROM OLD.source_url
            OR NEW.clause_reference IS DISTINCT FROM OLD.clause_reference
            OR NEW.effective_date IS DISTINCT FROM OLD.effective_date
            OR NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
            OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
        THEN
            RAISE EXCEPTION 'Substantive fields of reviewed or active rules are immutable; create a new draft version instead.';
        END IF;

        IF OLD.review_status = 'active' THEN
            IF NEW.approved_by IS DISTINCT FROM OLD.approved_by
                OR NEW.activated_at IS DISTINCT FROM OLD.activated_at
            THEN
                RAISE EXCEPTION 'approved_by and activated_at of active rules are immutable.';
            END IF;
        END IF;

        -- Verification metadata updates require the controlled verification guard and privileged role.
        IF NEW.last_verified_at IS DISTINCT FROM OLD.last_verified_at
            OR NEW.verified_by IS DISTINCT FROM OLD.verified_by
        THEN
            IF v_jwt_role IN ('anon', 'authenticated') OR v_allow_verification IS DISTINCT FROM 'on' THEN
                RAISE EXCEPTION 'Rule verification metadata must be updated via verify_regulatory_rule().';
            END IF;
        END IF;

        IF NEW.review_status IS DISTINCT FROM OLD.review_status THEN
            IF OLD.review_status = 'reviewed' AND NEW.review_status = 'active' THEN
                IF v_jwt_role IN ('anon', 'authenticated')
                    OR v_allow_activation IS DISTINCT FROM 'on'
                    OR v_release_status IS DISTINCT FROM 'active'
                THEN
                    RAISE EXCEPTION 'Rules may only transition reviewed -> active inside activate_rule_set_release().';
                END IF;
                IF NEW.superseded_date IS DISTINCT FROM OLD.superseded_date THEN
                    RAISE EXCEPTION 'superseded_date cannot be set when activating a rule.';
                END IF;
            ELSIF OLD.review_status IN ('reviewed', 'active') AND NEW.review_status = 'deprecated' THEN
                IF v_jwt_role IN ('anon', 'authenticated') OR v_allow_activation IS DISTINCT FROM 'on' THEN
                    RAISE EXCEPTION 'Rules may only transition to deprecated via controlled release activation.';
                END IF;
            ELSE
                RAISE EXCEPTION 'Invalid regulatory rule status transition from % to %.', OLD.review_status, NEW.review_status;
            END IF;
        ELSIF NEW.superseded_date IS DISTINCT FROM OLD.superseded_date THEN
            RAISE EXCEPTION 'superseded_date cannot be modified outside deprecation.';
        END IF;

        RETURN NEW;
    END IF;

    -- OLD.review_status = 'draft'
    IF v_release_status IS DISTINCT FROM 'draft' THEN
        RAISE EXCEPTION 'Draft rules cannot be modified once their release is no longer in draft.';
    END IF;

    IF NEW.superseded_date IS DISTINCT FROM OLD.superseded_date THEN
        RAISE EXCEPTION 'superseded_date cannot be modified on a draft rule.';
    END IF;

    IF NEW.last_verified_at IS DISTINCT FROM OLD.last_verified_at
        OR NEW.verified_by IS DISTINCT FROM OLD.verified_by
    THEN
        IF v_jwt_role IN ('anon', 'authenticated') OR v_allow_verification IS DISTINCT FROM 'on' THEN
            RAISE EXCEPTION 'Rule verification metadata must be updated via verify_regulatory_rule().';
        END IF;
    END IF;

    IF NEW.review_status IS DISTINCT FROM OLD.review_status THEN
        IF NEW.review_status <> 'reviewed'
            OR v_jwt_role IN ('anon', 'authenticated')
            OR v_allow_review IS DISTINCT FROM 'on'
        THEN
            RAISE EXCEPTION 'Draft rules may only transition to reviewed via review_regulatory_rule().';
        END IF;
    ELSIF NEW.reviewed_by IS DISTINCT FROM OLD.reviewed_by
        OR NEW.reviewed_at IS DISTINCT FROM OLD.reviewed_at
    THEN
        RAISE EXCEPTION 'reviewed_by and reviewed_at can only be set via review_regulatory_rule().';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_regulatory_rule_changes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_regulatory_rules_guard_changes
    BEFORE INSERT OR UPDATE OR DELETE ON public.regulatory_rules
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_regulatory_rule_changes();
