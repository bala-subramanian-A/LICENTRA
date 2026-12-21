"""Bootstrap and activate the initial FSSAI 2026.1 rule set via governance RPCs.

Usage (after applying supabase/migrations/0009_fssai_assessment_documents_reports.sql):
  backend\\.venv\\Scripts\\python.exe backend\\scripts\\bootstrap_fssai_rules.py
"""

from pathlib import Path
import secrets
import sys

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from app.core.supabase import get_supabase_client  # noqa: E402

REVIEWER_EMAIL = "fssai-reviewer@licentra.internal"
ADMIN_EMAIL = "fssai-admin@licentra.internal"


def _ensure_locked_auth_user(client, email: str, full_name: str) -> str:
    users = client.auth.admin.list_users(page=1, per_page=200)
    for user in users:
        if getattr(user, "email", None) == email:
            return str(user.id)

    created = client.auth.admin.create_user(
        {
            "email": email,
            "password": secrets.token_urlsafe(32),
            "email_confirm": True,
            "ban_duration": "876000h",
            "user_metadata": {"full_name": full_name},
        }
    )
    return str(created.user.id)


def main() -> int:
    client = get_supabase_client()

    release_rows = (
        client.table("regulatory_rule_sets")
        .select("*")
        .eq("regulatory_domain", "fssai")
        .eq("rule_set_version", "2026.1")
        .limit(1)
        .execute()
    ).data or []

    if not release_rows:
        print("Release fssai/2026.1 not found. Run migration 0009 in Supabase SQL Editor first.")
        return 1

    if release_rows[0]["status"] == "active":
        print("FSSAI release 2026.1 is already active.")
        return 0

    reviewer_id = _ensure_locked_auth_user(client, REVIEWER_EMAIL, "LICENTRA System Reviewer")
    admin_id = _ensure_locked_auth_user(client, ADMIN_EMAIL, "LICENTRA System Admin")

    profiles = (
        client.table("profiles")
        .select("id, governance_role")
        .in_("id", [reviewer_id, admin_id])
        .execute()
    ).data or []
    role_map = {str(p["id"]): p["governance_role"] for p in profiles}

    if role_map.get(reviewer_id) != "regulatory_reviewer" or role_map.get(admin_id) != "regulatory_admin":
        print("\nRun this SQL once in Supabase SQL Editor to authorize the two internal governance accounts:")
        print("-" * 72)
        print(f"UPDATE public.profiles SET governance_role = 'regulatory_reviewer' WHERE id = '{reviewer_id}';")
        print(f"UPDATE public.profiles SET governance_role = 'regulatory_admin' WHERE id = '{admin_id}';")
        print("-" * 72)
        print("Then re-run this script to review, verify, and activate release 2026.1.")
        return 2

    rules = (
        client.table("regulatory_rules")
        .select("id, rule_code, review_status")
        .eq("regulatory_domain", "fssai")
        .eq("rule_set_version", "2026.1")
        .execute()
    ).data or []

    for rule in rules:
        if rule["review_status"] == "draft":
            client.rpc(
                "review_regulatory_rule",
                {"p_rule_id": rule["id"], "p_reviewer_id": reviewer_id},
            ).execute()
            client.rpc(
                "verify_regulatory_rule",
                {"p_rule_id": rule["id"], "p_verifier_id": admin_id},
            ).execute()
        elif rule["review_status"] == "reviewed":
            client.rpc(
                "verify_regulatory_rule",
                {"p_rule_id": rule["id"], "p_verifier_id": admin_id},
            ).execute()

    client.rpc(
        "activate_rule_set_release",
        {
            "p_domain": "fssai",
            "p_rule_set_version": "2026.1",
            "p_approved_by": admin_id,
        },
    ).execute()

    print(f"Activated FSSAI release 2026.1 with {len(rules)} rules.")
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
