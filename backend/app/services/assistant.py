from datetime import datetime, timezone
import logging
from typing import Any
from uuid import uuid4

from fastapi import HTTPException, status
from google import genai
from google.genai import errors as genai_errors
from google.genai import types

from app.core.auth import AuthContext
from app.core.config import settings
from app.core.supabase import get_supabase_client
from app.schemas.fssai import (
    AssistantMessageRequest,
    AssistantMessageResponse,
)
from app.services.businesses import _require_active_profile
from app.services.fssai_engine import TIER_LABELS

logger = logging.getLogger(__name__)


def _build_business_context_text(
    service_client: Any, user_id: str, business_id: str | None
) -> tuple[str | None, str]:
    if not business_id:
        biz_resp = (
            service_client.table("businesses")
            .select("name, legal_structure, food_category, state, annual_turnover_band")
            .eq("owner_id", user_id)
            .neq("status", "archived")
            .limit(5)
            .execute()
        )
        businesses = biz_resp.data or []
        if not businesses:
            return None, "No registered business profiles in workspace yet."
        summary = "; ".join(
            f"{b['name']} ({b['legal_structure']}, {b['food_category']}, {b['state']}, turnover={b.get('annual_turnover_band')})"
            for b in businesses
        )
        return None, f"User's workspace businesses: {summary}"

    biz_resp = (
        service_client.table("businesses")
        .select("*")
        .eq("id", business_id)
        .eq("owner_id", user_id)
        .limit(1)
        .execute()
    )
    rows = biz_resp.data or []
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Selected business profile was not found.",
        )
    biz = rows[0]

    asm_resp = (
        service_client.table("licensing_assessments")
        .select("status, result_classification, deterministic_trace, completed_at")
        .eq("business_id", business_id)
        .order("created_at", desc=True)
        .limit(1)
        .execute()
    )
    latest_asm = (asm_resp.data or [None])[0]

    doc_resp = (
        service_client.table("business_documents")
        .select("title, status")
        .eq("owner_id", user_id)
        .eq("business_id", business_id)
        .execute()
    )
    docs = doc_resp.data or []

    lines = [
        f"Selected Business: {biz['name']} (Legal Name: {biz.get('legal_name') or biz['name']})",
        f"Entity Type: {biz['legal_structure']} | Food Category: {biz.get('food_category')} | Turnover Band: {biz.get('annual_turnover_band')}",
        f"Location: {biz['city']}, {biz['district']}, {biz['state']} - {biz['pin_code']}",
    ]
    if latest_asm:
        cls = latest_asm.get("result_classification")
        tier = TIER_LABELS.get(cls, cls or "In Progress")
        rationale = (latest_asm.get("deterministic_trace") or {}).get("rationale_points") or []
        lines.append(
            f"Latest FSSAI Assessment: status={latest_asm['status']}, deterministic_tier={tier}, rationale={rationale}"
        )
    else:
        lines.append("Latest FSSAI Assessment: Not started yet.")

    if docs:
        doc_summary = ", ".join(f"{d['title']} [{d['status']}]" for d in docs)
        lines.append(f"Document Checklist Status: {doc_summary}")

    return biz["name"], "\n".join(lines)


def answer_assistant_message(
    auth: AuthContext, payload: AssistantMessageRequest
) -> AssistantMessageResponse:
    """Answer user regulatory preparation questions via Gemini grounded in workspace data."""
    prompt = payload.prompt.strip()
    if not prompt:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Prompt must not be empty.",
        )

    if not settings.gemini_api_key or not settings.gemini_api_key.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="AI Assistant is not configured yet. Add GEMINI_API_KEY in backend/.env and restart the backend.",
        )

    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    business_context_name, context_block = _build_business_context_text(
        service_client,
        auth.user_id,
        str(payload.business_id) if payload.business_id else None,
    )

    rules_resp = (
        service_client.table("regulatory_rules")
        .select("rule_code, title, clause_reference")
        .eq("regulatory_domain", "fssai")
        .eq("is_current", True)
        .execute()
    )
    active_rules = rules_resp.data or []
    rules_block = (
        "\n".join(
            f"- {r['rule_code']}: {r['title']} ({r.get('clause_reference')})"
            for r in active_rules
        )
        or "FSSAI 2026.1 rules: Basic Registration (up to INR 12L), State License (INR 12L-20Cr single state), Central License (>INR 20Cr, multi-state, import/export, e-commerce)."
    )

    history_lines = []
    for item in payload.history[-8:]:
        speaker = "User" if item.role == "user" else "LICENTRA Assistant"
        if item.content.strip():
            history_lines.append(f"{speaker}: {item.content.strip()}")
    history_block = "\n".join(history_lines) if history_lines else "None"

    system_instruction = (
        "You are LICENTRA Copilot / AI Assistant, an Indian FSSAI licensing and compliance preparation guide.\n"
        "Rules:\n"
        "1. Reply in the same language the user writes in (English, Tamil, Hindi, Telugu, etc.).\n"
        "2. Ground your response in the user's business profile, deterministic assessment status, and missing documents below.\n"
        "3. Never claim that you independently determine legal FSSAI eligibility or guarantee FoSCoS approval—clarify that LICENTRA's deterministic rules engine classifies the tier and the user must review and file on official FoSCoS (https://foscos.fssai.gov.in).\n"
        "4. Give clear, concise, practical steps (short paragraphs or bullet points)."
    )

    full_prompt = (
        f"ACTIVE FSSAI RULES:\n{rules_block}\n\n"
        f"USER WORKSPACE CONTEXT:\n{context_block}\n\n"
        f"RECENT CONVERSATION:\n{history_block}\n\n"
        f"USER QUESTION:\n{prompt}"
    )

    client = genai.Client(
        api_key=settings.gemini_api_key.strip(),
        http_options=types.HttpOptions(
            timeout=20000,
            retry_options=types.HttpRetryOptions(attempts=2),
        ),
    )
    candidate_models = [
        m
        for m in (settings.gemini_fallback_model, settings.gemini_model)
        if m
    ]
    # Deduplicate while preserving order
    candidate_models = list(dict.fromkeys(candidate_models))

    reply_text: str | None = None
    last_err: genai_errors.APIError | None = None

    for idx, model_name in enumerate(candidate_models):
        try:
            resp = client.models.generate_content(
                model=model_name,
                contents=full_prompt,
                config=types.GenerateContentConfig(
                    system_instruction=system_instruction,
                    temperature=0.3,
                ),
            )
            text = (getattr(resp, "text", None) or "").strip()
            if text:
                reply_text = text
                break
        except genai_errors.APIError as exc:
            last_err = exc
            if exc.code in (429, 500, 503, 504) and idx + 1 < len(candidate_models):
                logger.warning(
                    "Assistant Gemini model %s returned %s; retrying with %s",
                    model_name,
                    exc.code,
                    candidate_models[idx + 1],
                )
                continue
            logger.warning("Gemini API error in assistant (code=%s)", exc.code)
            if exc.code in (401, 403):
                raise HTTPException(
                    status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                    detail="AI Assistant credentials were rejected. Verify GEMINI_API_KEY in backend/.env.",
                ) from exc
            if exc.code == 429:
                raise HTTPException(
                    status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                    detail="AI Assistant rate limit reached. Please wait a moment and try again.",
                ) from exc
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI Assistant is temporarily unavailable due to high demand. Please try again shortly.",
            ) from exc
        except Exception as exc:
            logger.exception("Unexpected error calling Gemini for AI Assistant")
            raise HTTPException(
                status_code=status.HTTP_502_BAD_GATEWAY,
                detail="AI Assistant failed to generate a response. Please try again.",
            ) from exc

    if not reply_text:
        if last_err is not None:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="AI Assistant is temporarily unavailable. Please try again.",
            )
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="AI Assistant returned an empty response.",
        )

    return AssistantMessageResponse(
        id=f"msg-{uuid4()}",
        role="assistant",
        content=reply_text,
        businessContext=business_context_name,
        timestamp=datetime.now(timezone.utc).isoformat(),
    )
