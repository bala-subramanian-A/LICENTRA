-- 0004_assessments_answers_checklists_reports.sql
-- Licensing assessments, versioned answers, document checklists, compliance reports,
-- and immutability / consistency triggers.

CREATE TABLE public.licensing_assessments (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    business_id uuid NOT NULL REFERENCES public.businesses(id) ON DELETE RESTRICT,
    regulatory_domain text NOT NULL DEFAULT 'fssai',
    status text NOT NULL DEFAULT 'in_progress',
    result_classification text,
    engine_version text NOT NULL,
    questionnaire_version text NOT NULL,
    rule_set_version text NOT NULL,
    upgraded_from_assessment_id uuid,
    upgraded_from_rule_set_version text,
    business_facts_snapshot jsonb NOT NULL DEFAULT '{}'::jsonb,
    deterministic_trace jsonb NOT NULL DEFAULT '{}'::jsonb,
    ai_explanation text,
    ai_model text,
    ai_explanation_version text,
    ai_generated_at timestamptz,
    advisory_disclaimer text NOT NULL DEFAULT 'Provisional regulatory classification only; does not constitute or guarantee FSSAI registration or license approval.',
    completed_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT fk_licensing_assessments_release FOREIGN KEY (regulatory_domain, rule_set_version)
        REFERENCES public.regulatory_rule_sets(regulatory_domain, rule_set_version)
        ON DELETE RESTRICT,
    CONSTRAINT uq_licensing_assessments_id_domain UNIQUE (id, regulatory_domain),
    CONSTRAINT uq_licensing_assessments_id_domain_release UNIQUE (id, regulatory_domain, rule_set_version),
    CONSTRAINT uq_licensing_assessments_id_biz_domain_release UNIQUE (id, business_id, regulatory_domain, rule_set_version),
    CONSTRAINT fk_licensing_assessments_upgrade_source FOREIGN KEY (
        upgraded_from_assessment_id,
        business_id,
        regulatory_domain,
        upgraded_from_rule_set_version
    ) REFERENCES public.licensing_assessments(
        id,
        business_id,
        regulatory_domain,
        rule_set_version
    ) ON DELETE RESTRICT,
    CONSTRAINT uq_licensing_assessments_single_upgrade_successor UNIQUE (upgraded_from_assessment_id),
    CONSTRAINT chk_licensing_assessments_nonblank_metadata CHECK (
        pg_catalog.length(pg_catalog.btrim(regulatory_domain)) > 0
        AND pg_catalog.length(pg_catalog.btrim(engine_version)) > 0
        AND pg_catalog.length(pg_catalog.btrim(questionnaire_version)) > 0
        AND pg_catalog.length(pg_catalog.btrim(rule_set_version)) > 0
        AND pg_catalog.jsonb_typeof(business_facts_snapshot) = 'object'
        AND pg_catalog.jsonb_typeof(deterministic_trace) = 'object'
    ),
    CONSTRAINT chk_licensing_assessments_result_classification CHECK (
        result_classification IS NULL
        OR (
            pg_catalog.length(pg_catalog.btrim(result_classification)) > 0
            AND (
                regulatory_domain <> 'fssai'
                OR result_classification IN (
                    'basic_registration',
                    'state_license',
                    'central_license',
                    'manual_review_required',
                    'insufficient_data'
                )
            )
        )
    ),
    CONSTRAINT chk_licensing_assessments_status CHECK (
        status IN ('in_progress', 'completed', 'superseded', 'upgraded', 'abandoned')
    ),
    CONSTRAINT chk_licensing_assessments_upgrade_pair CHECK (
        (upgraded_from_assessment_id IS NULL) = (upgraded_from_rule_set_version IS NULL)
    ),
    CONSTRAINT chk_licensing_assessments_upgrade_not_self_same_release CHECK (
        upgraded_from_assessment_id IS NULL
        OR (upgraded_from_assessment_id <> id AND upgraded_from_rule_set_version <> rule_set_version)
    ),
    CONSTRAINT chk_licensing_assessments_completed_snapshot CHECK (
        status NOT IN ('completed', 'superseded')
        OR (
            result_classification IS NOT NULL
            AND completed_at IS NOT NULL
            AND pg_catalog.jsonb_typeof(business_facts_snapshot) = 'object'
            AND business_facts_snapshot <> '{}'::jsonb
            AND pg_catalog.jsonb_typeof(deterministic_trace) = 'object'
            AND deterministic_trace <> '{}'::jsonb
        )
    ),
    CONSTRAINT chk_licensing_assessments_upgrade_trace_preserved CHECK (
        upgraded_from_assessment_id IS NULL
        OR status NOT IN ('completed', 'superseded')
        OR (deterministic_trace ? 'upgrade')
    ),
    CONSTRAINT chk_licensing_assessments_ai_provenance_consistency CHECK (
        (
            ai_explanation IS NULL
            AND ai_model IS NULL
            AND ai_explanation_version IS NULL
            AND ai_generated_at IS NULL
        )
        OR (
            ai_explanation IS NOT NULL
            AND pg_catalog.length(pg_catalog.btrim(ai_explanation)) > 0
            AND ai_model IS NOT NULL
            AND pg_catalog.length(pg_catalog.btrim(ai_model)) > 0
            AND ai_explanation_version IS NOT NULL
            AND pg_catalog.length(pg_catalog.btrim(ai_explanation_version)) > 0
            AND ai_generated_at IS NOT NULL
        )
    )
);

CREATE OR REPLACE FUNCTION public.guard_licensing_assessment_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_jwt_role text;
    v_source_status text;
    v_allow_completion text;
    v_allow_upgrade text;
    v_allow_ai_update text;
BEGIN
    v_jwt_role := NULLIF(pg_catalog.current_setting('request.jwt.claim.role', true), '');
    v_allow_completion := NULLIF(pg_catalog.current_setting('licentra.allow_assessment_completion', true), '');
    v_allow_upgrade := NULLIF(pg_catalog.current_setting('licentra.allow_assessment_upgrade', true), '');
    v_allow_ai_update := NULLIF(pg_catalog.current_setting('licentra.allow_assessment_ai_update', true), '');

    IF TG_OP = 'DELETE' THEN
        IF OLD.status IN ('completed', 'superseded', 'upgraded') THEN
            RAISE EXCEPTION 'Cannot delete %, %, or % assessments.', 'completed', 'superseded', 'upgraded';
        END IF;
        RETURN OLD;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.status <> 'in_progress' THEN
            RAISE EXCEPTION 'New assessments must start in in_progress status.';
        END IF;

        IF NEW.upgraded_from_assessment_id IS NOT NULL THEN
            IF v_jwt_role IN ('anon', 'authenticated') OR v_allow_upgrade IS DISTINCT FROM 'on' THEN
                RAISE EXCEPTION 'Upgraded assessments must be created via upgrade_in_progress_assessment().';
            END IF;

            SELECT a.status INTO v_source_status
            FROM public.licensing_assessments a
            WHERE a.id = NEW.upgraded_from_assessment_id;

            IF v_source_status IS DISTINCT FROM 'in_progress' THEN
                RAISE EXCEPTION 'Source assessment for upgrade must currently be in_progress.';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    -- TG_OP = 'UPDATE'
    IF NEW.id IS DISTINCT FROM OLD.id OR NEW.created_at IS DISTINCT FROM OLD.created_at THEN
        RAISE EXCEPTION 'licensing_assessments id and created_at are immutable.';
    END IF;

    IF OLD.status IN ('superseded', 'upgraded', 'abandoned') THEN
        RAISE EXCEPTION 'Assessments in % status are completely immutable.', OLD.status;
    END IF;

    IF OLD.status = 'completed' THEN
        IF NEW.business_id IS DISTINCT FROM OLD.business_id
            OR NEW.regulatory_domain IS DISTINCT FROM OLD.regulatory_domain
            OR NEW.result_classification IS DISTINCT FROM OLD.result_classification
            OR NEW.engine_version IS DISTINCT FROM OLD.engine_version
            OR NEW.questionnaire_version IS DISTINCT FROM OLD.questionnaire_version
            OR NEW.rule_set_version IS DISTINCT FROM OLD.rule_set_version
            OR NEW.upgraded_from_assessment_id IS DISTINCT FROM OLD.upgraded_from_assessment_id
            OR NEW.upgraded_from_rule_set_version IS DISTINCT FROM OLD.upgraded_from_rule_set_version
            OR NEW.business_facts_snapshot IS DISTINCT FROM OLD.business_facts_snapshot
            OR NEW.deterministic_trace IS DISTINCT FROM OLD.deterministic_trace
            OR NEW.advisory_disclaimer IS DISTINCT FROM OLD.advisory_disclaimer
            OR NEW.completed_at IS DISTINCT FROM OLD.completed_at
        THEN
            RAISE EXCEPTION 'Deterministic results and snapshots on completed assessments are immutable.';
        END IF;

        IF NEW.status IS DISTINCT FROM OLD.status THEN
            IF NEW.status <> 'superseded'
                OR v_jwt_role IN ('anon', 'authenticated')
                OR v_allow_completion IS DISTINCT FROM 'on'
            THEN
                RAISE EXCEPTION 'Completed assessments may only transition to superseded during newer completion.';
            END IF;

            IF NEW.ai_explanation IS DISTINCT FROM OLD.ai_explanation
                OR NEW.ai_model IS DISTINCT FROM OLD.ai_model
                OR NEW.ai_explanation_version IS DISTINCT FROM OLD.ai_explanation_version
                OR NEW.ai_generated_at IS DISTINCT FROM OLD.ai_generated_at
            THEN
                RAISE EXCEPTION 'Cannot mutate AI explanation while superseding a completed assessment.';
            END IF;
        ELSIF NEW.ai_explanation IS DISTINCT FROM OLD.ai_explanation
            OR NEW.ai_model IS DISTINCT FROM OLD.ai_model
            OR NEW.ai_explanation_version IS DISTINCT FROM OLD.ai_explanation_version
            OR NEW.ai_generated_at IS DISTINCT FROM OLD.ai_generated_at
        THEN
            IF v_jwt_role IN ('anon', 'authenticated') OR v_allow_ai_update IS DISTINCT FROM 'on' THEN
                RAISE EXCEPTION 'AI explanations must be updated via update_assessment_ai_explanation().';
            END IF;
        END IF;

        RETURN NEW;
    END IF;

    -- OLD.status = 'in_progress'
    IF NEW.business_id IS DISTINCT FROM OLD.business_id
        OR NEW.regulatory_domain IS DISTINCT FROM OLD.regulatory_domain
        OR NEW.rule_set_version IS DISTINCT FROM OLD.rule_set_version
        OR NEW.upgraded_from_assessment_id IS DISTINCT FROM OLD.upgraded_from_assessment_id
        OR NEW.upgraded_from_rule_set_version IS DISTINCT FROM OLD.upgraded_from_rule_set_version
    THEN
        RAISE EXCEPTION 'Assessment business, domain, rule_set_version, and upgrade source cannot be mutated in place.';
    END IF;

    IF NEW.status = 'completed' AND (v_jwt_role IN ('anon', 'authenticated') OR v_allow_completion IS DISTINCT FROM 'on') THEN
        RAISE EXCEPTION 'Assessments must be completed via complete_licensing_assessment().';
    END IF;

    IF NEW.status = 'upgraded' AND (v_jwt_role IN ('anon', 'authenticated') OR v_allow_upgrade IS DISTINCT FROM 'on') THEN
        RAISE EXCEPTION 'Assessments must be upgraded via upgrade_in_progress_assessment().';
    END IF;

    IF NEW.status = 'superseded' THEN
        RAISE EXCEPTION 'An in_progress assessment cannot transition directly to superseded.';
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_licensing_assessment_changes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_licensing_assessments_guard_changes
    BEFORE INSERT OR UPDATE OR DELETE ON public.licensing_assessments
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_licensing_assessment_changes();

CREATE TRIGGER trg_licensing_assessments_set_updated_at
    BEFORE UPDATE ON public.licensing_assessments
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();


CREATE TABLE public.assessment_answers (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    assessment_id uuid NOT NULL REFERENCES public.licensing_assessments(id) ON DELETE RESTRICT,
    question_id text NOT NULL,
    answer_version integer NOT NULL DEFAULT 1,
    is_current boolean NOT NULL DEFAULT true,
    answer_value jsonb NOT NULL,
    answered_by uuid NOT NULL REFERENCES public.profiles(id) ON DELETE RESTRICT,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT uq_assessment_answers_version UNIQUE (assessment_id, question_id, answer_version),
    CONSTRAINT chk_assessment_answers_version_positive CHECK (answer_version > 0),
    CONSTRAINT chk_assessment_answers_question_nonempty CHECK (pg_catalog.length(pg_catalog.btrim(question_id)) > 0)
);

CREATE OR REPLACE FUNCTION public.guard_assessment_answer_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_assessment_status text;
    v_allow_versioning text;
BEGIN
    v_allow_versioning := NULLIF(pg_catalog.current_setting('licentra.allow_answer_versioning', true), '');

    IF TG_OP = 'DELETE' THEN
        RAISE EXCEPTION 'assessment_answers records are append-only and cannot be deleted.';
    END IF;

    SELECT a.status INTO v_assessment_status
    FROM public.licensing_assessments a
    WHERE a.id = NEW.assessment_id;

    IF v_assessment_status IS DISTINCT FROM 'in_progress' THEN
        RAISE EXCEPTION 'Answers can only be recorded while the assessment is in_progress (current: %).', COALESCE(v_assessment_status, 'missing');
    END IF;

    IF TG_OP = 'UPDATE' THEN
        IF NEW.id IS DISTINCT FROM OLD.id
            OR NEW.assessment_id IS DISTINCT FROM OLD.assessment_id
            OR NEW.question_id IS DISTINCT FROM OLD.question_id
            OR NEW.answer_version IS DISTINCT FROM OLD.answer_version
            OR NEW.answer_value IS DISTINCT FROM OLD.answer_value
            OR NEW.answered_by IS DISTINCT FROM OLD.answered_by
            OR NEW.created_at IS DISTINCT FROM OLD.created_at
        THEN
            RAISE EXCEPTION 'Historical assessment answer values are immutable; append a new answer_version instead.';
        END IF;

        IF NOT (OLD.is_current = true AND NEW.is_current = false AND v_allow_versioning = 'on') THEN
            RAISE EXCEPTION 'Answer version deactivation is permitted only through record_assessment_answer().';
        END IF;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_assessment_answer_changes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_assessment_answers_guard_changes
    BEFORE INSERT OR UPDATE OR DELETE ON public.assessment_answers
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_assessment_answer_changes();

CREATE TRIGGER trg_assessment_answers_set_updated_at
    BEFORE UPDATE ON public.assessment_answers
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();


CREATE TABLE public.document_checklists (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    assessment_id uuid NOT NULL,
    regulatory_domain text NOT NULL DEFAULT 'fssai',
    rule_set_version text NOT NULL,
    document_id text NOT NULL,
    document_title text NOT NULL,
    applicability_status text NOT NULL,
    reason text NOT NULL,
    regulatory_rule_id uuid,
    rule_code text,
    rule_version integer,
    clause_reference text,
    source_url text,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT fk_document_checklists_assessment FOREIGN KEY (assessment_id, regulatory_domain, rule_set_version)
        REFERENCES public.licensing_assessments(id, regulatory_domain, rule_set_version)
        ON DELETE RESTRICT,
    CONSTRAINT fk_document_checklists_rule FOREIGN KEY (
        regulatory_rule_id,
        regulatory_domain,
        rule_set_version,
        rule_code,
        rule_version,
        clause_reference,
        source_url
    ) REFERENCES public.regulatory_rules(
        id,
        regulatory_domain,
        rule_set_version,
        rule_code,
        version,
        clause_reference,
        source_url
    ) ON DELETE RESTRICT,
    CONSTRAINT uq_document_checklists_assessment_doc UNIQUE (assessment_id, document_id),
    CONSTRAINT chk_document_checklists_nonblank_text CHECK (
        pg_catalog.length(pg_catalog.btrim(document_id)) > 0
        AND pg_catalog.length(pg_catalog.btrim(document_title)) > 0
        AND pg_catalog.length(pg_catalog.btrim(reason)) > 0
    ),
    CONSTRAINT chk_document_checklists_status CHECK (
        applicability_status IN ('applicable', 'conditional', 'inapplicable', 'unresolved')
    ),
    CONSTRAINT chk_document_checklists_rule_snapshot CHECK (
        (
            applicability_status = 'unresolved'
            AND (
                (
                    regulatory_rule_id IS NULL
                    AND rule_code IS NULL
                    AND rule_version IS NULL
                    AND clause_reference IS NULL
                    AND source_url IS NULL
                )
                OR (
                    regulatory_rule_id IS NOT NULL
                    AND rule_code IS NOT NULL
                    AND rule_version IS NOT NULL
                    AND clause_reference IS NOT NULL
                    AND source_url IS NOT NULL
                )
            )
        )
        OR (
            applicability_status <> 'unresolved'
            AND regulatory_rule_id IS NOT NULL
            AND rule_code IS NOT NULL
            AND rule_version IS NOT NULL
            AND clause_reference IS NOT NULL
            AND source_url IS NOT NULL
        )
    )
);

CREATE OR REPLACE FUNCTION public.guard_document_checklist_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_jwt_role text;
    v_assessment_status text;
    v_allow_completion text;
BEGIN
    v_jwt_role := NULLIF(pg_catalog.current_setting('request.jwt.claim.role', true), '');
    v_allow_completion := NULLIF(pg_catalog.current_setting('licentra.allow_assessment_completion', true), '');

    IF v_jwt_role IN ('anon', 'authenticated') OR v_allow_completion IS DISTINCT FROM 'on' THEN
        RAISE EXCEPTION 'document_checklists may only be written by complete_licensing_assessment().';
    END IF;

    SELECT a.status INTO v_assessment_status
    FROM public.licensing_assessments a
    WHERE a.id = COALESCE(NEW.assessment_id, OLD.assessment_id);

    IF v_assessment_status IS DISTINCT FROM 'in_progress' THEN
        RAISE EXCEPTION 'Cannot modify document_checklists once parent assessment is %.', COALESCE(v_assessment_status, 'missing');
    END IF;

    IF TG_OP = 'DELETE' THEN
        RETURN OLD;
    END IF;

    RETURN NEW;
END;
$$;

REVOKE ALL ON FUNCTION public.guard_document_checklist_changes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_document_checklists_guard_changes
    BEFORE INSERT OR UPDATE OR DELETE ON public.document_checklists
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_document_checklist_changes();

CREATE TRIGGER trg_document_checklists_set_updated_at
    BEFORE UPDATE ON public.document_checklists
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();


CREATE TABLE public.compliance_reports (
    id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
    assessment_id uuid NOT NULL,
    regulatory_domain text NOT NULL DEFAULT 'fssai',
    report_version integer NOT NULL,
    storage_bucket text NOT NULL DEFAULT 'compliance-reports',
    storage_path text,
    content_sha256 text,
    generation_status text NOT NULL DEFAULT 'pending',
    error_message text,
    generated_at timestamptz,
    created_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    updated_at timestamptz NOT NULL DEFAULT pg_catalog.now(),
    CONSTRAINT fk_compliance_reports_assessment_domain FOREIGN KEY (assessment_id, regulatory_domain)
        REFERENCES public.licensing_assessments(id, regulatory_domain)
        ON DELETE RESTRICT,
    CONSTRAINT uq_compliance_reports_assessment_version UNIQUE (assessment_id, report_version),
    CONSTRAINT chk_compliance_reports_version_positive CHECK (report_version > 0),
    CONSTRAINT chk_compliance_reports_bucket CHECK (storage_bucket = 'compliance-reports'),
    CONSTRAINT chk_compliance_reports_storage_path_format CHECK (
        storage_path IS NULL
        OR storage_path ~ '^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/v[0-9]+-[0-9a-f-]{36}\.pdf$'
    ),
    CONSTRAINT chk_compliance_reports_sha256_format CHECK (
        content_sha256 IS NULL OR content_sha256 ~ '^[0-9a-f]{64}$'
    ),
    CONSTRAINT chk_compliance_reports_status CHECK (
        generation_status IN ('pending', 'generating', 'completed', 'failed')
    ),
    CONSTRAINT chk_compliance_reports_completed_fields CHECK (
        generation_status <> 'completed'
        OR (
            storage_bucket = 'compliance-reports'
            AND storage_path IS NOT NULL
            AND content_sha256 IS NOT NULL
            AND generated_at IS NOT NULL
        )
    ),
    CONSTRAINT chk_compliance_reports_failed_error CHECK (
        generation_status <> 'failed'
        OR (error_message IS NOT NULL AND pg_catalog.length(pg_catalog.btrim(error_message)) > 0)
    )
);


CREATE OR REPLACE FUNCTION public.guard_compliance_report_changes()
RETURNS trigger
LANGUAGE plpgsql
SET search_path = ''
AS $$
DECLARE
    v_jwt_role text;
    v_allow_report text;
BEGIN
    v_jwt_role := NULLIF(
        pg_catalog.current_setting('request.jwt.claim.role', true),
        ''
    );

    v_allow_report := NULLIF(
        pg_catalog.current_setting('licentra.allow_report_lifecycle', true),
        ''
    );

    -- Every mutation must pass through a controlled report RPC.
    IF v_jwt_role IN ('anon', 'authenticated')
       OR v_allow_report IS DISTINCT FROM 'on' THEN
        RAISE EXCEPTION
            'compliance_reports mutations must execute through controlled report RPCs.';
    END IF;

    IF TG_OP = 'DELETE' THEN
        IF OLD.generation_status IN ('completed', 'failed') THEN
            RAISE EXCEPTION
                'Cannot delete % compliance reports.',
                OLD.generation_status;
        END IF;

        RETURN OLD;
    END IF;

    IF TG_OP = 'INSERT' THEN
        IF NEW.generation_status <> 'pending' THEN
            RAISE EXCEPTION
                'New compliance reports must start in pending status.';
        END IF;

        RETURN NEW;
    END IF;

    -- TG_OP = UPDATE
    IF OLD.generation_status = 'completed' THEN
        RAISE EXCEPTION
            'Completed compliance reports are immutable; create a new report_version to regenerate.';
    END IF;

    IF OLD.generation_status = 'failed' THEN
        RAISE EXCEPTION
            'Failed compliance reports are immutable; allocate a new report_version to retry.';
    END IF;

    IF NEW.id IS DISTINCT FROM OLD.id
        OR NEW.assessment_id IS DISTINCT FROM OLD.assessment_id
        OR NEW.regulatory_domain IS DISTINCT FROM OLD.regulatory_domain
        OR NEW.report_version IS DISTINCT FROM OLD.report_version
        OR NEW.created_at IS DISTINCT FROM OLD.created_at
    THEN
        RAISE EXCEPTION
            'compliance_reports identity and version fields are immutable.';
    END IF;

    IF NEW.generation_status IS DISTINCT FROM OLD.generation_status THEN
        IF NOT (
            (OLD.generation_status = 'pending'
                AND NEW.generation_status IN ('generating', 'failed'))
            OR
            (OLD.generation_status = 'generating'
                AND NEW.generation_status IN ('completed', 'failed'))
        ) THEN
            RAISE EXCEPTION
                'Invalid report generation_status transition from % to %.',
                OLD.generation_status,
                NEW.generation_status;
        END IF;
    END IF;

    RETURN NEW;
END;
$$;


REVOKE ALL ON FUNCTION public.guard_compliance_report_changes() FROM PUBLIC, anon, authenticated;

CREATE TRIGGER trg_compliance_reports_guard_changes
    BEFORE INSERT OR UPDATE OR DELETE ON public.compliance_reports
    FOR EACH ROW
    EXECUTE FUNCTION public.guard_compliance_report_changes();

CREATE TRIGGER trg_compliance_reports_set_updated_at
    BEFORE UPDATE ON public.compliance_reports
    FOR EACH ROW
    EXECUTE FUNCTION public.set_updated_at();
