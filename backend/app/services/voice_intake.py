import json
import logging
import re
from typing import Any

from uuid import UUID

from fastapi import HTTPException, status
from google import genai
from google.genai import errors as genai_errors
from google.genai import types
from pydantic import BaseModel, Field

from app.core.auth import AuthContext
from app.core.config import settings
from app.core.supabase import get_supabase_client
from app.schemas.business import (
    EMAIL_PATTERN,
    PHONE_PATTERN,
    PIN_CODE_PATTERN,
    FoodCategory,
)
from app.schemas.fssai import VoiceAssessmentIntakeResponse
from app.schemas.voice import (
    VoiceBusinessIntakeResponse,
    VoiceExtractedBusinessFields,
    VoiceFieldIssue,
    VoiceMissingField,
)
from app.services.assessments import (
    DEFAULT_QUESTIONNAIRE_VERSION,
    _get_owned_assessment,
    _load_questions_for_version,
)
from app.services.businesses import _require_active_profile

logger = logging.getLogger(__name__)

MAX_AUDIO_BYTES = 15 * 1024 * 1024  # 15 MB

ALLOWED_AUDIO_MIME_TYPES = frozenset(
    {
        "audio/webm",
        "audio/mp4",
        "audio/m4a",
        "audio/x-m4a",
        "audio/mpeg",
        "audio/mp3",
        "audio/ogg",
        "audio/wav",
        "audio/x-wav",
        "audio/aac",
        "audio/flac",
        "video/webm",
    }
)

UI_ENTITY_TYPES = frozenset(
    {
        "proprietorship",
        "partnership",
        "llp",
        "private_limited",
        "public_limited",
        "trust_or_society",
        "other",
    }
)

_ENTITY_TYPE_ALIASES = {
    "proprietorship": "proprietorship",
    "sole_proprietorship": "proprietorship",
    "sole proprietor": "proprietorship",
    "opc": "proprietorship",
    "huf": "proprietorship",
    "partnership": "partnership",
    "partnership_firm": "partnership",
    "llp": "llp",
    "limited_liability_partnership": "llp",
    "private_limited": "private_limited",
    "pvt_ltd": "private_limited",
    "pvt ltd": "private_limited",
    "public_limited": "public_limited",
    "trust_or_society": "trust_or_society",
    "trust": "trust_or_society",
    "society": "trust_or_society",
    "cooperative": "trust_or_society",
    "other": "other",
}

UI_FOOD_CATEGORIES = frozenset(item.value for item in FoodCategory)

INDIAN_STATES = (
    "Andhra Pradesh",
    "Assam",
    "Bihar",
    "Chandigarh",
    "Chhattisgarh",
    "Delhi",
    "Goa",
    "Gujarat",
    "Haryana",
    "Himachal Pradesh",
    "Jammu and Kashmir",
    "Jharkhand",
    "Karnataka",
    "Kerala",
    "Madhya Pradesh",
    "Maharashtra",
    "Odisha",
    "Punjab",
    "Rajasthan",
    "Tamil Nadu",
    "Telangana",
    "Uttar Pradesh",
    "Uttarakhand",
    "West Bengal",
)

_STATE_LOOKUP = {state.lower(): state for state in INDIAN_STATES}
_STATE_ALIASES = {
    "new delhi": "Delhi",
    "nct of delhi": "Delhi",
    "tn": "Tamil Nadu",
    "ka": "Karnataka",
    "mh": "Maharashtra",
    "kl": "Kerala",
    "ap": "Andhra Pradesh",
    "ts": "Telangana",
    "up": "Uttar Pradesh",
    "wb": "West Bengal",
    "rj": "Rajasthan",
    "gj": "Gujarat",
    "pb": "Punjab",
    "hr": "Haryana",
    "mp": "Madhya Pradesh",
    "orissa": "Odisha",
}

TURNOVER_BANDS = (
    "Up to ₹12 Lakhs",
    "₹12 Lakhs – ₹20 Crores",
    "Above ₹20 Crores",
)

_FIELD_LABELS = {
    "name": "Business / Brand Name",
    "legalName": "Registered Legal Name",
    "entityType": "Legal Entity Type",
    "foodCategory": "Primary Food Category",
    "foodCategorySummary": "Operational Activity Summary",
    "addressLine1": "Premises Address Line",
    "city": "City",
    "district": "District",
    "state": "State / UT",
    "pincode": "PIN Code",
    "annualTurnoverBand": "Annual Turnover Band",
    "contactEmail": "Compliance Contact Email",
    "contactPhone": "Contact Phone",
}

_REQUIRED_FORM_FIELDS = (
    ("name", "Business / Brand Name"),
    ("addressLine1", "Premises Address Line"),
    ("city", "City"),
    ("district", "District"),
    ("state", "State / UT"),
    ("pincode", "PIN Code"),
)


class _GeminiExtractedFields(BaseModel):
    name: str | None = Field(default=None)
    legal_name: str | None = Field(default=None)
    entity_type: str | None = Field(default=None)
    food_category: str | None = Field(default=None)
    food_category_summary: str | None = Field(default=None)
    address_line1: str | None = Field(default=None)
    city: str | None = Field(default=None)
    district: str | None = Field(default=None)
    state: str | None = Field(default=None)
    pincode: str | None = Field(default=None)
    annual_turnover_band: str | None = Field(default=None)
    contact_email: str | None = Field(default=None)
    contact_phone: str | None = Field(default=None)


class _GeminiVoiceOutput(BaseModel):
    detected_language: str
    detected_language_code: str
    transcript: str
    english_translation: str
    extracted_fields: _GeminiExtractedFields
    follow_up_question_native: str | None = None
    follow_up_question_english: str | None = None
    verification_summary_native: str
    verification_summary_english: str


def normalize_audio_mime_type(content_type: str | None) -> str:
    """Normalize uploaded browser audio Content-Type by stripping codec parameters."""
    if not content_type:
        return "audio/webm"
    base = content_type.split(";", 1)[0].strip().lower()
    if base == "video/webm":
        return "audio/webm"
    return base


def _clean_text(value: str | None) -> str | None:
    if value is None:
        return None
    cleaned = value.strip()
    return cleaned or None


def _normalize_entity_type(value: str | None) -> tuple[str | None, str | None]:
    cleaned = _clean_text(value)
    if cleaned is None:
        return None, None
    key = cleaned.lower().replace("-", "_").replace(" ", "_")
    if key in _ENTITY_TYPE_ALIASES:
        return _ENTITY_TYPE_ALIASES[key], None
    key_spaces = cleaned.lower()
    if key_spaces in _ENTITY_TYPE_ALIASES:
        return _ENTITY_TYPE_ALIASES[key_spaces], None
    if cleaned in UI_ENTITY_TYPES:
        return cleaned, None
    return None, f"Unrecognized legal entity type '{cleaned}'. Please pick from the list."


def _normalize_food_category(value: str | None) -> tuple[str | None, str | None]:
    cleaned = _clean_text(value)
    if cleaned is None:
        return None, None
    key = cleaned.lower().replace("-", "_").replace(" ", "_")
    if key in UI_FOOD_CATEGORIES:
        return key, None
    return None, f"Unrecognized food category '{cleaned}'. Please pick from the list."


def _normalize_state(value: str | None) -> tuple[str | None, str | None]:
    cleaned = _clean_text(value)
    if cleaned is None:
        return None, None
    lowered = cleaned.lower()
    if lowered in _STATE_LOOKUP:
        return _STATE_LOOKUP[lowered], None
    if lowered in _STATE_ALIASES:
        return _STATE_ALIASES[lowered], None
    return None, f"'{cleaned}' did not match a supported Indian State / UT option."


def _normalize_turnover(value: str | None) -> tuple[str | None, str | None]:
    cleaned = _clean_text(value)
    if cleaned is None:
        return None, None
    lowered = cleaned.lower().replace("rs.", "").replace("rs", "").strip()
    if cleaned in TURNOVER_BANDS:
        return cleaned, None
    if "up to" in lowered or "below 12" in lowered or "under 12" in lowered or "12 lakh" in lowered and "20" not in lowered:
        return TURNOVER_BANDS[0], None
    if "20 crore" in lowered and ("above" in lowered or "over" in lowered or "more than" in lowered or ">" in lowered):
        return TURNOVER_BANDS[2], None
    if "12" in lowered and "20" in lowered:
        return TURNOVER_BANDS[1], None
    return None, f"Could not match annual turnover '{cleaned}' to a valid FSSAI slab."


def _normalize_pincode(value: str | None) -> tuple[str | None, str | None]:
    cleaned = _clean_text(value)
    if cleaned is None:
        return None, None
    digits = re.sub(r"\s+", "", cleaned)
    if not PIN_CODE_PATTERN.fullmatch(digits):
        return None, f"PIN code '{cleaned}' must be a valid 6-digit Indian PIN code."
    return digits, None


def _normalize_email(value: str | None) -> tuple[str | None, str | None]:
    cleaned = _clean_text(value)
    if cleaned is None:
        return None, None
    lowered = cleaned.lower().replace(" at ", "@").replace(" dot ", ".")
    if not EMAIL_PATTERN.fullmatch(lowered):
        return None, f"Email '{cleaned}' does not look like a valid email address."
    return lowered, None


def _normalize_phone(value: str | None) -> tuple[str | None, str | None]:
    cleaned = _clean_text(value)
    if cleaned is None:
        return None, None
    normalized = re.sub(r"[\s\-()]+", "", cleaned)
    if not PHONE_PATTERN.fullmatch(normalized):
        return None, f"Phone '{cleaned}' must contain 10 to 15 digits."
    return normalized, None


def _parse_current_draft(current_draft_json: str | None) -> VoiceExtractedBusinessFields:
    if not current_draft_json or not current_draft_json.strip():
        return VoiceExtractedBusinessFields()
    try:
        raw = json.loads(current_draft_json)
    except json.JSONDecodeError as exc:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="current_draft_json must be valid JSON.",
        ) from exc

    if not isinstance(raw, dict):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="current_draft_json must be a JSON object.",
        )

    return VoiceExtractedBusinessFields.model_validate(raw)


def _validate_and_normalize_extracted(
    raw: _GeminiExtractedFields,
) -> tuple[VoiceExtractedBusinessFields, list[VoiceFieldIssue]]:
    issues: list[VoiceFieldIssue] = []

    name = _clean_text(raw.name)
    if name is not None and len(name) < 2:
        issues.append(
            VoiceFieldIssue(
                field="name",
                label=_FIELD_LABELS["name"],
                reason="Business name must be at least 2 characters.",
            )
        )
        name = None

    legal_name = _clean_text(raw.legal_name)
    address_line1 = _clean_text(raw.address_line1)
    if address_line1 is not None and len(address_line1) < 5:
        issues.append(
            VoiceFieldIssue(
                field="addressLine1",
                label=_FIELD_LABELS["addressLine1"],
                reason="Premises street address must be at least 5 characters.",
            )
        )
        address_line1 = None

    city = _clean_text(raw.city)
    district = _clean_text(raw.district)
    summary = _clean_text(raw.food_category_summary)

    entity_type, err = _normalize_entity_type(raw.entity_type)
    if err:
        issues.append(
            VoiceFieldIssue(
                field="entityType", label=_FIELD_LABELS["entityType"], reason=err
            )
        )

    food_category, err = _normalize_food_category(raw.food_category)
    if err:
        issues.append(
            VoiceFieldIssue(
                field="foodCategory", label=_FIELD_LABELS["foodCategory"], reason=err
            )
        )

    state, err = _normalize_state(raw.state)
    if err:
        issues.append(
            VoiceFieldIssue(field="state", label=_FIELD_LABELS["state"], reason=err)
        )

    pincode, err = _normalize_pincode(raw.pincode)
    if err:
        issues.append(
            VoiceFieldIssue(
                field="pincode", label=_FIELD_LABELS["pincode"], reason=err
            )
        )

    turnover, err = _normalize_turnover(raw.annual_turnover_band)
    if err:
        issues.append(
            VoiceFieldIssue(
                field="annualTurnoverBand",
                label=_FIELD_LABELS["annualTurnoverBand"],
                reason=err,
            )
        )

    email, err = _normalize_email(raw.contact_email)
    if err:
        issues.append(
            VoiceFieldIssue(
                field="contactEmail",
                label=_FIELD_LABELS["contactEmail"],
                reason=err,
            )
        )

    phone, err = _normalize_phone(raw.contact_phone)
    if err:
        issues.append(
            VoiceFieldIssue(
                field="contactPhone",
                label=_FIELD_LABELS["contactPhone"],
                reason=err,
            )
        )

    validated = VoiceExtractedBusinessFields(
        name=name,
        legalName=legal_name,
        entityType=entity_type,
        foodCategory=food_category,
        foodCategorySummary=summary,
        addressLine1=address_line1,
        city=city,
        district=district,
        state=state,
        pincode=pincode,
        annualTurnoverBand=turnover,
        contactEmail=email,
        contactPhone=phone,
    )
    return validated, issues


def _merge_draft_with_extracted(
    draft: VoiceExtractedBusinessFields,
    extracted: VoiceExtractedBusinessFields,
) -> VoiceExtractedBusinessFields:
    merged_data = draft.model_dump(by_alias=True)
    extracted_data = extracted.model_dump(by_alias=True)

    for key, value in extracted_data.items():
        if value is not None and (not isinstance(value, str) or value.strip() != ""):
            merged_data[key] = value

    # Mirror legalName to name when user gave brand name and no separate legal name yet.
    if not merged_data.get("legalName") and merged_data.get("name"):
        merged_data["legalName"] = merged_data["name"]

    return VoiceExtractedBusinessFields.model_validate(merged_data)


def _compute_missing_required(
    merged: VoiceExtractedBusinessFields,
) -> list[VoiceMissingField]:
    data = merged.model_dump(by_alias=True)
    missing: list[VoiceMissingField] = []
    for key, label in _REQUIRED_FORM_FIELDS:
        val = data.get(key)
        if val is None or (isinstance(val, str) and not val.strip()):
            missing.append(VoiceMissingField(field=key, label=label))
    return missing


def _build_extraction_prompt(
    *,
    language_hint: str,
    draft: VoiceExtractedBusinessFields,
    text_input: str | None,
) -> str:
    draft_dict = {
        k: v
        for k, v in draft.model_dump(by_alias=True).items()
        if v is not None and (not isinstance(v, str) or v.strip() != "")
    }

    lines = [
        "You are LICENTRA's multilingual voice intake assistant for Indian FSSAI food business registration.",
        "Listen carefully to the audio (or read the native-language text) in ANY language or code-mixed Indian speech",
        "(such as Tamil, Hindi, Telugu, Kannada, Malayalam, Marathi, Bengali, Gujarati, Punjabi, Odia, Urdu, Tanglish, Hinglish, or English).",
        "",
        f"Preferred language hint from user: {language_hint}",
        f"Already filled form fields before this message: {json.dumps(draft_dict, ensure_ascii=False)}",
        "",
        "Instructions:",
        "1. Transcribe what the speaker said in `transcript` using the natural script of their language, and translate accurately into `english_translation`.",
        "2. Set `detected_language` (e.g. 'Tamil', 'Hindi', 'English') and `detected_language_code` (BCP-47 tag like 'ta-IN', 'hi-IN', 'te-IN', 'kn-IN', 'ml-IN', 'mr-IN', 'bn-IN', 'gu-IN', 'pa-IN', 'en-IN').",
        "3. In `extracted_fields`, fill ONLY the fields newly spoken or corrected in THIS input (leave unmentioned fields as null so previous values are preserved):",
        "   - `name`: Brand / shop / business name (in clear English/Latin transliteration or standard business spelling).",
        "   - `legal_name`: Registered legal name if explicitly mentioned; otherwise null.",
        f"   - `entity_type`: Must be one of {sorted(UI_ENTITY_TYPES)}. Map terms like sole owner/individual/shop owner -> 'proprietorship', Pvt Ltd -> 'private_limited', partnership -> 'partnership', LLP -> 'llp', trust/society/cooperative -> 'trust_or_society'.",
        f"   - `food_category`: Must be one of {sorted(UI_FOOD_CATEGORIES)}.",
        "   - `food_category_summary`: Concise English summary of what food activities/products they described.",
        "   - `address_line1`: Street / door no / plot / locality in clean English transliteration.",
        "   - `city`: City or town in standard English spelling.",
        "   - `district`: Administrative district in standard English spelling. If the speaker gave an unambiguous major city in India (e.g. Chennai -> Chennai, Bengaluru -> Bengaluru Urban, Mumbai -> Mumbai, Hyderabad -> Hyderabad) and did not explicitly name a different district, you may fill the standard district.",
        f"   - `state`: Must match one of {list(INDIAN_STATES)} exactly (e.g. Tamil Nadu, Karnataka, Maharashtra).",
        "   - `pincode`: 6-digit Indian PIN code as digits only.",
        f"   - `annual_turnover_band`: Must be one of {list(TURNOVER_BANDS)} (e.g. under 12 lakhs -> 'Up to ₹12 Lakhs'; 12L to 20Cr -> '₹12 Lakhs – ₹20 Crores'; >20Cr -> 'Above ₹20 Crores').",
        "   - `contact_email`: Email address if spoken.",
        "   - `contact_phone`: Phone number if spoken.",
        "4. Check which required fields (name, address_line1, city, district, state, pincode) will still be missing AFTER combining already-filled fields + newly extracted fields.",
        "   - If any required fields are still missing, write a polite short `follow_up_question_native` in the user's mother tongue asking ONLY for those missing fields, plus `follow_up_question_english`.",
        "   - If all required fields are ready, leave follow_up questions null.",
        "5. Write `verification_summary_native` (in the user's mother tongue) and `verification_summary_english` (in English) summarizing the full business application details clearly so the user can verify everything before final submission.",
        "6. Never fabricate contact numbers, street addresses, or PIN codes that were not stated.",
    ]

    if text_input:
        lines.extend(["", f"User native-language message: {text_input}"])

    return "\n".join(lines)


def _extract_parsed_output(response: Any) -> _GeminiVoiceOutput:
    parsed = getattr(response, "parsed", None)
    if isinstance(parsed, _GeminiVoiceOutput):
        return parsed

    raw_text = getattr(response, "text", None)
    if not raw_text:
        raise ValueError("Gemini returned an empty response.")

    return _GeminiVoiceOutput.model_validate_json(raw_text)


def _validate_voice_input(
    audio_bytes: bytes | None,
    audio_mime_type: str | None,
    text_input: str | None,
) -> tuple[str | None, str]:
    cleaned_text = _clean_text(text_input)
    if not audio_bytes and not cleaned_text:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Provide either a voice recording or a message in your language.",
        )

    if audio_bytes is not None:
        if len(audio_bytes) == 0:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="Recorded audio is empty. Please speak and record again.",
            )
        if len(audio_bytes) > MAX_AUDIO_BYTES:
            raise HTTPException(
                status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
                detail="Audio recording exceeds the 15 MB limit.",
            )

    normalized_mime = normalize_audio_mime_type(audio_mime_type)
    if audio_bytes is not None and normalized_mime not in ALLOWED_AUDIO_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail=f"Unsupported audio format '{normalized_mime}'.",
        )

    if not settings.gemini_api_key or not settings.gemini_api_key.strip():
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Voice AI is not configured yet. Add GEMINI_API_KEY in backend/.env and restart the backend server.",
        )

    return cleaned_text, normalized_mime


def _call_gemini_structured(
    contents: list[Any],
    schema_cls: type[BaseModel],
) -> Any:
    try:
        client = genai.Client(
            api_key=settings.gemini_api_key.strip(),
            http_options=types.HttpOptions(
                timeout=25000,
                retry_options=types.HttpRetryOptions(attempts=2),
            ),
        )
        candidate_models = [settings.gemini_model]
        if (
            settings.gemini_fallback_model
            and settings.gemini_fallback_model != settings.gemini_model
        ):
            candidate_models.append(settings.gemini_fallback_model)

        response = None
        last_api_error: genai_errors.APIError | None = None
        for idx, model_name in enumerate(candidate_models):
            try:
                response = client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=types.GenerateContentConfig(
                        temperature=0.1,
                        response_mime_type="application/json",
                        response_schema=schema_cls,
                    ),
                )
                break
            except genai_errors.APIError as exc:
                last_api_error = exc
                if exc.code in (429, 500, 503, 504) and idx + 1 < len(candidate_models):
                    logger.warning(
                        "Gemini model %s returned %s; retrying with %s",
                        model_name,
                        exc.code,
                        candidate_models[idx + 1],
                    )
                    continue
                raise

        if response is None and last_api_error is not None:
            raise last_api_error

        parsed = getattr(response, "parsed", None)
        if isinstance(parsed, schema_cls):
            return parsed
        raw_text = getattr(response, "text", None)
        if not raw_text:
            raise ValueError("Gemini returned an empty response.")
        return schema_cls.model_validate_json(raw_text)
    except genai_errors.APIError as exc:
        logger.warning("Gemini API error during voice intake (code=%s)", exc.code)
        if exc.code in (401, 403):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Voice AI credentials were rejected. Verify GEMINI_API_KEY in backend/.env.",
            ) from exc
        if exc.code == 429:
            raise HTTPException(
                status_code=status.HTTP_429_TOO_MANY_REQUESTS,
                detail="Voice AI rate limit reached. Please wait a moment and try again.",
            ) from exc
        if exc.code == 503:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Voice AI is temporarily busy due to high demand. Please try again in a few seconds.",
            ) from exc
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Voice AI service failed to process the recording. Please try again.",
        ) from exc
    except Exception as exc:
        logger.exception("Unexpected error during Gemini voice extraction")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Could not extract details from that recording. Please speak clearly and try again.",
        ) from exc


def extract_business_from_voice(
    auth: AuthContext,
    *,
    audio_bytes: bytes | None,
    audio_mime_type: str | None,
    text_input: str | None,
    language_hint: str | None,
    current_draft_json: str | None,
) -> VoiceBusinessIntakeResponse:
    """Transcribe multilingual audio/text with Gemini and merge validated business fields."""
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    cleaned_text, normalized_mime = _validate_voice_input(
        audio_bytes, audio_mime_type, text_input
    )

    draft = _parse_current_draft(current_draft_json)
    prompt = _build_extraction_prompt(
        language_hint=_clean_text(language_hint) or "auto",
        draft=draft,
        text_input=cleaned_text,
    )

    contents: list[Any] = [prompt]
    if audio_bytes is not None:
        contents.append(
            types.Part.from_bytes(data=audio_bytes, mime_type=normalized_mime)
        )

    raw_output: _GeminiVoiceOutput = _call_gemini_structured(
        contents, _GeminiVoiceOutput
    )

    extracted, issues = _validate_and_normalize_extracted(raw_output.extracted_fields)
    merged = _merge_draft_with_extracted(draft, extracted)
    missing = _compute_missing_required(merged)
    ready = len(missing) == 0 and len(issues) == 0

    follow_up_native = _clean_text(raw_output.follow_up_question_native)
    follow_up_english = _clean_text(raw_output.follow_up_question_english)
    if missing and not follow_up_english:
        labels = ", ".join(item.label for item in missing)
        follow_up_english = f"Please tell me your {labels}."
        if not follow_up_native:
            follow_up_native = follow_up_english

    return VoiceBusinessIntakeResponse(
        detectedLanguage=_clean_text(raw_output.detected_language) or "Detected Language",
        detectedLanguageCode=_clean_text(raw_output.detected_language_code) or "en-IN",
        transcript=_clean_text(raw_output.transcript) or (cleaned_text or ""),
        englishTranslation=_clean_text(raw_output.english_translation) or "",
        extractedFields=extracted,
        mergedFields=merged,
        missingRequiredFields=missing,
        fieldIssues=issues,
        followUpQuestionNative=follow_up_native if missing else None,
        followUpQuestionEnglish=follow_up_english if missing else None,
        verificationSummaryNative=(
            _clean_text(raw_output.verification_summary_native)
            or _clean_text(raw_output.verification_summary_english)
            or "Please review all extracted details carefully before submitting."
        ),
        verificationSummaryEnglish=(
            _clean_text(raw_output.verification_summary_english)
            or "Please review all extracted details carefully before submitting."
        ),
        readyForVerification=ready,
    )


class _GeminiAssessmentAnswers(BaseModel):
    kob_role: str | None = None
    premises_scope: str | None = None
    special_central_triggers: list[str] | None = None
    annual_turnover_exact_band: str | None = None
    production_capacity_band: str | None = None
    premises_ownership: str | None = None
    food_safety_plan_status: str | None = None
    signatory_kyc_ready: str | None = None


class _GeminiAssessmentOutput(BaseModel):
    detected_language: str
    detected_language_code: str
    transcript: str
    english_translation: str
    extracted_answers: _GeminiAssessmentAnswers
    follow_up_question_native: str | None = None
    follow_up_question_english: str | None = None
    verification_summary_native: str
    verification_summary_english: str


def extract_assessment_from_voice(
    auth: AuthContext,
    *,
    assessment_id: UUID,
    audio_bytes: bytes | None,
    audio_mime_type: str | None,
    text_input: str | None,
    language_hint: str | None,
    current_answers_json: str | None,
) -> VoiceAssessmentIntakeResponse:
    """Transcribe mother-tongue audio/text and populate FSSAI assessment answers for verification."""
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)
    assessment, business = _get_owned_assessment(
        service_client, auth.user_id, str(assessment_id)
    )
    cleaned_text, normalized_mime = _validate_voice_input(
        audio_bytes, audio_mime_type, text_input
    )

    current_answers: dict[str, Any] = {}
    if current_answers_json and current_answers_json.strip():
        try:
            parsed_draft = json.loads(current_answers_json)
            if isinstance(parsed_draft, dict):
                current_answers = parsed_draft
        except json.JSONDecodeError as exc:
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail="current_answers_json must be valid JSON.",
            ) from exc

    questions = _load_questions_for_version(
        service_client,
        assessment.get("questionnaire_version", DEFAULT_QUESTIONNAIRE_VERSION),
    )

    catalog_desc = [
        {
            "question_id": q["question_id"],
            "prompt": q["prompt"],
            "input_type": q["input_type"],
            "options": [opt.get("value") for opt in (q.get("options") or [])],
        }
        for q in questions
    ]

    prompt_lines = [
        "You are LICENTRA's multilingual voice intake assistant for the FSSAI eligibility assessment.",
        f"Business context: {business.get('name')} ({business.get('legal_structure')}, category={business.get('food_category')}, turnover={business.get('annual_turnover_band')}).",
        f"Preferred language hint: {_clean_text(language_hint) or 'auto'}",
        f"Already answered questions: {json.dumps(current_answers, ensure_ascii=False)}",
        f"Questionnaire catalog & allowed option codes: {json.dumps(catalog_desc, ensure_ascii=False)}",
        "",
        "Instructions:",
        "1. Listen to the audio (or read text) in ANY language or Indian code-mixed speech and transcribe + translate.",
        "2. Map any newly stated facts into exact option codes in `extracted_answers` (leave unmentioned fields null).",
        "   - Use 'none' for `special_central_triggers` if user states no import/export/ecommerce/central premise.",
        "   - Use 'not_applicable' for `production_capacity_band` if not a manufacturer or dairy unit.",
        "3. Check which required questions remain unanswered after combining already answered + newly extracted.",
        "4. If any remain, write `follow_up_question_native` in the user's mother tongue asking ONLY for the missing answers (including mentioning what documents are needed next).",
        "5. Write `verification_summary_native` and `verification_summary_english` summarizing all answers cleanly so the user can verify before submission.",
    ]
    if cleaned_text:
        prompt_lines.extend(["", f"User native message: {cleaned_text}"])

    contents: list[Any] = ["\n".join(prompt_lines)]
    if audio_bytes is not None:
        contents.append(
            types.Part.from_bytes(data=audio_bytes, mime_type=normalized_mime)
        )

    raw_output: _GeminiAssessmentOutput = _call_gemini_structured(
        contents, _GeminiAssessmentOutput
    )

    question_map = {q["question_id"]: q for q in questions}
    merged_answers = dict(current_answers)
    extracted_dict = raw_output.extracted_answers.model_dump()

    for qid, val in extracted_dict.items():
        if val is None or qid not in question_map:
            continue
        q = question_map[qid]
        allowed_opts = {opt["value"] for opt in (q.get("options") or [])}
        if q["input_type"] == "single_select" and isinstance(val, str):
            if val in allowed_opts:
                merged_answers[qid] = val
        elif q["input_type"] == "multi_select" and isinstance(val, list):
            valid_items = [item for item in val if isinstance(item, str) and item in allowed_opts]
            if valid_items:
                merged_answers[qid] = valid_items

    missing_ids: list[str] = []
    for q in questions:
        if not q.get("required", True):
            continue
        qid = q["question_id"]
        val = merged_answers.get(qid)
        if not val or (isinstance(val, list) and len(val) == 0):
            missing_ids.append(qid)

    return VoiceAssessmentIntakeResponse(
        detectedLanguage=_clean_text(raw_output.detected_language) or "Detected Language",
        detectedLanguageCode=_clean_text(raw_output.detected_language_code) or "en-IN",
        transcript=_clean_text(raw_output.transcript) or (cleaned_text or ""),
        englishTranslation=_clean_text(raw_output.english_translation) or "",
        mergedAnswers=merged_answers,
        missingQuestionIds=missing_ids,
        followUpQuestionNative=_clean_text(raw_output.follow_up_question_native) if missing_ids else None,
        followUpQuestionEnglish=_clean_text(raw_output.follow_up_question_english) if missing_ids else None,
        verificationSummaryNative=(
            _clean_text(raw_output.verification_summary_native)
            or _clean_text(raw_output.verification_summary_english)
            or "Please verify all assessment answers before submitting."
        ),
        verificationSummaryEnglish=(
            _clean_text(raw_output.verification_summary_english)
            or "Please verify all assessment answers before submitting."
        ),
        readyForVerification=len(missing_ids) == 0,
    )
