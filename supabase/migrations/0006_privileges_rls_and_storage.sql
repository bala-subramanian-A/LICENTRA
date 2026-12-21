-- 0006_privileges_rls_and_storage.sql
-- Least-privilege table/column grants, Row Level Security policies (USING and WITH CHECK),
-- and private storage bucket policies for compliance reports.

-- 1. Revoke default privileges from PUBLIC, anon, and authenticated across all tables.
REVOKE ALL ON TABLE public.profiles FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.businesses FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.business_activities FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.regulatory_rule_sets FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.regulatory_rules FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.licensing_assessments FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.assessment_answers FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.document_checklists FROM PUBLIC, anon, authenticated;
REVOKE ALL ON TABLE public.compliance_reports FROM PUBLIC, anon, authenticated;

-- 2. Grant strictly scoped table and column privileges to authenticated; full privileges to service_role.
GRANT SELECT, UPDATE (full_name, phone) ON TABLE public.profiles TO authenticated;
GRANT ALL ON TABLE public.profiles TO service_role;

GRANT SELECT,
      INSERT (owner_id, name, legal_structure, address_line1, address_line2, city, district, state, pin_code, status, archived_at),
      UPDATE (name, legal_structure, address_line1, address_line2, city, district, state, pin_code, status, archived_at)
    ON TABLE public.businesses TO authenticated;
GRANT ALL ON TABLE public.businesses TO service_role;

GRANT SELECT,
      INSERT (business_id, regulatory_domain, activity_code, activity_label, is_primary, is_active, archived_at),
      UPDATE (activity_code, activity_label, is_primary, is_active, archived_at)
    ON TABLE public.business_activities TO authenticated;
GRANT ALL ON TABLE public.business_activities TO service_role;

GRANT SELECT ON TABLE public.regulatory_rule_sets TO authenticated;
GRANT ALL ON TABLE public.regulatory_rule_sets TO service_role;

GRANT SELECT ON TABLE public.regulatory_rules TO authenticated;
GRANT ALL ON TABLE public.regulatory_rules TO service_role;

GRANT SELECT ON TABLE public.licensing_assessments TO authenticated;
GRANT ALL ON TABLE public.licensing_assessments TO service_role;

GRANT SELECT ON TABLE public.assessment_answers TO authenticated;
GRANT ALL ON TABLE public.assessment_answers TO service_role;

GRANT SELECT ON TABLE public.document_checklists TO authenticated;
GRANT ALL ON TABLE public.document_checklists TO service_role;

GRANT SELECT ON TABLE public.compliance_reports TO authenticated;
GRANT ALL ON TABLE public.compliance_reports TO service_role;

-- 3. Enable Row Level Security on all nine tables.
ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.businesses ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.business_activities ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regulatory_rule_sets ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.regulatory_rules ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.licensing_assessments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.assessment_answers ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.document_checklists ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.compliance_reports ENABLE ROW LEVEL SECURITY;

-- 4. RLS Policies

-- profiles
CREATE POLICY profiles_select_own_active
    ON public.profiles
    FOR SELECT
    TO authenticated
    USING (
        id = (SELECT auth.uid())
        AND account_status = 'active'
    );

CREATE POLICY profiles_update_own_active
    ON public.profiles
    FOR UPDATE
    TO authenticated
    USING (
        id = (SELECT auth.uid())
        AND account_status = 'active'
    )
    WITH CHECK (
        id = (SELECT auth.uid())
        AND account_status = 'active'
    );

-- businesses
CREATE POLICY businesses_select_own_active
    ON public.businesses
    FOR SELECT
    TO authenticated
    USING (
        owner_id = (SELECT auth.uid())
        AND EXISTS (
            SELECT 1
            FROM public.profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.account_status = 'active'
        )
    );

CREATE POLICY businesses_insert_own_active
    ON public.businesses
    FOR INSERT
    TO authenticated
    WITH CHECK (
        owner_id = (SELECT auth.uid())
        AND archived_by_account_deactivation = false
        AND pre_deactivation_status IS NULL
        AND EXISTS (
            SELECT 1
            FROM public.profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.account_status = 'active'
        )
    );

CREATE POLICY businesses_update_own_active
    ON public.businesses
    FOR UPDATE
    TO authenticated
    USING (
        owner_id = (SELECT auth.uid())
        AND EXISTS (
            SELECT 1
            FROM public.profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.account_status = 'active'
        )
    )
    WITH CHECK (
        owner_id = (SELECT auth.uid())
        AND archived_by_account_deactivation = false
        AND EXISTS (
            SELECT 1
            FROM public.profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.account_status = 'active'
        )
    );

-- business_activities
CREATE POLICY business_activities_select_own_active
    ON public.business_activities
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.businesses b
            JOIN public.profiles p ON p.id = b.owner_id
            WHERE b.id = business_id
              AND b.owner_id = (SELECT auth.uid())
              AND p.account_status = 'active'
        )
    );

CREATE POLICY business_activities_insert_own_active
    ON public.business_activities
    FOR INSERT
    TO authenticated
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.businesses b
            JOIN public.profiles p ON p.id = b.owner_id
            WHERE b.id = business_id
              AND b.owner_id = (SELECT auth.uid())
              AND b.status <> 'archived'
              AND p.account_status = 'active'
        )
    );

CREATE POLICY business_activities_update_own_active
    ON public.business_activities
    FOR UPDATE
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.businesses b
            JOIN public.profiles p ON p.id = b.owner_id
            WHERE b.id = business_id
              AND b.owner_id = (SELECT auth.uid())
              AND b.status <> 'archived'
              AND p.account_status = 'active'
        )
    )
    WITH CHECK (
        EXISTS (
            SELECT 1
            FROM public.businesses b
            JOIN public.profiles p ON p.id = b.owner_id
            WHERE b.id = business_id
              AND b.owner_id = (SELECT auth.uid())
              AND b.status <> 'archived'
              AND p.account_status = 'active'
        )
    );

-- licensing_assessments (read-only for authenticated; writes via RPC)
CREATE POLICY licensing_assessments_select_own_active
    ON public.licensing_assessments
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.businesses b
            JOIN public.profiles p ON p.id = b.owner_id
            WHERE b.id = business_id
              AND b.owner_id = (SELECT auth.uid())
              AND p.account_status = 'active'
        )
    );

-- assessment_answers (read-only for authenticated; writes via record_assessment_answer RPC)
CREATE POLICY assessment_answers_select_own_active
    ON public.assessment_answers
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.licensing_assessments a
            JOIN public.businesses b ON b.id = a.business_id
            JOIN public.profiles p ON p.id = b.owner_id
            WHERE a.id = assessment_id
              AND b.owner_id = (SELECT auth.uid())
              AND p.account_status = 'active'
        )
    );

-- document_checklists (read-only for authenticated; writes via complete_licensing_assessment RPC)
CREATE POLICY document_checklists_select_own_active
    ON public.document_checklists
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.licensing_assessments a
            JOIN public.businesses b ON b.id = a.business_id
            JOIN public.profiles p ON p.id = b.owner_id
            WHERE a.id = assessment_id
              AND b.owner_id = (SELECT auth.uid())
              AND p.account_status = 'active'
        )
    );

-- compliance_reports (read-only for authenticated; writes via report RPCs)
CREATE POLICY compliance_reports_select_own_active
    ON public.compliance_reports
    FOR SELECT
    TO authenticated
    USING (
        EXISTS (
            SELECT 1
            FROM public.licensing_assessments a
            JOIN public.businesses b ON b.id = a.business_id
            JOIN public.profiles p ON p.id = b.owner_id
            WHERE a.id = assessment_id
              AND b.owner_id = (SELECT auth.uid())
              AND p.account_status = 'active'
        )
    );

-- regulatory_rule_sets and regulatory_rules (published/historical read-only for authenticated; drafts hidden)
CREATE POLICY regulatory_rule_sets_select_published
    ON public.regulatory_rule_sets
    FOR SELECT
    TO authenticated
    USING (status IN ('active', 'superseded'));

CREATE POLICY regulatory_rules_select_published
    ON public.regulatory_rules
    FOR SELECT
    TO authenticated
    USING (review_status IN ('active', 'deprecated'));

-- 5. Private storage bucket & RLS for compliance reports
INSERT INTO storage.buckets (id, name, public)
VALUES ('compliance-reports', 'compliance-reports', false)
ON CONFLICT (id) DO UPDATE
SET public = false
WHERE storage.buckets.public IS DISTINCT FROM false;

CREATE POLICY storage_compliance_reports_select_own_active
    ON storage.objects
    FOR SELECT
    TO authenticated
    USING (
        bucket_id = 'compliance-reports'
        AND (storage.foldername(name))[1] = (SELECT auth.uid())::text
        AND EXISTS (
            SELECT 1
            FROM public.profiles p
            WHERE p.id = (SELECT auth.uid())
              AND p.account_status = 'active'
        )
    );
