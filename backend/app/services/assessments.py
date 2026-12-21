from datetime import datetime, timezone
import logging
from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from google import genai
from google.genai import errors as genai_errors
from postgrest.exceptions import APIError

from app.core.auth import AuthContext
from app.core.config import settings
from app.core.supabase import get_supabase_client
from app.schemas.fssai import (
    AssessmentCreateRequest,
    AssessmentQuestionOption,
    AssessmentQuestionResponse,
    AssessmentResultResponse,
    AssessmentSummaryResponse,
    FssaiFormPacketResponse,
)
from app.services.businesses import _require_active_profile
from app.services.fssai_engine import (
    ADVISORY_DISCLAIMER,
    TIER_LABELS,
    evaluate_fssai_assessment,
)

logger = logging.getLogger(__name__)

ENGINE_VERSION = "2026.1"
DEFAULT_QUESTIONNAIRE_VERSION = "2026.1"
AI_EXPLANATION_VERSION = "2026.1"


def _handle_assessment_error(exc: APIError, operation: str) -> HTTPException:
    code = getattr(exc, "code", None)
    message = getattr(exc, "message", None) or ""
    lowered = message.lower()
    logger.warning("Supabase error in %s (code=%s): %s", operation, code, message)

    if (
        "no active rule" in lowered
        or "active rule-set" in lowered
        or "active regulatory rule-set" in lowered
    ):
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="FSSAI regulatory rules are not activated yet. Run the migration and initial rule-set activation.",
        )
    if "not active" in lowered or "forbidden" in lowered or "not authorized" in lowered:
        return HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is not active or you do not have access to this assessment.",
        )
    if "not found" in lowered:
        return HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assessment or business record was not found.",
        )
    if code == "23514" or "in_progress" in lowered or "invalid" in lowered:
        return HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail=message or "Assessment data failed regulatory validation.",
        )
    return HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Unable to process licensing assessment request right now.",
    )


def _get_owned_business(service_client: Any, user_id: str, business_id: str) -> dict[str, Any]:
    resp = (
        service_client.table("businesses")
        .select("*")
        .eq("id", business_id)
        .eq("owner_id", user_id)
        .limit(1)
        .execute()
    )
    rows = resp.data or []
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Business profile not found.",
        )
    row = rows[0]
    if row.get("status") == "archived":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Archived businesses cannot run new licensing assessments.",
        )
    return row


def _get_owned_assessment(
    service_client: Any, user_id: str, assessment_id: str
) -> tuple[dict[str, Any], dict[str, Any]]:
    resp = (
        service_client.table("licensing_assessments")
        .select("*")
        .eq("id", assessment_id)
        .limit(1)
        .execute()
    )
    rows = resp.data or []
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assessment not found.",
        )
    assessment = rows[0]

    biz_resp = (
        service_client.table("businesses")
        .select("*")
        .eq("id", assessment["business_id"])
        .eq("owner_id", user_id)
        .limit(1)
        .execute()
    )
    biz_rows = biz_resp.data or []
    if not biz_rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Assessment not found.",
        )
    return assessment, biz_rows[0]


def _load_questions_for_version(
    service_client: Any, questionnaire_version: str
) -> list[dict[str, Any]]:
    resp = (
        service_client.table("questionnaire_questions")
        .select("*")
        .eq("regulatory_domain", "fssai")
        .eq("questionnaire_version", questionnaire_version)
        .order("display_order")
        .execute()
    )
    return resp.data or []


def _load_current_answers(service_client: Any, assessment_id: str) -> dict[str, Any]:
    resp = (
        service_client.table("assessment_answers")
        .select("question_id, answer_value")
        .eq("assessment_id", assessment_id)
        .eq("is_current", True)
        .execute()
    )
    answers: dict[str, Any] = {}
    for row in resp.data or []:
        answers[row["question_id"]] = row["answer_value"]
    return answers


def _map_status(db_status: str) -> str:
    if db_status in ("completed", "superseded"):
        return "completed"
    return "in_progress"


def _compute_progress(
    questions: list[dict[str, Any]], answers: dict[str, Any], db_status: str
) -> int:
    if db_status in ("completed", "superseded"):
        return 100
    required_ids = [q["question_id"] for q in questions if q.get("required", True)]
    if not required_ids:
        return 0
    answered = 0
    for qid in required_ids:
        val = answers.get(qid)
        if isinstance(val, list) and len(val) > 0:
            answered += 1
        elif isinstance(val, str) and val.strip():
            answered += 1
    return round((answered / len(required_ids)) * 100)


def _to_summary(
    assessment: dict[str, Any],
    business_name: str,
    answers: dict[str, Any],
    questions: list[dict[str, Any]],
) -> AssessmentSummaryResponse:
    snapshot = assessment.get("business_facts_snapshot") or {}
    trace = assessment.get("deterministic_trace") or {}
    title = (
        snapshot.get("assessment_title")
        or trace.get("assessment_title")
        or f"{business_name} — FSSAI Eligibility Check"
    )
    classification = assessment.get("result_classification")
    tier_label = TIER_LABELS.get(classification) if classification else None
    return AssessmentSummaryResponse(
        id=str(assessment["id"]),
        businessId=str(assessment["business_id"]),
        businessName=business_name,
        framework="FSSAI",
        title=title,
        status=_map_status(assessment["status"]),  # type: ignore[arg-type]
        recommendedTierLabel=tier_label,
        answers=answers,
        progressPercent=_compute_progress(questions, answers, assessment["status"]),
        createdAt=assessment["created_at"],
        updatedAt=assessment["updated_at"],
    )


def list_assessments(auth: AuthContext) -> list[AssessmentSummaryResponse]:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    biz_resp = (
        service_client.table("businesses")
        .select("id, name")
        .eq("owner_id", auth.user_id)
        .execute()
    )
    biz_map = {str(b["id"]): b["name"] for b in (biz_resp.data or [])}
    if not biz_map:
        return []

    asm_resp = (
        service_client.table("licensing_assessments")
        .select("*")
        .in_("business_id", list(biz_map.keys()))
        .neq("status", "abandoned")
        .order("created_at", desc=True)
        .execute()
    )
    questions = _load_questions_for_version(service_client, DEFAULT_QUESTIONNAIRE_VERSION)

    results: list[AssessmentSummaryResponse] = []
    for asm in asm_resp.data or []:
        answers = _load_current_answers(service_client, str(asm["id"]))
        results.append(
            _to_summary(
                asm,
                biz_map.get(str(asm["business_id"]), "Business"),
                answers,
                questions,
            )
        )
    return results


def create_assessment(
    auth: AuthContext, payload: AssessmentCreateRequest
) -> AssessmentSummaryResponse:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)
    business = _get_owned_business(service_client, auth.user_id, str(payload.business_id))

    try:
        rpc_resp = service_client.rpc(
            "create_licensing_assessment",
            {
                "p_actor_user_id": auth.user_id,
                "p_business_id": str(payload.business_id),
                "p_regulatory_domain": "fssai",
                "p_engine_version": ENGINE_VERSION,
                "p_questionnaire_version": DEFAULT_QUESTIONNAIRE_VERSION,
            },
        ).execute()
    except APIError as exc:
        raise _handle_assessment_error(exc, "create_licensing_assessment") from exc

    row = rpc_resp.data[0] if isinstance(rpc_resp.data, list) else rpc_resp.data
    if not row:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Assessment could not be created.",
        )

    assessment_id = str(row["id"])
    custom_title = (payload.title or "").strip()
    if custom_title:
        service_client.table("licensing_assessments").update(
            {"business_facts_snapshot": {"assessment_title": custom_title}}
        ).eq("id", assessment_id).execute()
        row["business_facts_snapshot"] = {"assessment_title": custom_title}

    questions = _load_questions_for_version(
        service_client, row.get("questionnaire_version", DEFAULT_QUESTIONNAIRE_VERSION)
    )
    return _to_summary(row, business["name"], {}, questions)


def get_assessment_questions(
    auth: AuthContext, assessment_id: UUID
) -> list[AssessmentQuestionResponse]:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)
    assessment, _ = _get_owned_assessment(service_client, auth.user_id, str(assessment_id))
    rows = _load_questions_for_version(
        service_client,
        assessment.get("questionnaire_version", DEFAULT_QUESTIONNAIRE_VERSION),
    )
    return [
        AssessmentQuestionResponse(
            id=q["question_id"],
            section=q["section"],
            prompt=q["prompt"],
            helpText=q.get("help_text"),
            inputType=q["input_type"],
            required=q["required"],
            options=[
                AssessmentQuestionOption.model_validate(opt)
                for opt in (q.get("options") or [])
            ]
            if q.get("options")
            else None,
        )
        for q in rows
    ]


def _validate_answers_against_catalog(
    questions: list[dict[str, Any]],
    answers: dict[str, Any],
    *,
    require_all: bool,
) -> dict[str, Any]:
    question_map = {q["question_id"]: q for q in questions}
    cleaned: dict[str, Any] = {}

    for qid, val in answers.items():
        if qid not in question_map:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Unknown questionnaire question '{qid}'.",
            )
        q = question_map[qid]
        opts = {opt["value"] for opt in (q.get("options") or []) if "value" in opt}

        if q["input_type"] == "single_select":
            if not isinstance(val, str) or not val.strip():
                continue
            if opts and val not in opts:
                raise HTTPException(
                    status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                    detail=f"Invalid option '{val}' for question '{qid}'.",
                )
            cleaned[qid] = val
        elif q["input_type"] == "multi_select":
            items = [val] if isinstance(val, str) else list(val)
            items = [str(item) for item in items if isinstance(item, str) and item.strip()]
            if not items:
                continue
            if opts:
                invalid = [i for i in items if i not in opts]
                if invalid:
                    raise HTTPException(
                        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                        detail=f"Invalid option(s) {invalid} for question '{qid}'.",
                    )
            cleaned[qid] = items
        else:
            if isinstance(val, str) and val.strip():
                cleaned[qid] = val.strip()

    if require_all:
        missing = [
            q["question_id"]
            for q in questions
            if q.get("required", True) and q["question_id"] not in cleaned
        ]
        if missing:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=f"Please answer all required questions before submitting ({', '.join(missing)}).",
            )

    return cleaned


def _persist_answers(
    auth: AuthContext, assessment_id: str, answers: dict[str, Any]
) -> None:
    for qid, val in answers.items():
        try:
            auth.client.rpc(
                "record_assessment_answer",
                {
                    "p_assessment_id": assessment_id,
                    "p_question_id": qid,
                    "p_answer_value": val,
                },
            ).execute()
        except APIError as exc:
            raise _handle_assessment_error(exc, "record_assessment_answer") from exc


def save_assessment_draft(
    auth: AuthContext, assessment_id: UUID, answers: dict[str, Any]
) -> AssessmentSummaryResponse:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)
    assessment, business = _get_owned_assessment(
        service_client, auth.user_id, str(assessment_id)
    )
    if assessment["status"] != "in_progress":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Only in-progress assessments can save draft answers.",
        )

    questions = _load_questions_for_version(
        service_client,
        assessment.get("questionnaire_version", DEFAULT_QUESTIONNAIRE_VERSION),
    )
    cleaned = _validate_answers_against_catalog(questions, answers, require_all=False)
    _persist_answers(auth, str(assessment_id), cleaned)
    merged = _load_current_answers(service_client, str(assessment_id))
    return _to_summary(assessment, business["name"], merged, questions)


def _generate_ai_explanation(
    business: dict[str, Any], tier_title: str, rationale_points: list[str]
) -> str | None:
    if not settings.gemini_api_key or not settings.gemini_api_key.strip():
        return None
    prompt = (
        "Write a clear 3-sentence plain-language FSSAI compliance guidance note for the business owner. "
        "Do NOT alter or question the deterministic tier; only explain what it means and why preparation matters.\n"
        f"Business: {business.get('name')} ({business.get('legal_structure')}, {business.get('state')})\n"
        f"Determined Tier: {tier_title}\n"
        f"Deterministic Reasons: {rationale_points}"
    )
    client = genai.Client(api_key=settings.gemini_api_key.strip())
    for model_name in (settings.gemini_model, settings.gemini_fallback_model):
        if not model_name:
            continue
        try:
            resp = client.models.generate_content(model=model_name, contents=prompt)
            text = (getattr(resp, "text", None) or "").strip()
            if text:
                return text
        except genai_errors.APIError:
            continue
        except Exception:
            break
    return None


def _sync_required_business_documents(
    service_client: Any,
    user_id: str,
    business_id: str,
    assessment_id: str,
    specs: list[Any],
) -> None:
    """Create missing pending business_documents rows so the Documents page asks for exact enclosures."""
    existing_resp = (
        service_client.table("business_documents")
        .select("id, checklist_document_id, status")
        .eq("owner_id", user_id)
        .eq("business_id", business_id)
        .execute()
    )
    existing_by_key = {
        row.get("checklist_document_id"): row
        for row in (existing_resp.data or [])
        if row.get("checklist_document_id")
    }

    for spec in specs:
        if spec.applicability_status not in ("applicable", "conditional"):
            continue
        if spec.document_id in existing_by_key:
            continue
        service_client.table("business_documents").insert(
            {
                "owner_id": user_id,
                "business_id": business_id,
                "assessment_id": assessment_id,
                "checklist_document_id": spec.document_id,
                "title": spec.document_title,
                "category": spec.category,
                "status": "pending",
                "notes": spec.reason,
            }
        ).execute()


def submit_assessment(
    auth: AuthContext, assessment_id: UUID, answers: dict[str, Any]
) -> AssessmentResultResponse:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)
    assessment, business = _get_owned_assessment(
        service_client, auth.user_id, str(assessment_id)
    )
    if assessment["status"] != "in_progress":
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Assessment has already been completed or superseded.",
        )

    questions = _load_questions_for_version(
        service_client,
        assessment.get("questionnaire_version", DEFAULT_QUESTIONNAIRE_VERSION),
    )
    cleaned = _validate_answers_against_catalog(questions, answers, require_all=True)
    _persist_answers(auth, str(assessment_id), cleaned)
    merged_answers = _load_current_answers(service_client, str(assessment_id))

    evaluation = evaluate_fssai_assessment(business, merged_answers)

    rules_resp = (
        service_client.table("regulatory_rules")
        .select("id, rule_code, version, clause_reference, source_url")
        .eq("regulatory_domain", assessment["regulatory_domain"])
        .eq("rule_set_version", assessment["rule_set_version"])
        .execute()
    )
    rule_map = {r["rule_code"]: r for r in (rules_resp.data or [])}

    checklist_items: list[dict[str, Any]] = []
    for spec in evaluation.checklist_specs:
        rule = rule_map.get(spec.rule_code)
        if not rule:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=f"Regulatory rule '{spec.rule_code}' is missing in release {assessment['rule_set_version']}.",
            )
        checklist_items.append(
            {
                "document_id": spec.document_id,
                "document_title": spec.document_title,
                "applicability_status": spec.applicability_status,
                "reason": spec.reason,
                "regulatory_rule_id": rule["id"],
                "rule_code": rule["rule_code"],
                "rule_version": rule["version"],
                "clause_reference": rule["clause_reference"],
                "source_url": rule["source_url"],
            }
        )

    existing_title = (assessment.get("business_facts_snapshot") or {}).get("assessment_title")
    if existing_title:
        evaluation.business_facts_snapshot["assessment_title"] = existing_title
        evaluation.deterministic_trace["assessment_title"] = existing_title

    try:
        completed_resp = service_client.rpc(
            "complete_licensing_assessment",
            {
                "p_actor_user_id": auth.user_id,
                "p_assessment_id": str(assessment_id),
                "p_result_classification": evaluation.result_classification,
                "p_business_facts_snapshot": evaluation.business_facts_snapshot,
                "p_deterministic_trace": evaluation.deterministic_trace,
                "p_checklist_items": checklist_items,
            },
        ).execute()
    except APIError as exc:
        raise _handle_assessment_error(exc, "complete_licensing_assessment") from exc

    completed_row = (
        completed_resp.data[0]
        if isinstance(completed_resp.data, list)
        else completed_resp.data
    )

    service_client.table("fssai_application_packets").upsert(
        {
            "owner_id": auth.user_id,
            "business_id": str(business["id"]),
            "assessment_id": str(assessment_id),
            "form_type": evaluation.form_type,
            "tier_classification": evaluation.result_classification,
            "packet_payload": evaluation.packet_payload,
            "verified_by_user": False,
            "verified_at": None,
        },
        on_conflict="assessment_id",
    ).execute()

    _sync_required_business_documents(
        service_client,
        auth.user_id,
        str(business["id"]),
        str(assessment_id),
        evaluation.checklist_specs,
    )

    ai_text = _generate_ai_explanation(
        business, evaluation.tier_title, evaluation.rationale_points
    )
    if ai_text:
        try:
            service_client.rpc(
                "update_assessment_ai_explanation",
                {
                    "p_actor_user_id": auth.user_id,
                    "p_assessment_id": str(assessment_id),
                    "p_ai_explanation": ai_text,
                    "p_ai_model": settings.gemini_model,
                    "p_ai_explanation_version": AI_EXPLANATION_VERSION,
                },
            ).execute()
        except Exception:
            logger.warning("Optional AI explanation RPC skipped/failed", exc_info=True)

    return get_assessment_result(auth, assessment_id, preloaded_row=completed_row)


def get_assessment_result(
    auth: AuthContext,
    assessment_id: UUID,
    *,
    preloaded_row: dict[str, Any] | None = None,
) -> AssessmentResultResponse:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)
    assessment, business = _get_owned_assessment(
        service_client, auth.user_id, str(assessment_id)
    )
    if preloaded_row:
        assessment = preloaded_row

    if assessment["status"] not in ("completed", "superseded"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Assessment results are only available after submission.",
        )

    checklists_resp = (
        service_client.table("document_checklists")
        .select("document_title, applicability_status")
        .eq("assessment_id", str(assessment_id))
        .execute()
    )
    required_docs = [
        row["document_title"]
        for row in (checklists_resp.data or [])
        if row.get("applicability_status") in ("applicable", "conditional")
    ]

    packet_resp = (
        service_client.table("fssai_application_packets")
        .select("*")
        .eq("assessment_id", str(assessment_id))
        .limit(1)
        .execute()
    )
    packet_row = (packet_resp.data or [None])[0]

    trace = assessment.get("deterministic_trace") or {}
    classification = assessment.get("result_classification") or "manual_review_required"
    tier_title = TIER_LABELS.get(classification, classification)
    rationale = trace.get("rationale_points") or []
    packet_payload = (packet_row or {}).get("packet_payload") or trace.get(
        "fssai_application_packet"
    )

    packet_model: FssaiFormPacketResponse | None = None
    if packet_payload:
        packet_model = FssaiFormPacketResponse(
            formType=packet_payload["formType"],
            formTitle=packet_payload["formTitle"],
            tierClassification=classification,
            verifiedByUser=bool((packet_row or {}).get("verified_by_user", False)),
            verifiedAt=(packet_row or {}).get("verified_at"),
            fields=packet_payload.get("fields", []),
            filingSteps=packet_payload.get("filingSteps", []),
        )

    return AssessmentResultResponse(
        assessmentId=str(assessment["id"]),
        businessId=str(assessment["business_id"]),
        businessName=business["name"],
        framework="FSSAI",
        tierTitle=tier_title,
        summary=f"{business['name']} is deterministically classified for {tier_title}.",
        rationalePoints=rationale,
        nextSteps=[
            "Upload all required supporting documents in Document Readiness Centre.",
            "Verify the pre-filled FSSAI Form A / Form B packet below.",
            "Generate & download your verified Filing Packet PDF before portal submission.",
        ],
        requiredDocuments=required_docs,
        aiExplanation=assessment.get("ai_explanation"),
        disclaimer=assessment.get("advisory_disclaimer") or ADVISORY_DISCLAIMER,
        generatedAt=assessment.get("completed_at") or assessment["updated_at"],
        fssaiPacket=packet_model,
    )


def verify_assessment_packet(
    auth: AuthContext, assessment_id: UUID
) -> FssaiFormPacketResponse:
    """Record explicit user verification of the pre-filled FSSAI Form A / Form B packet."""
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)
    assessment, _ = _get_owned_assessment(
        service_client, auth.user_id, str(assessment_id)
    )
    if assessment["status"] not in ("completed", "superseded"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Complete the assessment before verifying the FSSAI packet.",
        )

    now_iso = datetime.now(timezone.utc).isoformat()
    resp = (
        service_client.table("fssai_application_packets")
        .update({"verified_by_user": True, "verified_at": now_iso})
        .eq("assessment_id", str(assessment_id))
        .eq("owner_id", auth.user_id)
        .execute()
    )
    rows = resp.data or []
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Pre-filled FSSAI packet not found for this assessment.",
        )

    row = rows[0]
    payload = row["packet_payload"]
    return FssaiFormPacketResponse(
        formType=payload["formType"],
        formTitle=payload["formTitle"],
        tierClassification=row["tier_classification"],
        verifiedByUser=True,
        verifiedAt=row["verified_at"],
        fields=payload.get("fields", []),
        filingSteps=payload.get("filingSteps", []),
    )
