from typing import Any, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field


class AssessmentCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="forbid")

    business_id: UUID = Field(..., alias="businessId")
    title: str | None = None


class AssessmentDraftRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="forbid")

    answers: dict[str, str | list[str]]


class AssessmentQuestionOption(BaseModel):
    value: str
    label: str
    description: str | None = None


class AssessmentQuestionResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    section: str
    prompt: str
    help_text: str | None = Field(default=None, alias="helpText")
    input_type: Literal["single_select", "multi_select", "text", "number", "boolean"] = Field(
        ..., alias="inputType"
    )
    required: bool = True
    options: list[AssessmentQuestionOption] | None = None


class AssessmentSummaryResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    business_id: str = Field(..., alias="businessId")
    business_name: str = Field(..., alias="businessName")
    framework: Literal["FSSAI"] = "FSSAI"
    title: str
    status: Literal["draft", "in_progress", "submitted", "completed"]
    recommended_tier_label: str | None = Field(default=None, alias="recommendedTierLabel")
    answers: dict[str, str | list[str]] = Field(default_factory=dict)
    progress_percent: int = Field(..., alias="progressPercent")
    created_at: str = Field(..., alias="createdAt")
    updated_at: str = Field(..., alias="updatedAt")


class FssaiFormFieldItem(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    key: str
    label: str
    value: str
    section: str


class FssaiFormPacketResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    form_type: Literal["form_a", "form_b"] = Field(..., alias="formType")
    form_title: str = Field(..., alias="formTitle")
    tier_classification: str = Field(..., alias="tierClassification")
    verified_by_user: bool = Field(default=False, alias="verifiedByUser")
    verified_at: str | None = Field(default=None, alias="verifiedAt")
    fields: list[FssaiFormFieldItem] = Field(default_factory=list)
    filing_steps: list[str] = Field(default_factory=list, alias="filingSteps")


class AssessmentResultResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    assessment_id: str = Field(..., alias="assessmentId")
    business_id: str = Field(..., alias="businessId")
    business_name: str = Field(..., alias="businessName")
    framework: Literal["FSSAI"] = "FSSAI"
    tier_title: str = Field(..., alias="tierTitle")
    summary: str
    rationale_points: list[str] = Field(default_factory=list, alias="rationalePoints")
    next_steps: list[str] = Field(default_factory=list, alias="nextSteps")
    required_documents: list[str] = Field(default_factory=list, alias="requiredDocuments")
    ai_explanation: str | None = Field(default=None, alias="aiExplanation")
    disclaimer: str
    generated_at: str = Field(..., alias="generatedAt")
    fssai_packet: FssaiFormPacketResponse | None = Field(default=None, alias="fssaiPacket")


class DocumentItemResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    business_id: str = Field(..., alias="businessId")
    business_name: str = Field(..., alias="businessName")
    assessment_id: str | None = Field(default=None, alias="assessmentId")
    checklist_document_id: str | None = Field(default=None, alias="checklistDocumentId")
    title: str
    category: str
    status: Literal["pending", "uploaded", "verified", "needs_attention"]
    file_name: str | None = Field(default=None, alias="fileName")
    file_type: str | None = Field(default=None, alias="fileType")
    file_size_bytes: int | None = Field(default=None, alias="fileSizeBytes")
    notes: str | None = None
    updated_at: str = Field(..., alias="updatedAt")


class DocumentStatusUpdateRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["pending", "uploaded", "verified", "needs_attention"]


class ComplianceReportCreateRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="forbid")

    assessment_id: UUID = Field(..., alias="assessmentId")


class ComplianceReportResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    business_id: str = Field(..., alias="businessId")
    business_name: str = Field(..., alias="businessName")
    assessment_id: str | None = Field(default=None, alias="assessmentId")
    title: str
    summary: str
    highlights: list[str] = Field(default_factory=list)
    action_items: list[str] = Field(default_factory=list, alias="actionItems")
    generated_at: str = Field(..., alias="generatedAt")
    status: Literal["ready", "generating"]
    has_pdf: bool = Field(default=False, alias="hasPdf")


class VoiceAssessmentIntakeResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    detected_language: str = Field(..., alias="detectedLanguage")
    detected_language_code: str = Field(..., alias="detectedLanguageCode")
    transcript: str
    english_translation: str = Field(..., alias="englishTranslation")
    merged_answers: dict[str, Any] = Field(default_factory=dict, alias="mergedAnswers")
    missing_question_ids: list[str] = Field(
        default_factory=list, alias="missingQuestionIds"
    )
    follow_up_question_native: str | None = Field(
        default=None, alias="followUpQuestionNative"
    )
    follow_up_question_english: str | None = Field(
        default=None, alias="followUpQuestionEnglish"
    )
    verification_summary_native: str = Field(..., alias="verificationSummaryNative")
    verification_summary_english: str = Field(..., alias="verificationSummaryEnglish")
    ready_for_verification: bool = Field(..., alias="readyForVerification")


class AssistantHistoryItem(BaseModel):
    model_config = ConfigDict(extra="ignore")

    role: Literal["user", "assistant"]
    content: str


class AssistantMessageRequest(BaseModel):
    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    prompt: str
    business_id: UUID | None = Field(default=None, alias="businessId")
    history: list[AssistantHistoryItem] = Field(default_factory=list)


class AssistantMessageResponse(BaseModel):
    model_config = ConfigDict(populate_by_name=True)

    id: str
    role: Literal["assistant"] = "assistant"
    content: str
    business_context: str | None = Field(default=None, alias="businessContext")
    timestamp: str
