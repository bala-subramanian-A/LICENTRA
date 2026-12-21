-- 0005_indexes.sql
-- Lookup, foreign-key, and partial unique indexes across all nine tables.

-- profiles: partial index for pending account deactivation/anonymization reconciliation
CREATE INDEX idx_profiles_pending_lifecycle
    ON public.profiles (account_status)
    WHERE account_status IN ('deactivation_requested', 'anonymization_requested');

-- businesses: owner lookup and owner+status filtering
CREATE INDEX idx_businesses_owner_id
    ON public.businesses (owner_id);

CREATE INDEX idx_businesses_owner_status
    ON public.businesses (owner_id, status);

-- business_activities: business lookup and partial unique primary-activity constraint
CREATE INDEX idx_business_activities_business_id
    ON public.business_activities (business_id);

CREATE UNIQUE INDEX uq_business_activities_one_primary_active
    ON public.business_activities (business_id, regulatory_domain)
    WHERE is_primary = true AND is_active = true;

-- regulatory_rule_sets: partial unique index enforcing at most one active release per domain
CREATE UNIQUE INDEX uq_regulatory_rule_sets_one_active_per_domain
    ON public.regulatory_rule_sets (regulatory_domain)
    WHERE status = 'active';

-- regulatory_rules: partial unique index for active rules + normal lookup index
CREATE UNIQUE INDEX uq_regulatory_rules_one_active_per_code
    ON public.regulatory_rules (regulatory_domain, rule_code)
    WHERE review_status = 'active';

CREATE INDEX idx_regulatory_rules_domain_release_status
    ON public.regulatory_rules (regulatory_domain, rule_set_version, review_status);

-- licensing_assessments: partial unique index enforcing one completed assessment per business+domain
CREATE UNIQUE INDEX uq_licensing_assessments_one_completed_per_domain
    ON public.licensing_assessments (business_id, regulatory_domain)
    WHERE status = 'completed';

CREATE INDEX idx_licensing_assessments_business_created
    ON public.licensing_assessments (business_id, created_at DESC);

CREATE INDEX idx_licensing_assessments_business_domain_status
    ON public.licensing_assessments (business_id, regulatory_domain, status);

CREATE INDEX idx_licensing_assessments_domain_release
    ON public.licensing_assessments (regulatory_domain, rule_set_version);

-- assessment_answers: partial unique index for current answers + version history lookup index
CREATE UNIQUE INDEX uq_assessment_answers_one_current_per_question
    ON public.assessment_answers (assessment_id, question_id)
    WHERE is_current = true;

CREATE INDEX idx_assessment_answers_history_lookup
    ON public.assessment_answers (assessment_id, question_id, answer_version DESC);

-- document_checklists: assessment and rule FK lookup indexes
CREATE INDEX idx_document_checklists_assessment_id
    ON public.document_checklists (assessment_id);

CREATE INDEX idx_document_checklists_regulatory_rule_id
    ON public.document_checklists (regulatory_rule_id);

-- compliance_reports: partial unique index for in-flight report generation + version lookup index
CREATE UNIQUE INDEX uq_compliance_reports_one_inflight_per_assessment
    ON public.compliance_reports (assessment_id)
    WHERE generation_status IN ('pending', 'generating');

CREATE INDEX idx_compliance_reports_assessment_version
    ON public.compliance_reports (assessment_id, report_version DESC);
