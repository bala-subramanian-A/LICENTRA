from pydantic import BaseModel, ConfigDict, Field


class VoiceExtractedBusinessFields(BaseModel):
    """Structured business profile fields extracted from speech or native-language text."""

    model_config = ConfigDict(populate_by_name=True, extra="ignore")

    name: str | None = None
    legal_name: str | None = Field(default=None, alias="legalName")
    entity_type: str | None = Field(default=None, alias="entityType")
    food_category: str | None = Field(default=None, alias="foodCategory")
    food_category_summary: str | None = Field(default=None, alias="foodCategorySummary")
    address_line1: str | None = Field(default=None, alias="addressLine1")
    city: str | None = None
    district: str | None = None
    state: str | None = None
    pincode: str | None = None
    annual_turnover_band: str | None = Field(default=None, alias="annualTurnoverBand")
    contact_email: str | None = Field(default=None, alias="contactEmail")
    contact_phone: str | None = Field(default=None, alias="contactPhone")


class VoiceMissingField(BaseModel):
    """Describes a mandatory business field still missing after voice extraction."""

    model_config = ConfigDict(populate_by_name=True)

    field: str
    label: str


class VoiceFieldIssue(BaseModel):
    """Describes an extracted value that failed format or enum validation."""

    model_config = ConfigDict(populate_by_name=True)

    field: str
    label: str
    reason: str


class VoiceBusinessIntakeResponse(BaseModel):
    """Response returned after AI transcribes and extracts business application fields."""

    model_config = ConfigDict(populate_by_name=True)

    detected_language: str = Field(..., alias="detectedLanguage")
    detected_language_code: str = Field(..., alias="detectedLanguageCode")
    transcript: str
    english_translation: str = Field(..., alias="englishTranslation")
    extracted_fields: VoiceExtractedBusinessFields = Field(
        ..., alias="extractedFields"
    )
    merged_fields: VoiceExtractedBusinessFields = Field(..., alias="mergedFields")
    missing_required_fields: list[VoiceMissingField] = Field(
        default_factory=list, alias="missingRequiredFields"
    )
    field_issues: list[VoiceFieldIssue] = Field(
        default_factory=list, alias="fieldIssues"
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
