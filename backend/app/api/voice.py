from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, UploadFile, status

from app.core.auth import AuthContext, get_auth_context
from app.schemas.fssai import VoiceAssessmentIntakeResponse
from app.schemas.voice import VoiceBusinessIntakeResponse
from app.services.voice_intake import (
    extract_assessment_from_voice,
    extract_business_from_voice,
)

router = APIRouter(prefix="/api/voice", tags=["voice"])


@router.post(
    "/business-intake",
    response_model=VoiceBusinessIntakeResponse,
    status_code=status.HTTP_200_OK,
)
async def voice_business_intake(
    audio: UploadFile | None = File(default=None),
    text_input: str | None = Form(default=None),
    language_hint: str | None = Form(default="auto"),
    current_draft_json: str | None = Form(default=None),
    auth: AuthContext = Depends(get_auth_context),
) -> VoiceBusinessIntakeResponse:
    """Transcribe mother-tongue audio/text and auto-fill business form fields for user verification."""
    audio_bytes = await audio.read() if audio is not None else None
    audio_mime_type = audio.content_type if audio is not None else None

    return extract_business_from_voice(
        auth,
        audio_bytes=audio_bytes,
        audio_mime_type=audio_mime_type,
        text_input=text_input,
        language_hint=language_hint,
        current_draft_json=current_draft_json,
    )


@router.post(
    "/assessment-intake",
    response_model=VoiceAssessmentIntakeResponse,
    status_code=status.HTTP_200_OK,
)
async def voice_assessment_intake(
    assessment_id: UUID = Form(...),
    audio: UploadFile | None = File(default=None),
    text_input: str | None = Form(default=None),
    language_hint: str | None = Form(default="auto"),
    current_answers_json: str | None = Form(default=None),
    auth: AuthContext = Depends(get_auth_context),
) -> VoiceAssessmentIntakeResponse:
    """Transcribe mother-tongue audio/text and auto-fill FSSAI assessment answers for verification."""
    audio_bytes = await audio.read() if audio is not None else None
    audio_mime_type = audio.content_type if audio is not None else None

    return extract_assessment_from_voice(
        auth,
        assessment_id=assessment_id,
        audio_bytes=audio_bytes,
        audio_mime_type=audio_mime_type,
        text_input=text_input,
        language_hint=language_hint,
        current_answers_json=current_answers_json,
    )
