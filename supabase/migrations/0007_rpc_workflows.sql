-- 0007_rpc_workflows.sql
-- Controlled SECURITY DEFINER RPCs enforcing canonical row-locking order,
-- active-account and ownership checks, governance authorization, and state invariants.
--
-- Canonical row-locking order across all RPCs and triggers:
--   1. public.regulatory_rule_sets
--   2. public.regulatory_rules
--   3. public.business_activities
--   4. public.businesses
--   5. public.profiles
--   6. public.licensing_assessments
--   7. public.assessment_answers
--   8. public.document_checklists
--   9. public.compliance_reports

-- ---------------------------------------------------------------------------
-- 1. Assessment answer versioning (user-callable via authenticated JWT)
-- ---------------------------------------------------------------------------
-- Note: Because the current 9-table schema does not store a questionnaire question
-- catalogue, FastAPI must validate question_id and answer_value against the
-- assessment's questionnaire_version before forwarding to record_assessment_answer().
CREATE OR REPLACE FUNCTION public.record_assessment_answer(
    p_assessment_id uuid,
    p_question_id text,
    p_answer_value jsonb
)
RETURNS public.assessment_answers
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_user_id uuid;
    v_account_status text;
    v_business_id uuid;
    v_business_owner_id uuid;
    v_business_status text;
    v_assessment_status text;
    v_prev_answer_id uuid;
    v_prev_version integer;
    v_inserted public.assessment_answers;
BEGIN
    v_user_id := auth.uid();
    IF v_user_id IS NULL THEN
        RAISE EXCEPTION 'Authentication required to record assessment answers.';
    END IF;

    IF p_question_id IS NULL OR pg_catalog.length(pg_catalog.btrim(p_question_id)) = 0 THEN
        RAISE EXCEPTION 'question_id must not be empty.';
    END IF;

    IF p_answer_value IS NULL THEN
        RAISE EXCEPTION 'answer_value must not be null.';
    END IF;

    -- Lookup target business_id before acquiring canonical locks (4. businesses -> 5. profiles -> 6. licensing_assessments)
    SELECT a.business_id INTO v_business_id
    FROM public.licensing_assessments a
    WHERE a.id = p_assessment_id;

    IF v_business_id IS NULL THEN
        RAISE EXCEPTION 'Assessment % not found.', p_assessment_id;
    END IF;

    -- 4. Lock business FOR SHARE
    SELECT b.owner_id, b.status INTO v_business_owner_id, v_business_status
    FROM public.businesses b
    WHERE b.id = v_business_id
    FOR SHARE;

    IF v_business_owner_id IS DISTINCT FROM v_user_id THEN
        RAISE EXCEPTION 'Access denied: user does not own this business.';
    END IF;

    IF v_business_status = 'archived' THEN
        RAISE EXCEPTION 'Cannot record answers for an archived business.';
    END IF;

    -- 5. Lock profile FOR SHARE
    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = v_user_id
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Account is not active.';
    END IF;

    -- 6. Lock assessment FOR UPDATE
    SELECT a.status INTO v_assessment_status
    FROM public.licensing_assessments a
    WHERE a.id = p_assessment_id
      AND a.business_id = v_business_id
    FOR UPDATE;

    IF v_assessment_status IS DISTINCT FROM 'in_progress' THEN
        RAISE EXCEPTION 'Cannot record answers unless assessment is in_progress (current: %).', v_assessment_status;
    END IF;

    -- 7. Lock current answer row (if any) FOR UPDATE
    SELECT aa.id, aa.answer_version INTO v_prev_answer_id, v_prev_version
    FROM public.assessment_answers aa
    WHERE aa.assessment_id = p_assessment_id
      AND aa.question_id = p_question_id
      AND aa.is_current = true
    FOR UPDATE;

    PERFORM pg_catalog.set_config('licentra.allow_answer_versioning', 'on', true);

    IF v_prev_answer_id IS NOT NULL THEN
        UPDATE public.assessment_answers
        SET is_current = false
        WHERE id = v_prev_answer_id;
    END IF;

    INSERT INTO public.assessment_answers (
        assessment_id,
        question_id,
        answer_version,
        is_current,
        answer_value,
        answered_by
    )
    VALUES (
        p_assessment_id,
        p_question_id,
        COALESCE(v_prev_version, 0) + 1,
        true,
        p_answer_value,
        v_user_id
    )
    RETURNING * INTO v_inserted;

    RETURN v_inserted;
END;
$$;

REVOKE ALL ON FUNCTION public.record_assessment_answer(uuid, text, jsonb) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.record_assessment_answer(uuid, text, jsonb) TO authenticated;


-- ---------------------------------------------------------------------------
-- 2. Assessment lifecycle & completion (service_role only)
-- ---------------------------------------------------------------------------
-- Trusted backend boundary: FastAPI must verify the Supabase Auth JWT and derive
-- p_actor_user_id from the verified JWT/authorization context—never from client input.
CREATE OR REPLACE FUNCTION public.create_licensing_assessment(
    p_actor_user_id uuid,
    p_business_id uuid,
    p_regulatory_domain text,
    p_engine_version text,
    p_questionnaire_version text
)
RETURNS public.licensing_assessments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_rule_set_version text;
    v_business_owner_id uuid;
    v_business_status text;
    v_created public.licensing_assessments;
BEGIN
    IF p_actor_user_id IS NULL THEN
        RAISE EXCEPTION 'p_actor_user_id is required.';
    END IF;

    -- 1. Lock active rule-set release FOR SHARE
    SELECT rs.rule_set_version INTO v_rule_set_version
    FROM public.regulatory_rule_sets rs
    WHERE rs.regulatory_domain = p_regulatory_domain
      AND rs.status = 'active'
    FOR SHARE;

    IF v_rule_set_version IS NULL THEN
        RAISE EXCEPTION 'No active regulatory rule-set release found for domain %.', p_regulatory_domain;
    END IF;

    -- 4. Lock business FOR SHARE
    SELECT b.owner_id, b.status INTO v_business_owner_id, v_business_status
    FROM public.businesses b
    WHERE b.id = p_business_id
    FOR SHARE;

    IF v_business_owner_id IS DISTINCT FROM p_actor_user_id THEN
        RAISE EXCEPTION 'Access denied: user does not own business %.', p_business_id;
    END IF;

    IF v_business_status = 'archived' THEN
        RAISE EXCEPTION 'Cannot create assessment for an archived business.';
    END IF;

    -- 5. Lock profile FOR SHARE
    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = p_actor_user_id
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Account is not active.';
    END IF;

    INSERT INTO public.licensing_assessments (
        business_id,
        regulatory_domain,
        status,
        engine_version,
        questionnaire_version,
        rule_set_version
    )
    VALUES (
        p_business_id,
        p_regulatory_domain,
        'in_progress',
        p_engine_version,
        p_questionnaire_version,
        v_rule_set_version
    )
    RETURNING * INTO v_created;

    RETURN v_created;
END;
$$;

REVOKE ALL ON FUNCTION public.create_licensing_assessment(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_licensing_assessment(uuid, uuid, text, text, text) TO service_role;


CREATE OR REPLACE FUNCTION public.complete_licensing_assessment(
    p_actor_user_id uuid,
    p_assessment_id uuid,
    p_result_classification text,
    p_business_facts_snapshot jsonb,
    p_deterministic_trace jsonb,
    p_checklist_items jsonb
)
RETURNS public.licensing_assessments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_business_id uuid;
    v_domain text;
    v_rule_set_version text;
    v_release_status text;
    v_business_owner_id uuid;
    v_business_status text;
    v_assessment public.licensing_assessments;
    v_final_trace jsonb;
    v_invalid_items integer;
    v_completed public.licensing_assessments;
BEGIN
    IF p_actor_user_id IS NULL THEN
        RAISE EXCEPTION 'p_actor_user_id is required.';
    END IF;

    IF p_result_classification IS NULL OR pg_catalog.length(pg_catalog.btrim(p_result_classification)) = 0 THEN
        RAISE EXCEPTION 'p_result_classification must be a nonblank string.';
    END IF;

    IF p_business_facts_snapshot IS NULL
        OR pg_catalog.jsonb_typeof(p_business_facts_snapshot) IS DISTINCT FROM 'object'
        OR p_business_facts_snapshot = '{}'::jsonb
    THEN
        RAISE EXCEPTION 'p_business_facts_snapshot must be a non-empty JSON object.';
    END IF;

    IF p_deterministic_trace IS NULL
        OR pg_catalog.jsonb_typeof(p_deterministic_trace) IS DISTINCT FROM 'object'
        OR p_deterministic_trace = '{}'::jsonb
    THEN
        RAISE EXCEPTION 'p_deterministic_trace must be a non-empty JSON object.';
    END IF;

    IF p_checklist_items IS NULL OR pg_catalog.jsonb_typeof(p_checklist_items) IS DISTINCT FROM 'array' THEN
        RAISE EXCEPTION 'p_checklist_items must be a JSON array.';
    END IF;

    -- Read routing coordinates prior to canonical locking
    SELECT a.business_id, a.regulatory_domain, a.rule_set_version
    INTO v_business_id, v_domain, v_rule_set_version
    FROM public.licensing_assessments a
    WHERE a.id = p_assessment_id;

    IF v_business_id IS NULL THEN
        RAISE EXCEPTION 'Assessment % not found.', p_assessment_id;
    END IF;

    -- 1. Lock pinned rule-set release FOR SHARE and reject superseded releases
    SELECT rs.status INTO v_release_status
    FROM public.regulatory_rule_sets rs
    WHERE rs.regulatory_domain = v_domain
      AND rs.rule_set_version = v_rule_set_version
    FOR SHARE;

    IF v_release_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'RULE_SET_SUPERSEDED: rule-set release % for domain % is %; upgrade assessment before completion.',
            v_rule_set_version, v_domain, COALESCE(v_release_status, 'missing');
    END IF;

    -- 4. Lock business FOR UPDATE to serialize completion per business
    SELECT b.owner_id, b.status INTO v_business_owner_id, v_business_status
    FROM public.businesses b
    WHERE b.id = v_business_id
    FOR UPDATE;

    IF v_business_owner_id IS DISTINCT FROM p_actor_user_id THEN
        RAISE EXCEPTION 'Access denied: user does not own business %.', v_business_id;
    END IF;

    IF v_business_status = 'archived' THEN
        RAISE EXCEPTION 'Cannot complete assessment for an archived business.';
    END IF;

    -- 5. Lock actor profile FOR SHARE
    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = p_actor_user_id
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Account is not active.';
    END IF;

    -- 6. Lock all existing completed assessments for (business_id, domain) AND target assessment in ascending id order
    PERFORM a.id
    FROM public.licensing_assessments a
    WHERE a.business_id = v_business_id
      AND a.regulatory_domain = v_domain
      AND (a.status = 'completed' OR a.id = p_assessment_id)
    ORDER BY a.id ASC
    FOR UPDATE;

    SELECT * INTO v_assessment
    FROM public.licensing_assessments a
    WHERE a.id = p_assessment_id;

    IF v_assessment.status IS DISTINCT FROM 'in_progress' THEN
        RAISE EXCEPTION 'Assessment % cannot be completed from status %.', p_assessment_id, v_assessment.status;
    END IF;

    IF v_assessment.rule_set_version IS DISTINCT FROM v_rule_set_version THEN
        RAISE EXCEPTION 'Assessment rule_set_version changed unexpectedly.';
    END IF;

    IF v_domain = 'fssai' AND p_result_classification NOT IN (
        'basic_registration',
        'state_license',
        'central_license',
        'manual_review_required',
        'insufficient_data'
    ) THEN
        RAISE EXCEPTION 'Invalid FSSAI result_classification: %.', p_result_classification;
    END IF;

    IF pg_catalog.jsonb_array_length(p_checklist_items) > 0 THEN
        SELECT pg_catalog.count(*)::integer INTO v_invalid_items
        FROM pg_catalog.jsonb_array_elements(p_checklist_items) AS elem
        WHERE pg_catalog.jsonb_typeof(elem) IS DISTINCT FROM 'object'
           OR NULLIF(pg_catalog.btrim(COALESCE(elem ->> 'document_id', '')), '') IS NULL
           OR NULLIF(pg_catalog.btrim(COALESCE(elem ->> 'document_title', '')), '') IS NULL
           OR NULLIF(pg_catalog.btrim(COALESCE(elem ->> 'reason', '')), '') IS NULL
           OR COALESCE(elem ->> 'applicability_status', '') NOT IN (
               'applicable',
               'conditional',
               'inapplicable',
               'unresolved'
           )
           OR (
               (COALESCE(elem ->> 'applicability_status', '') <> 'unresolved' OR (elem ->> 'regulatory_rule_id') IS NOT NULL)
               AND (
                   NULLIF(pg_catalog.btrim(COALESCE(elem ->> 'regulatory_rule_id', '')), '') IS NULL
                   OR NULLIF(pg_catalog.btrim(COALESCE(elem ->> 'rule_code', '')), '') IS NULL
                   OR (elem ->> 'rule_version') IS NULL
                   OR (elem ->> 'rule_version') !~ '^[0-9]+$'
                   OR NULLIF(pg_catalog.btrim(COALESCE(elem ->> 'clause_reference', '')), '') IS NULL
                   OR NULLIF(pg_catalog.btrim(COALESCE(elem ->> 'source_url', '')), '') IS NULL
               )
           );

        IF v_invalid_items > 0 THEN
            RAISE EXCEPTION 'p_checklist_items contains % invalid checklist item(s).', v_invalid_items;
        END IF;
    END IF;

    v_final_trace := p_deterministic_trace;
    IF v_assessment.upgraded_from_assessment_id IS NOT NULL THEN
        IF v_assessment.deterministic_trace ? 'upgrade' AND NOT (v_final_trace ? 'upgrade') THEN
            v_final_trace := v_final_trace || pg_catalog.jsonb_build_object('upgrade', v_assessment.deterministic_trace -> 'upgrade');
        END IF;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_assessment_completion', 'on', true);

    -- Supersede prior completed assessment(s) before completing the new assessment
    UPDATE public.licensing_assessments
    SET status = 'superseded'
    WHERE business_id = v_business_id
      AND regulatory_domain = v_domain
      AND status = 'completed'
      AND id <> p_assessment_id;

    -- 8. Write deterministic document checklist rows under the active in_progress assessment
    DELETE FROM public.document_checklists
    WHERE assessment_id = p_assessment_id;

    IF p_checklist_items IS NOT NULL AND pg_catalog.jsonb_array_length(p_checklist_items) > 0 THEN
        INSERT INTO public.document_checklists (
            assessment_id,
            regulatory_domain,
            rule_set_version,
            document_id,
            document_title,
            applicability_status,
            reason,
            regulatory_rule_id,
            rule_code,
            rule_version,
            clause_reference,
            source_url
        )
        SELECT
            p_assessment_id,
            v_domain,
            v_rule_set_version,
            item.document_id,
            item.document_title,
            item.applicability_status,
            item.reason,
            item.regulatory_rule_id,
            item.rule_code,
            item.rule_version,
            item.clause_reference,
            item.source_url
        FROM pg_catalog.jsonb_to_recordset(p_checklist_items) AS item(
            document_id text,
            document_title text,
            applicability_status text,
            reason text,
            regulatory_rule_id uuid,
            rule_code text,
            rule_version integer,
            clause_reference text,
            source_url text
        );
    END IF;

    UPDATE public.licensing_assessments
    SET
        status = 'completed',
        result_classification = p_result_classification,
        business_facts_snapshot = p_business_facts_snapshot,
        deterministic_trace = v_final_trace,
        completed_at = pg_catalog.now()
    WHERE id = p_assessment_id
    RETURNING * INTO v_completed;

    RETURN v_completed;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_licensing_assessment(uuid, uuid, text, jsonb, jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_licensing_assessment(uuid, uuid, text, jsonb, jsonb, jsonb) TO service_role;


-- Version-controlled approved questionnaire compatibility catalog.
-- Returns only verified compatible (source_question_id -> target_question_id) mappings.
CREATE OR REPLACE FUNCTION public.get_approved_questionnaire_mapping(
    p_domain text,
    p_source_questionnaire_version text,
    p_target_questionnaire_version text,
    p_mapping_version text
)
RETURNS TABLE (
    source_question_id text,
    target_question_id text,
    compatibility_status text
)
LANGUAGE plpgsql
STABLE
SET search_path = ''
AS $$
BEGIN
    IF p_domain IS NULL OR pg_catalog.length(pg_catalog.btrim(p_domain)) = 0
        OR p_source_questionnaire_version IS NULL OR pg_catalog.length(pg_catalog.btrim(p_source_questionnaire_version)) = 0
        OR p_target_questionnaire_version IS NULL OR pg_catalog.length(pg_catalog.btrim(p_target_questionnaire_version)) = 0
        OR p_mapping_version IS NULL OR pg_catalog.length(pg_catalog.btrim(p_mapping_version)) = 0
    THEN
        RAISE EXCEPTION 'Domain, source/target questionnaire versions, and mapping_version are required.';
    END IF;

    IF p_domain = 'fssai'
        AND p_source_questionnaire_version = 'fssai-q-2026.1'
        AND p_target_questionnaire_version = 'fssai-q-2026.1'
        AND p_mapping_version = 'map-fssai-2026.1-to-2026.1'
    THEN
        RETURN QUERY
        SELECT v.src_id, v.tgt_id, v.compat
        FROM (VALUES
            ('business_activities', 'business_activities', 'exact_compatible'),
            ('annual_turnover_inr', 'annual_turnover_inr', 'exact_compatible'),
            ('production_capacity_per_day', 'production_capacity_per_day', 'exact_compatible'),
            ('operates_in_multiple_states', 'operates_in_multiple_states', 'exact_compatible'),
            ('import_export_operations', 'import_export_operations', 'exact_compatible'),
            ('central_govt_premises', 'central_govt_premises', 'exact_compatible'),
            ('food_product_categories', 'food_product_categories', 'exact_compatible'),
            ('premises_ownership_type', 'premises_ownership_type', 'exact_compatible')
        ) AS v(src_id, tgt_id, compat);
        RETURN;
    END IF;

    RAISE EXCEPTION 'Unregistered questionnaire compatibility mapping: domain=%, source=%, target=%, mapping=%.',
        p_domain, p_source_questionnaire_version, p_target_questionnaire_version, p_mapping_version;
END;
$$;

REVOKE ALL ON FUNCTION public.get_approved_questionnaire_mapping(text, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.get_approved_questionnaire_mapping(text, text, text, text) TO service_role;


CREATE OR REPLACE FUNCTION public.upgrade_in_progress_assessment(
    p_actor_user_id uuid,
    p_old_assessment_id uuid,
    p_new_engine_version text,
    p_new_questionnaire_version text,
    p_mapping_version text
)
RETURNS public.licensing_assessments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_business_id uuid;
    v_domain text;
    v_old_release text;
    v_old_q_version text;
    v_new_release text;
    v_business_owner_id uuid;
    v_business_status text;
    v_old_status text;
    v_new_assessment public.licensing_assessments;
    v_map_total integer;
    v_distinct_src integer;
    v_distinct_tgt integer;
    v_invalid_compat integer;
    v_carried_questions jsonb;
    v_unmapped_questions jsonb;
    v_upgrade_trace jsonb;
    v_now timestamptz := pg_catalog.now();
BEGIN
    IF p_actor_user_id IS NULL THEN
        RAISE EXCEPTION 'p_actor_user_id is required.';
    END IF;

    SELECT a.business_id, a.regulatory_domain, a.rule_set_version, a.questionnaire_version
    INTO v_business_id, v_domain, v_old_release, v_old_q_version
    FROM public.licensing_assessments a
    WHERE a.id = p_old_assessment_id;

    IF v_business_id IS NULL THEN
        RAISE EXCEPTION 'Source assessment % not found.', p_old_assessment_id;
    END IF;

    -- Validate version-controlled questionnaire compatibility mapping and reject duplicates/invalid modes
    SELECT
        pg_catalog.count(*)::integer,
        pg_catalog.count(DISTINCT m.source_question_id)::integer,
        pg_catalog.count(DISTINCT m.target_question_id)::integer,
        pg_catalog.count(*) FILTER (
            WHERE m.source_question_id IS NULL OR pg_catalog.length(pg_catalog.btrim(m.source_question_id)) = 0
               OR m.target_question_id IS NULL OR pg_catalog.length(pg_catalog.btrim(m.target_question_id)) = 0
               OR m.compatibility_status IS DISTINCT FROM 'exact_compatible'
        )::integer
    INTO v_map_total, v_distinct_src, v_distinct_tgt, v_invalid_compat
    FROM public.get_approved_questionnaire_mapping(
        v_domain,
        v_old_q_version,
        p_new_questionnaire_version,
        p_mapping_version
    ) m;

    IF v_map_total = 0 THEN
        RAISE EXCEPTION 'Questionnaire compatibility mapping % returned no approved entries.', p_mapping_version;
    END IF;

    IF v_invalid_compat > 0 THEN
        RAISE EXCEPTION 'Questionnaire compatibility mapping % contains invalid question IDs or unsupported modes.', p_mapping_version;
    END IF;

    IF v_distinct_src <> v_map_total OR v_distinct_tgt <> v_map_total THEN
        RAISE EXCEPTION 'Questionnaire compatibility mapping % contains duplicate source or target question IDs.', p_mapping_version;
    END IF;

    -- 1. Lock relevant rule-set releases in deterministic order FOR SHARE
    PERFORM rs.rule_set_version
    FROM public.regulatory_rule_sets rs
    WHERE rs.regulatory_domain = v_domain
      AND (rs.rule_set_version = v_old_release OR rs.status = 'active')
    ORDER BY rs.rule_set_version ASC
    FOR SHARE;

    SELECT rs.rule_set_version INTO v_new_release
    FROM public.regulatory_rule_sets rs
    WHERE rs.regulatory_domain = v_domain
      AND rs.status = 'active';

    IF v_new_release IS NULL THEN
        RAISE EXCEPTION 'No active regulatory rule-set release available for domain %.', v_domain;
    END IF;

    IF v_new_release = v_old_release THEN
        RAISE EXCEPTION 'Source assessment is already pinned to the active rule-set release %.', v_new_release;
    END IF;

    -- 4. Lock business FOR SHARE
    SELECT b.owner_id, b.status INTO v_business_owner_id, v_business_status
    FROM public.businesses b
    WHERE b.id = v_business_id
    FOR SHARE;

    IF v_business_owner_id IS DISTINCT FROM p_actor_user_id THEN
        RAISE EXCEPTION 'Access denied: user does not own business %.', v_business_id;
    END IF;

    IF v_business_status = 'archived' THEN
        RAISE EXCEPTION 'Cannot upgrade assessment for an archived business.';
    END IF;

    -- 5. Lock actor profile FOR SHARE
    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = p_actor_user_id
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Account is not active.';
    END IF;

    -- 6. Lock source assessment FOR UPDATE
    SELECT a.status INTO v_old_status
    FROM public.licensing_assessments a
    WHERE a.id = p_old_assessment_id
    FOR UPDATE;

    IF v_old_status IS DISTINCT FROM 'in_progress' THEN
        RAISE EXCEPTION 'Only in_progress assessments can be upgraded (current: %).', v_old_status;
    END IF;

    -- 7. Lock current answers of source assessment in ascending id order FOR SHARE
    PERFORM aa.id
    FROM public.assessment_answers aa
    WHERE aa.assessment_id = p_old_assessment_id
      AND aa.is_current = true
    ORDER BY aa.id ASC
    FOR SHARE;

    SELECT COALESCE(
        pg_catalog.jsonb_agg(
            pg_catalog.jsonb_build_object(
                'source_question_id', src.question_id,
                'target_question_id', m.target_question_id,
                'decision', m.compatibility_status
            )
            ORDER BY src.question_id
        ),
        '[]'::jsonb
    )
    INTO v_carried_questions
    FROM public.assessment_answers src
    JOIN public.get_approved_questionnaire_mapping(
        v_domain,
        v_old_q_version,
        p_new_questionnaire_version,
        p_mapping_version
    ) m
      ON m.source_question_id = src.question_id
    WHERE src.assessment_id = p_old_assessment_id
      AND src.is_current = true;

    SELECT COALESCE(
        pg_catalog.jsonb_agg(src.question_id ORDER BY src.question_id),
        '[]'::jsonb
    )
    INTO v_unmapped_questions
    FROM public.assessment_answers src
    WHERE src.assessment_id = p_old_assessment_id
      AND src.is_current = true
      AND NOT EXISTS (
          SELECT 1
          FROM public.get_approved_questionnaire_mapping(
              v_domain,
              v_old_q_version,
              p_new_questionnaire_version,
              p_mapping_version
          ) m
          WHERE m.source_question_id = src.question_id
      );

    v_upgrade_trace := pg_catalog.jsonb_build_object(
        'source_assessment_id', p_old_assessment_id,
        'source_rule_set_version', v_old_release,
        'target_rule_set_version', v_new_release,
        'source_questionnaire_version', v_old_q_version,
        'target_questionnaire_version', p_new_questionnaire_version,
        'mapping_version', p_mapping_version,
        'carried_questions', v_carried_questions,
        'preserved_unmapped_questions', v_unmapped_questions,
        'upgraded_at', v_now
    );

    PERFORM pg_catalog.set_config('licentra.allow_assessment_upgrade', 'on', true);

    INSERT INTO public.licensing_assessments (
        business_id,
        regulatory_domain,
        status,
        engine_version,
        questionnaire_version,
        rule_set_version,
        upgraded_from_assessment_id,
        upgraded_from_rule_set_version,
        deterministic_trace
    )
    VALUES (
        v_business_id,
        v_domain,
        'in_progress',
        p_new_engine_version,
        p_new_questionnaire_version,
        v_new_release,
        p_old_assessment_id,
        v_old_release,
        pg_catalog.jsonb_build_object('upgrade', v_upgrade_trace)
    )
    RETURNING * INTO v_new_assessment;

    -- Copy only approved exact-compatible answers from the source assessment, preserving answered_by
    INSERT INTO public.assessment_answers (
        assessment_id,
        question_id,
        answer_version,
        is_current,
        answer_value,
        answered_by
    )
    SELECT
        v_new_assessment.id,
        m.target_question_id,
        1,
        true,
        src.answer_value,
        src.answered_by
    FROM public.assessment_answers src
    JOIN public.get_approved_questionnaire_mapping(
        v_domain,
        v_old_q_version,
        p_new_questionnaire_version,
        p_mapping_version
    ) m
      ON m.source_question_id = src.question_id
    WHERE src.assessment_id = p_old_assessment_id
      AND src.is_current = true
      AND m.compatibility_status = 'exact_compatible';

    -- Freeze source assessment as upgraded (preserving unmapped answers untouched)
    UPDATE public.licensing_assessments
    SET status = 'upgraded'
    WHERE id = p_old_assessment_id;

    RETURN v_new_assessment;
END;
$$;

REVOKE ALL ON FUNCTION public.upgrade_in_progress_assessment(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.upgrade_in_progress_assessment(uuid, uuid, text, text, text) TO service_role;


CREATE OR REPLACE FUNCTION public.update_assessment_ai_explanation(
    p_actor_user_id uuid,
    p_assessment_id uuid,
    p_ai_explanation text,
    p_ai_model text,
    p_ai_explanation_version text
)
RETURNS public.licensing_assessments
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_business_id uuid;
    v_business_owner_id uuid;
    v_assessment_status text;
    v_updated public.licensing_assessments;
BEGIN
    IF p_actor_user_id IS NULL THEN
        RAISE EXCEPTION 'p_actor_user_id is required.';
    END IF;

    SELECT a.business_id INTO v_business_id
    FROM public.licensing_assessments a
    WHERE a.id = p_assessment_id;

    IF v_business_id IS NULL THEN
        RAISE EXCEPTION 'Assessment % not found.', p_assessment_id;
    END IF;

    -- 4. Lock business FOR SHARE
    SELECT b.owner_id INTO v_business_owner_id
    FROM public.businesses b
    WHERE b.id = v_business_id
    FOR SHARE;

    IF v_business_owner_id IS DISTINCT FROM p_actor_user_id THEN
        RAISE EXCEPTION 'Access denied: user does not own business %.', v_business_id;
    END IF;

    -- 5. Lock actor profile FOR SHARE
    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = p_actor_user_id
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Account is not active.';
    END IF;

    -- 6. Lock assessment FOR UPDATE
    SELECT a.status INTO v_assessment_status
    FROM public.licensing_assessments a
    WHERE a.id = p_assessment_id
    FOR UPDATE;

    IF v_assessment_status IS DISTINCT FROM 'completed' THEN
        RAISE EXCEPTION 'AI explanations can only be updated on completed assessments (current: %).', v_assessment_status;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_assessment_ai_update', 'on', true);

    UPDATE public.licensing_assessments
    SET
        ai_explanation = p_ai_explanation,
        ai_model = p_ai_model,
        ai_explanation_version = p_ai_explanation_version,
        ai_generated_at = pg_catalog.now()
    WHERE id = p_assessment_id
    RETURNING * INTO v_updated;

    RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.update_assessment_ai_explanation(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.update_assessment_ai_explanation(uuid, uuid, text, text, text) TO service_role;


-- ---------------------------------------------------------------------------
-- 3. Regulatory governance RPCs (service_role + governance_role required)
-- ---------------------------------------------------------------------------
-- Trusted backend boundary: FastAPI must derive p_reviewer_id, p_verifier_id, and
-- p_approved_by from a verified JWT and enforce governance authorization independently
-- of ordinary user access.
CREATE OR REPLACE FUNCTION public.review_regulatory_rule(
    p_rule_id uuid,
    p_reviewer_id uuid
)
RETURNS public.regulatory_rules
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_gov_role text;
    v_rule_status text;
    v_verified_by uuid;
    v_now timestamptz := pg_catalog.now();
    v_reviewed public.regulatory_rules;
BEGIN
    IF p_reviewer_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: reviewer identity is required.';
    END IF;

    -- 2. Lock target rule FOR UPDATE
    SELECT r.review_status, r.verified_by
    INTO v_rule_status, v_verified_by
    FROM public.regulatory_rules r
    WHERE r.id = p_rule_id
    FOR UPDATE;

    IF v_rule_status IS NULL THEN
        RAISE EXCEPTION 'Regulatory rule % not found.', p_rule_id;
    END IF;

    IF v_rule_status IS DISTINCT FROM 'draft' THEN
        RAISE EXCEPTION 'Only draft rules can be reviewed (current: %).', v_rule_status;
    END IF;

    IF v_verified_by IS NOT NULL AND v_verified_by = p_reviewer_id THEN
        RAISE EXCEPTION 'Independent review required: reviewer must be different from verifier.';
    END IF;

    -- 5. Lock reviewer profile FOR SHARE
    SELECT p.account_status, p.governance_role
    INTO v_account_status, v_gov_role
    FROM public.profiles p
    WHERE p.id = p_reviewer_id
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active'
        OR v_gov_role IS NULL
        OR v_gov_role NOT IN ('regulatory_reviewer', 'regulatory_admin')
    THEN
        RAISE EXCEPTION 'Unauthorized: active regulatory_reviewer or regulatory_admin profile required.';
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_rule_review', 'on', true);

    UPDATE public.regulatory_rules
    SET
        review_status = 'reviewed',
        reviewed_by = p_reviewer_id,
        reviewed_at = v_now
    WHERE id = p_rule_id
    RETURNING * INTO v_reviewed;

    RETURN v_reviewed;
END;
$$;

REVOKE ALL ON FUNCTION public.review_regulatory_rule(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.review_regulatory_rule(uuid, uuid) TO service_role;


CREATE OR REPLACE FUNCTION public.verify_regulatory_rule(
    p_rule_id uuid,
    p_verifier_id uuid
)
RETURNS public.regulatory_rules
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_gov_role text;
    v_rule_status text;
    v_reviewed_by uuid;
    v_source_url text;
    v_clause_reference text;
    v_now timestamptz := pg_catalog.now();
    v_verified public.regulatory_rules;
BEGIN
    IF p_verifier_id IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: verifier identity is required.';
    END IF;

    -- 2. Lock target rule FOR UPDATE
    SELECT r.review_status, r.reviewed_by, r.source_url, r.clause_reference
    INTO v_rule_status, v_reviewed_by, v_source_url, v_clause_reference
    FROM public.regulatory_rules r
    WHERE r.id = p_rule_id
    FOR UPDATE;

    IF v_rule_status IS NULL THEN
        RAISE EXCEPTION 'Regulatory rule % not found.', p_rule_id;
    END IF;

    IF v_rule_status NOT IN ('draft', 'reviewed', 'active') THEN
        RAISE EXCEPTION 'Deprecated regulatory rules cannot be re-verified (current: %).', v_rule_status;
    END IF;

    IF v_reviewed_by IS NOT NULL AND v_reviewed_by = p_verifier_id THEN
        RAISE EXCEPTION 'Independent verification required: verifier must be different from reviewer.';
    END IF;

    IF v_source_url IS NULL
        OR v_source_url !~ '^https?://'
        OR v_clause_reference IS NULL
        OR pg_catalog.length(pg_catalog.btrim(v_clause_reference)) = 0
    THEN
        RAISE EXCEPTION 'Regulatory rule % must have a valid source_url and clause_reference before verification.', p_rule_id;
    END IF;

    -- 5. Lock verifier profile FOR SHARE
    SELECT p.account_status, p.governance_role
    INTO v_account_status, v_gov_role
    FROM public.profiles p
    WHERE p.id = p_verifier_id
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active'
        OR v_gov_role IS NULL
        OR v_gov_role NOT IN ('regulatory_reviewer', 'regulatory_admin')
    THEN
        RAISE EXCEPTION 'Unauthorized: active regulatory_reviewer or regulatory_admin profile required.';
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_rule_verification', 'on', true);

    UPDATE public.regulatory_rules
    SET
        last_verified_at = v_now,
        verified_by = p_verifier_id
    WHERE id = p_rule_id
    RETURNING * INTO v_verified;

    RETURN v_verified;
END;
$$;

REVOKE ALL ON FUNCTION public.verify_regulatory_rule(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.verify_regulatory_rule(uuid, uuid) TO service_role;


CREATE OR REPLACE FUNCTION public.activate_rule_set_release(
    p_domain text,
    p_rule_set_version text,
    p_approved_by uuid
)
RETURNS public.regulatory_rule_sets
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_gov_role text;
    v_target_status text;
    v_total_rules integer;
    v_unreviewed_rules integer;
    v_now timestamptz := pg_catalog.now();
    v_activated public.regulatory_rule_sets;
BEGIN
    IF p_approved_by IS NULL THEN
        RAISE EXCEPTION 'Unauthorized: approving regulatory_admin identity is required.';
    END IF;

    -- 1. Lock all releases for this domain in deterministic order FOR UPDATE
    PERFORM rs.rule_set_version
    FROM public.regulatory_rule_sets rs
    WHERE rs.regulatory_domain = p_domain
    ORDER BY rs.rule_set_version ASC
    FOR UPDATE;

    SELECT rs.status INTO v_target_status
    FROM public.regulatory_rule_sets rs
    WHERE rs.regulatory_domain = p_domain
      AND rs.rule_set_version = p_rule_set_version;

    IF v_target_status IS NULL THEN
        RAISE EXCEPTION 'Rule-set release % for domain % not found.', p_rule_set_version, p_domain;
    END IF;

    IF v_target_status IS DISTINCT FROM 'draft' THEN
        RAISE EXCEPTION 'Only draft rule-set releases can be activated (current: %).', v_target_status;
    END IF;

    -- 2. Lock all rules for this domain (active prior + target release) in ascending id order FOR UPDATE
    PERFORM r.id
    FROM public.regulatory_rules r
    WHERE r.regulatory_domain = p_domain
      AND (r.rule_set_version = p_rule_set_version OR r.review_status = 'active')
    ORDER BY r.id ASC
    FOR UPDATE;

    -- 5. Lock approving administrator profile FOR SHARE
    SELECT p.account_status, p.governance_role
    INTO v_account_status, v_gov_role
    FROM public.profiles p
    WHERE p.id = p_approved_by
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active' OR v_gov_role IS DISTINCT FROM 'regulatory_admin' THEN
        RAISE EXCEPTION 'Unauthorized: active regulatory_admin profile required to activate a rule-set release.';
    END IF;

    SELECT
        pg_catalog.count(*)::integer,
        pg_catalog.count(*) FILTER (
            WHERE r.review_status <> 'reviewed'
               OR r.rule_content IS NULL OR pg_catalog.length(pg_catalog.btrim(r.rule_content)) = 0
               OR r.conditions IS NULL
               OR r.source_url IS NULL OR r.source_url !~ '^https?://'
               OR r.clause_reference IS NULL OR pg_catalog.length(pg_catalog.btrim(r.clause_reference)) = 0
               OR r.effective_date IS NULL
               OR r.last_verified_at IS NULL
               OR r.verified_by IS NULL
               OR r.reviewed_by IS NULL
               OR r.reviewed_at IS NULL
               OR r.verified_by = r.reviewed_by
        )::integer
    INTO v_total_rules, v_unreviewed_rules
    FROM public.regulatory_rules r
    WHERE r.regulatory_domain = p_domain
      AND r.rule_set_version = p_rule_set_version;

    IF v_total_rules = 0 THEN
        RAISE EXCEPTION 'Cannot activate empty rule-set release %.', p_rule_set_version;
    END IF;

    IF v_unreviewed_rules > 0 THEN
        RAISE EXCEPTION 'Cannot activate rule-set release %: % rule(s) are not reviewed and complete.', p_rule_set_version, v_unreviewed_rules;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_rule_activation', 'on', true);

    -- Deprecate prior active rules first, then supersede prior active release
    UPDATE public.regulatory_rules
    SET
        review_status = 'deprecated',
        is_current = false,
        superseded_date = CURRENT_DATE
    WHERE regulatory_domain = p_domain
      AND review_status = 'active';

    UPDATE public.regulatory_rule_sets
    SET
        status = 'superseded',
        superseded_at = v_now
    WHERE regulatory_domain = p_domain
      AND status = 'active';

    -- Activate target release first, then promote its reviewed rules
    UPDATE public.regulatory_rule_sets
    SET
        status = 'active',
        activated_by = p_approved_by,
        activated_at = v_now
    WHERE regulatory_domain = p_domain
      AND rule_set_version = p_rule_set_version
    RETURNING * INTO v_activated;

    UPDATE public.regulatory_rules
    SET
        review_status = 'active',
        is_current = true,
        approved_by = p_approved_by,
        activated_at = v_now
    WHERE regulatory_domain = p_domain
      AND rule_set_version = p_rule_set_version;

    RETURN v_activated;
END;
$$;

REVOKE ALL ON FUNCTION public.activate_rule_set_release(text, text, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.activate_rule_set_release(text, text, uuid) TO service_role;


-- ---------------------------------------------------------------------------
-- 4. Compliance report allocation & finalization (service_role only)
-- ---------------------------------------------------------------------------
-- Trusted backend boundary: FastAPI must verify the JWT-derived p_actor_user_id and
-- before calling finalize_compliance_report() must: (1) generate PDF, (2) upload to
-- private compliance-reports bucket, (3) read back uploaded bytes, (4) compute SHA-256
-- from the actual uploaded bytes, and (5) pass the verified digest.
CREATE OR REPLACE FUNCTION public.create_compliance_report(
    p_actor_user_id uuid,
    p_assessment_id uuid
)
RETURNS public.compliance_reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_business_id uuid;
    v_domain text;
    v_business_owner_id uuid;
    v_assessment_status text;
    v_inflight_exists boolean;
    v_next_version integer;
    v_created public.compliance_reports;
BEGIN
    IF p_actor_user_id IS NULL THEN
        RAISE EXCEPTION 'p_actor_user_id is required.';
    END IF;

    SELECT a.business_id, a.regulatory_domain
    INTO v_business_id, v_domain
    FROM public.licensing_assessments a
    WHERE a.id = p_assessment_id;

    IF v_business_id IS NULL THEN
        RAISE EXCEPTION 'Assessment % not found.', p_assessment_id;
    END IF;

    -- 4. Lock business FOR SHARE
    SELECT b.owner_id INTO v_business_owner_id
    FROM public.businesses b
    WHERE b.id = v_business_id
    FOR SHARE;

    IF v_business_owner_id IS DISTINCT FROM p_actor_user_id THEN
        RAISE EXCEPTION 'Access denied: user does not own business %.', v_business_id;
    END IF;

    -- 5. Lock actor profile FOR SHARE
    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = p_actor_user_id
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Account is not active.';
    END IF;

    -- 6. Lock assessment FOR UPDATE as version-allocation serialization point
    SELECT a.status INTO v_assessment_status
    FROM public.licensing_assessments a
    WHERE a.id = p_assessment_id
    FOR UPDATE;

    IF v_assessment_status IS DISTINCT FROM 'completed' THEN
        RAISE EXCEPTION 'Compliance reports require a completed assessment (current: %).', v_assessment_status;
    END IF;

    -- 9. Lock existing reports for this assessment in ascending id order FOR UPDATE
    PERFORM r.id
    FROM public.compliance_reports r
    WHERE r.assessment_id = p_assessment_id
    ORDER BY r.id ASC
    FOR UPDATE;

    SELECT EXISTS (
        SELECT 1
        FROM public.compliance_reports r
        WHERE r.assessment_id = p_assessment_id
          AND r.generation_status IN ('pending', 'generating')
    ) INTO v_inflight_exists;

    IF v_inflight_exists THEN
        RAISE EXCEPTION 'A compliance report generation is already in progress for assessment %.', p_assessment_id;
    END IF;

    SELECT COALESCE(pg_catalog.max(r.report_version), 0) + 1
    INTO v_next_version
    FROM public.compliance_reports r
    WHERE r.assessment_id = p_assessment_id;

    PERFORM pg_catalog.set_config('licentra.allow_report_lifecycle', 'on', true);

    INSERT INTO public.compliance_reports (
        assessment_id,
        regulatory_domain,
        report_version,
        generation_status
    )
    VALUES (
        p_assessment_id,
        v_domain,
        v_next_version,
        'pending'
    )
    RETURNING * INTO v_created;

    RETURN v_created;
END;
$$;

REVOKE ALL ON FUNCTION public.create_compliance_report(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.create_compliance_report(uuid, uuid) TO service_role;


CREATE OR REPLACE FUNCTION public.mark_compliance_report_generating(
    p_actor_user_id uuid,
    p_report_id uuid
)
RETURNS public.compliance_reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_assessment_id uuid;
    v_business_id uuid;
    v_business_owner_id uuid;
    v_status text;
    v_updated public.compliance_reports;
BEGIN
    IF p_actor_user_id IS NULL THEN
        RAISE EXCEPTION 'p_actor_user_id is required.';
    END IF;

    SELECT r.assessment_id, a.business_id
    INTO v_assessment_id, v_business_id
    FROM public.compliance_reports r
    JOIN public.licensing_assessments a ON a.id = r.assessment_id
    WHERE r.id = p_report_id;

    IF v_assessment_id IS NULL THEN
        RAISE EXCEPTION 'Compliance report % not found.', p_report_id;
    END IF;

    -- 4. Lock business FOR SHARE
    SELECT b.owner_id INTO v_business_owner_id
    FROM public.businesses b
    WHERE b.id = v_business_id
    FOR SHARE;

    IF v_business_owner_id IS DISTINCT FROM p_actor_user_id THEN
        RAISE EXCEPTION 'Access denied.';
    END IF;

    -- 5. Lock actor profile FOR SHARE
    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = p_actor_user_id
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Account is not active.';
    END IF;

    PERFORM a.id FROM public.licensing_assessments a WHERE a.id = v_assessment_id FOR SHARE;

    SELECT r.generation_status INTO v_status
    FROM public.compliance_reports r
    WHERE r.id = p_report_id
    FOR UPDATE;

    IF v_status IS DISTINCT FROM 'pending' THEN
        RAISE EXCEPTION 'Report % must be pending to begin generating (current: %).', p_report_id, v_status;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_report_lifecycle', 'on', true);

    UPDATE public.compliance_reports
    SET generation_status = 'generating'
    WHERE id = p_report_id
    RETURNING * INTO v_updated;

    RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.mark_compliance_report_generating(uuid, uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.mark_compliance_report_generating(uuid, uuid) TO service_role;


CREATE OR REPLACE FUNCTION public.fail_compliance_report(
    p_actor_user_id uuid,
    p_report_id uuid,
    p_error_message text
)
RETURNS public.compliance_reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_assessment_id uuid;
    v_business_id uuid;
    v_business_owner_id uuid;
    v_status text;
    v_updated public.compliance_reports;
BEGIN
    IF p_actor_user_id IS NULL THEN
        RAISE EXCEPTION 'p_actor_user_id is required.';
    END IF;

    SELECT r.assessment_id, a.business_id
    INTO v_assessment_id, v_business_id
    FROM public.compliance_reports r
    JOIN public.licensing_assessments a ON a.id = r.assessment_id
    WHERE r.id = p_report_id;

    IF v_assessment_id IS NULL THEN
        RAISE EXCEPTION 'Compliance report % not found.', p_report_id;
    END IF;

    -- 4. Lock business FOR SHARE
    SELECT b.owner_id INTO v_business_owner_id
    FROM public.businesses b
    WHERE b.id = v_business_id
    FOR SHARE;

    IF v_business_owner_id IS DISTINCT FROM p_actor_user_id THEN
        RAISE EXCEPTION 'Access denied.';
    END IF;

    -- 5. Lock actor profile FOR SHARE
    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = p_actor_user_id
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Account is not active.';
    END IF;

    PERFORM a.id FROM public.licensing_assessments a WHERE a.id = v_assessment_id FOR SHARE;

    SELECT r.generation_status INTO v_status
    FROM public.compliance_reports r
    WHERE r.id = p_report_id
    FOR UPDATE;

    IF v_status NOT IN ('pending', 'generating') THEN
        RAISE EXCEPTION 'Cannot fail report % from status %.', p_report_id, v_status;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_report_lifecycle', 'on', true);

    UPDATE public.compliance_reports
    SET
        generation_status = 'failed',
        error_message = COALESCE(NULLIF(pg_catalog.btrim(p_error_message), ''), 'Report generation failed.')
    WHERE id = p_report_id
    RETURNING * INTO v_updated;

    RETURN v_updated;
END;
$$;

REVOKE ALL ON FUNCTION public.fail_compliance_report(uuid, uuid, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.fail_compliance_report(uuid, uuid, text) TO service_role;


CREATE OR REPLACE FUNCTION public.finalize_compliance_report(
    p_actor_user_id uuid,
    p_report_id uuid,
    p_storage_bucket text,
    p_storage_path text,
    p_content_sha256 text
)
RETURNS public.compliance_reports
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_assessment_id uuid;
    v_business_id uuid;
    v_business_owner_id uuid;
    v_assessment_status text;
    v_report public.compliance_reports;
    v_expected_path text;
    v_finalized public.compliance_reports;
BEGIN
    IF p_actor_user_id IS NULL THEN
        RAISE EXCEPTION 'p_actor_user_id is required.';
    END IF;

    SELECT r.assessment_id, a.business_id
    INTO v_assessment_id, v_business_id
    FROM public.compliance_reports r
    JOIN public.licensing_assessments a ON a.id = r.assessment_id
    WHERE r.id = p_report_id;

    IF v_assessment_id IS NULL THEN
        RAISE EXCEPTION 'Compliance report % not found.', p_report_id;
    END IF;

    -- 4. Lock business FOR SHARE
    SELECT b.owner_id INTO v_business_owner_id
    FROM public.businesses b
    WHERE b.id = v_business_id
    FOR SHARE;

    IF v_business_owner_id IS DISTINCT FROM p_actor_user_id THEN
        RAISE EXCEPTION 'Access denied.';
    END IF;

    -- 5. Lock actor profile FOR SHARE
    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = p_actor_user_id
    FOR SHARE;

    IF v_account_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Account is not active.';
    END IF;

    SELECT a.status INTO v_assessment_status
    FROM public.licensing_assessments a
    WHERE a.id = v_assessment_id
    FOR SHARE;

    IF v_assessment_status NOT IN ('completed', 'superseded') THEN
        RAISE EXCEPTION 'Cannot finalize report for assessment in status %.', COALESCE(v_assessment_status, 'missing');
    END IF;

    SELECT * INTO v_report
    FROM public.compliance_reports r
    WHERE r.id = p_report_id
    FOR UPDATE;

    IF v_report.generation_status IS DISTINCT FROM 'generating' THEN
        RAISE EXCEPTION 'Report % must be in generating status to finalize (current: %).', p_report_id, v_report.generation_status;
    END IF;

    IF p_storage_bucket IS DISTINCT FROM 'compliance-reports' THEN
        RAISE EXCEPTION 'Invalid storage_bucket %. Expected compliance-reports.', p_storage_bucket;
    END IF;

    IF p_content_sha256 IS NULL OR p_content_sha256 !~ '^[0-9a-f]{64}$' THEN
        RAISE EXCEPTION 'content_sha256 must be a 64-character lowercase hexadecimal SHA-256 digest.';
    END IF;

    v_expected_path :=
        v_business_owner_id::text
        || '/' || v_business_id::text
        || '/' || v_assessment_id::text
        || '/v' || v_report.report_version::text
        || '-' || p_report_id::text
        || '.pdf';

    IF p_storage_path IS DISTINCT FROM v_expected_path THEN
        RAISE EXCEPTION 'storage_path mismatch. Expected %, got %.', v_expected_path, p_storage_path;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_report_lifecycle', 'on', true);

    UPDATE public.compliance_reports
    SET
        storage_bucket = p_storage_bucket,
        storage_path = p_storage_path,
        content_sha256 = p_content_sha256,
        generation_status = 'completed',
        error_message = NULL,
        generated_at = pg_catalog.now()
    WHERE id = p_report_id
    RETURNING * INTO v_finalized;

    RETURN v_finalized;
END;
$$;

REVOKE ALL ON FUNCTION public.finalize_compliance_report(uuid, uuid, text, text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.finalize_compliance_report(uuid, uuid, text, text, text) TO service_role;


-- ---------------------------------------------------------------------------
-- 5. Idempotent Account Lifecycle & Business Archival RPCs (service_role only)
-- ---------------------------------------------------------------------------
-- Profile state transitions and business archival/restoration are separated into
-- distinct transactions so profile lifecycle RPCs lock ONLY public.profiles while
-- business archival/restoration RPCs obey the canonical businesses -> profiles order.
-- External Auth Admin calls and Storage cleanup execute in FastAPI; confirmation
-- booleans passed to completion RPCs are trusted backend assertions.
CREATE OR REPLACE FUNCTION public.begin_account_deactivation(
    p_user_id uuid
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_profile public.profiles;
    v_now timestamptz := pg_catalog.now();
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'p_user_id is required.';
    END IF;

    -- 5. Lock profile FOR UPDATE (never touches businesses in same transaction)
    SELECT * INTO v_profile
    FROM public.profiles p
    WHERE p.id = p_user_id
    FOR UPDATE;

    IF v_profile.id IS NULL THEN
        RAISE EXCEPTION 'Profile % not found.', p_user_id;
    END IF;

    IF v_profile.account_status NOT IN ('active', 'deactivation_requested') THEN
        RAISE EXCEPTION 'Cannot begin deactivation from status %.', v_profile.account_status;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_profile_lifecycle', 'on', true);

    IF v_profile.account_status = 'active' THEN
        UPDATE public.profiles
        SET
            account_status = 'deactivation_requested',
            deactivation_requested_at = v_now
        WHERE id = p_user_id
        RETURNING * INTO v_profile;
    END IF;

    RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.begin_account_deactivation(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_account_deactivation(uuid) TO service_role;


-- Must ONLY be called after Supabase Auth Admin ban and session revocation succeed.
-- Timestamp auth_revoked_at is generated internally upon backend confirmation.
CREATE OR REPLACE FUNCTION public.complete_account_deactivation(
    p_user_id uuid,
    p_auth_revoked_verified boolean DEFAULT false
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_profile public.profiles;
    v_now timestamptz := pg_catalog.now();
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'p_user_id is required.';
    END IF;

    IF p_auth_revoked_verified IS NOT TRUE THEN
        RAISE EXCEPTION 'Backend must confirm Auth ban and session revocation before calling complete_account_deactivation().';
    END IF;

    SELECT * INTO v_profile
    FROM public.profiles p
    WHERE p.id = p_user_id
    FOR UPDATE;

    IF v_profile.id IS NULL THEN
        RAISE EXCEPTION 'Profile % not found.', p_user_id;
    END IF;

    IF v_profile.account_status = 'deactivated' THEN
        RETURN v_profile;
    END IF;

    IF v_profile.account_status IS DISTINCT FROM 'deactivation_requested' THEN
        RAISE EXCEPTION 'Cannot complete deactivation from status %.', v_profile.account_status;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_profile_lifecycle', 'on', true);

    UPDATE public.profiles
    SET
        account_status = 'deactivated',
        deactivated_at = v_now,
        auth_revoked_at = COALESCE(auth_revoked_at, v_now)
    WHERE id = p_user_id
    RETURNING * INTO v_profile;

    RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_account_deactivation(uuid, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_account_deactivation(uuid, boolean) TO service_role;


CREATE OR REPLACE FUNCTION public.begin_account_anonymization(
    p_user_id uuid
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_profile public.profiles;
    v_now timestamptz := pg_catalog.now();
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'p_user_id is required.';
    END IF;

    SELECT * INTO v_profile
    FROM public.profiles p
    WHERE p.id = p_user_id
    FOR UPDATE;

    IF v_profile.id IS NULL THEN
        RAISE EXCEPTION 'Profile % not found.', p_user_id;
    END IF;

    IF v_profile.account_status = 'anonymized' THEN
        RAISE EXCEPTION 'Account % is already anonymized.', p_user_id;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_profile_lifecycle', 'on', true);

    IF v_profile.account_status IS DISTINCT FROM 'anonymization_requested' THEN
        UPDATE public.profiles
        SET
            account_status = 'anonymization_requested',
            anonymization_requested_at = COALESCE(anonymization_requested_at, v_now)
        WHERE id = p_user_id
        RETURNING * INTO v_profile;
    END IF;

    RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.begin_account_anonymization(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.begin_account_anonymization(uuid) TO service_role;


-- Trusted-backend boundary: p_auth_scrub_verified and p_storage_cleanup_verified are
-- assertions supplied by the privileged service_role backend after executing external
-- Supabase Auth Admin and Storage API cleanup; SQL cannot independently verify external
-- Auth/Storage side effects.
CREATE OR REPLACE FUNCTION public.complete_account_anonymization(
    p_user_id uuid,
    p_auth_scrub_verified boolean DEFAULT false,
    p_storage_cleanup_verified boolean DEFAULT false
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_profile public.profiles;
    v_now timestamptz := pg_catalog.now();
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'p_user_id is required.';
    END IF;

    IF p_auth_scrub_verified IS NOT TRUE OR p_storage_cleanup_verified IS NOT TRUE THEN
        RAISE EXCEPTION 'Backend must assert Auth scrub and storage cleanup completion before calling complete_account_anonymization().';
    END IF;

    SELECT * INTO v_profile
    FROM public.profiles p
    WHERE p.id = p_user_id
    FOR UPDATE;

    IF v_profile.id IS NULL THEN
        RAISE EXCEPTION 'Profile % not found.', p_user_id;
    END IF;

    IF v_profile.account_status = 'anonymized' THEN
        RETURN v_profile;
    END IF;

    IF v_profile.account_status IS DISTINCT FROM 'anonymization_requested' THEN
        RAISE EXCEPTION 'Cannot complete anonymization from status %.', v_profile.account_status;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_profile_lifecycle', 'on', true);

    UPDATE public.profiles
    SET
        full_name = NULL,
        email = NULL,
        phone = NULL,
        governance_role = 'user',
        account_status = 'anonymized',
        anonymized_at = v_now,
        auth_revoked_at = COALESCE(auth_revoked_at, v_now)
    WHERE id = p_user_id
    RETURNING * INTO v_profile;

    RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_account_anonymization(uuid, boolean, boolean) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_account_anonymization(uuid, boolean, boolean) TO service_role;


-- Must ONLY be called after Supabase Auth Admin unban has succeeded and been verified.
CREATE OR REPLACE FUNCTION public.complete_account_reactivation(
    p_user_id uuid
)
RETURNS public.profiles
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_profile public.profiles;
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'p_user_id is required.';
    END IF;

    -- 5. Lock profile FOR UPDATE (never touches businesses in same transaction)
    SELECT * INTO v_profile
    FROM public.profiles p
    WHERE p.id = p_user_id
    FOR UPDATE;

    IF v_profile.id IS NULL THEN
        RAISE EXCEPTION 'Profile % not found.', p_user_id;
    END IF;

    IF v_profile.account_status = 'anonymized' THEN
        RAISE EXCEPTION 'Anonymized accounts are terminal and cannot be reactivated.';
    END IF;

    IF v_profile.account_status = 'active' THEN
        RETURN v_profile;
    END IF;

    IF v_profile.account_status IS DISTINCT FROM 'deactivated' THEN
        RAISE EXCEPTION 'Only deactivated accounts can be reactivated (current: %).', v_profile.account_status;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_profile_lifecycle', 'on', true);

    UPDATE public.profiles
    SET
        account_status = 'active',
        deactivation_requested_at = NULL,
        deactivated_at = NULL,
        auth_revoked_at = NULL
    WHERE id = p_user_id
    RETURNING * INTO v_profile;

    RETURN v_profile;
END;
$$;

REVOKE ALL ON FUNCTION public.complete_account_reactivation(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.complete_account_reactivation(uuid) TO service_role;


-- Separate transaction to archive user businesses after account leaves active status.
-- Follows canonical lock order: 4. businesses (ORDER BY id ASC FOR UPDATE) -> 5. profiles (FOR SHARE).
CREATE OR REPLACE FUNCTION public.archive_user_businesses_on_lifecycle_change(
    p_user_id uuid
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_now timestamptz := pg_catalog.now();
    v_archived_count integer := 0;
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'p_user_id is required.';
    END IF;

    -- 4. Lock candidate businesses in ascending id order FOR UPDATE
    PERFORM b.id
    FROM public.businesses b
    WHERE b.owner_id = p_user_id
      AND b.status IN ('draft', 'active')
    ORDER BY b.id ASC
    FOR UPDATE;

    -- 5. Lock owning profile FOR SHARE
    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = p_user_id
    FOR SHARE;

    IF v_account_status IS NULL THEN
        RAISE EXCEPTION 'Profile % not found.', p_user_id;
    END IF;

    IF v_account_status NOT IN (
        'deactivation_requested',
        'deactivated',
        'anonymization_requested',
        'anonymized'
    ) THEN
        RAISE EXCEPTION 'Cannot deactivation-archive businesses while account status is %.', v_account_status;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_profile_lifecycle', 'on', true);

    WITH archived AS (
        UPDATE public.businesses
        SET
            pre_deactivation_status = status,
            archived_by_account_deactivation = true,
            status = 'archived',
            archived_at = v_now
        WHERE owner_id = p_user_id
          AND status IN ('draft', 'active')
        RETURNING id
    )
    SELECT pg_catalog.count(*)::integer INTO v_archived_count FROM archived;

    RETURN v_archived_count;
END;
$$;

REVOKE ALL ON FUNCTION public.archive_user_businesses_on_lifecycle_change(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.archive_user_businesses_on_lifecycle_change(uuid) TO service_role;


-- Separate transaction to restore ONLY previously active businesses after account reactivation.
-- Follows canonical lock order: 4. businesses (ORDER BY id ASC FOR UPDATE) -> 5. profiles (FOR SHARE).
CREATE OR REPLACE FUNCTION public.restore_reactivated_user_businesses(
    p_user_id uuid
)
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = ''
AS $$
DECLARE
    v_account_status text;
    v_restored_count integer := 0;
BEGIN
    IF p_user_id IS NULL THEN
        RAISE EXCEPTION 'p_user_id is required.';
    END IF;

    -- 4. Lock businesses archived by account deactivation in ascending id order FOR UPDATE
    PERFORM b.id
    FROM public.businesses b
    WHERE b.owner_id = p_user_id
      AND b.archived_by_account_deactivation = true
    ORDER BY b.id ASC
    FOR UPDATE;

    -- 5. Lock owning profile FOR SHARE
    SELECT p.account_status INTO v_account_status
    FROM public.profiles p
    WHERE p.id = p_user_id
    FOR SHARE;

    IF v_account_status IS NULL THEN
        RAISE EXCEPTION 'Profile % not found.', p_user_id;
    END IF;

    IF v_account_status IS DISTINCT FROM 'active' THEN
        RAISE EXCEPTION 'Cannot restore businesses while account status is %.', v_account_status;
    END IF;

    PERFORM pg_catalog.set_config('licentra.allow_profile_lifecycle', 'on', true);

    -- Restore ONLY businesses that were active prior to deactivation
    WITH restored AS (
        UPDATE public.businesses
        SET
            status = 'active',
            archived_at = NULL,
            archived_by_account_deactivation = false,
            pre_deactivation_status = NULL
        WHERE owner_id = p_user_id
          AND archived_by_account_deactivation = true
          AND pre_deactivation_status = 'active'
        RETURNING id
    )
    SELECT pg_catalog.count(*)::integer INTO v_restored_count FROM restored;

    -- Keep draft businesses archived; clear deactivation metadata so they are not mis-restored later
    UPDATE public.businesses
    SET
        archived_by_account_deactivation = false,
        pre_deactivation_status = NULL
    WHERE owner_id = p_user_id
      AND archived_by_account_deactivation = true
      AND pre_deactivation_status <> 'active';

    RETURN v_restored_count;
END;
$$;

REVOKE ALL ON FUNCTION public.restore_reactivated_user_businesses(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.restore_reactivated_user_businesses(uuid) TO service_role;
