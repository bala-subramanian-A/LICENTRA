from datetime import datetime
from enum import Enum
import re
from uuid import UUID

from pydantic import (
    AliasChoices,
    BaseModel,
    ConfigDict,
    Field,
    field_validator,
    model_validator,
)

PIN_CODE_PATTERN = re.compile(r"^[1-9][0-9]{5}$")
EMAIL_PATTERN = re.compile(r"^[^@\s]+@[^@\s]+\.[^@\s]+$")
PHONE_PATTERN = re.compile(r"^\+?[0-9]{10,15}$")


class LegalStructure(str, Enum):
    """Supported legal entity types."""

    PROPRIETORSHIP = "proprietorship"
    PARTNERSHIP = "partnership"
    LLP = "llp"
    PRIVATE_LIMITED = "private_limited"
    PUBLIC_LIMITED = "public_limited"
    OPC = "opc"
    HUF = "huf"
    COOPERATIVE = "cooperative"
    TRUST = "trust"
    SOCIETY = "society"
    TRUST_OR_SOCIETY = "trust_or_society"
    OTHER = "other"


class FoodCategory(str, Enum):
    """Approved business food categories."""

    CLOUD_KITCHEN = "cloud_kitchen"
    RESTAURANT_CAFE = "restaurant_cafe"
    BAKERY_CONFECTIONERY = "bakery_confectionery"
    DAIRY_PROCESSING = "dairy_processing"
    PACKAGED_FOODS_MANUFACTURING = "packaged_foods_manufacturing"
    WHOLESALE_DISTRIBUTION = "wholesale_distribution"
    RETAIL_GROCERY = "retail_grocery"
    CATERING_EVENTS = "catering_events"


class BusinessStatus(str, Enum):
    """Lifecycle states of a business record."""

    DRAFT = "draft"
    ACTIVE = "active"
    ARCHIVED = "archived"


def _strip_required_text(value: str, field_label: str) -> str:
    if not isinstance(value, str):
        raise ValueError(f"{field_label} must be a string.")
    cleaned = value.strip()
    if not cleaned:
        raise ValueError(f"{field_label} must not be empty.")
    return cleaned


def _strip_optional_text(value: str | None) -> str | None:
    if value is None:
        return None
    if not isinstance(value, str):
        raise ValueError("Value must be a string.")
    cleaned = value.strip()
    return cleaned or None


def _validate_pin_code(value: str) -> str:
    cleaned = _strip_required_text(value, "pincode")
    if not PIN_CODE_PATTERN.fullmatch(cleaned):
        raise ValueError("pincode must be a valid 6-digit Indian PIN code.")
    return cleaned


def _validate_email(value: str | None) -> str | None:
    cleaned = _strip_optional_text(value)
    if cleaned is None:
        return None
    lowered = cleaned.lower()
    if not EMAIL_PATTERN.fullmatch(lowered):
        raise ValueError("contactEmail must be a valid email address.")
    return lowered


def _validate_phone(value: str | None) -> str | None:
    cleaned = _strip_optional_text(value)
    if cleaned is None:
        return None
    normalized = re.sub(r"[\s\-()]+", "", cleaned)
    if not PHONE_PATTERN.fullmatch(normalized):
        raise ValueError("contactPhone must contain 10 to 15 digits (optional leading +).")
    return normalized


class BusinessCreate(BaseModel):
    """Payload to register a new business for the authenticated user."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    name: str = Field(..., max_length=200)
    legal_name: str | None = Field(
        default=None,
        max_length=200,
        validation_alias=AliasChoices("legalName", "legal_name"),
    )
    legal_structure: LegalStructure = Field(
        ...,
        validation_alias=AliasChoices("entityType", "legal_structure"),
    )
    food_category: FoodCategory = Field(
        ...,
        validation_alias=AliasChoices("foodCategory", "food_category"),
    )
    food_category_summary: str | None = Field(
        default=None,
        max_length=500,
        validation_alias=AliasChoices("foodCategorySummary", "food_category_summary"),
    )
    address_line1: str = Field(
        ...,
        max_length=300,
        validation_alias=AliasChoices("addressLine1", "address_line1"),
    )
    address_line2: str | None = Field(
        default=None,
        max_length=300,
        validation_alias=AliasChoices("addressLine2", "address_line2"),
    )
    city: str | None = Field(default=None, max_length=120)
    district: str = Field(..., max_length=120)
    state: str = Field(..., max_length=120)
    pin_code: str = Field(
        ...,
        validation_alias=AliasChoices("pincode", "pin_code"),
    )
    annual_turnover_band: str = Field(
        ...,
        max_length=100,
        validation_alias=AliasChoices("annualTurnoverBand", "annual_turnover_band"),
    )
    contact_email: str | None = Field(
        default=None,
        max_length=254,
        validation_alias=AliasChoices("contactEmail", "contact_email"),
    )
    contact_phone: str | None = Field(
        default=None,
        max_length=25,
        validation_alias=AliasChoices("contactPhone", "contact_phone"),
    )

    @field_validator(
        "name",
        "address_line1",
        "district",
        "state",
        "annual_turnover_band",
    )
    @classmethod
    def validate_non_empty_strings(cls, value: str, info) -> str:
        return _strip_required_text(value, info.field_name)

    @field_validator("legal_name", "food_category_summary", "address_line2", "city")
    @classmethod
    def validate_optional_strings(cls, value: str | None) -> str | None:
        return _strip_optional_text(value)

    @field_validator("pin_code")
    @classmethod
    def validate_pin(cls, value: str) -> str:
        return _validate_pin_code(value)

    @field_validator("contact_email")
    @classmethod
    def validate_contact_email(cls, value: str | None) -> str | None:
        return _validate_email(value)

    @field_validator("contact_phone")
    @classmethod
    def validate_contact_phone(cls, value: str | None) -> str | None:
        return _validate_phone(value)

    @model_validator(mode="after")
    def default_legal_name_to_name(self) -> "BusinessCreate":
        if not self.legal_name:
            self.legal_name = self.name
        return self


class BusinessUpdate(BaseModel):
    """Partial update payload for permitted business profile fields."""

    model_config = ConfigDict(extra="forbid", populate_by_name=True)

    name: str | None = Field(default=None, max_length=200)
    legal_name: str | None = Field(
        default=None,
        max_length=200,
        validation_alias=AliasChoices("legalName", "legal_name"),
    )
    legal_structure: LegalStructure | None = Field(
        default=None,
        validation_alias=AliasChoices("entityType", "legal_structure"),
    )
    food_category: FoodCategory | None = Field(
        default=None,
        validation_alias=AliasChoices("foodCategory", "food_category"),
    )
    food_category_summary: str | None = Field(
        default=None,
        max_length=500,
        validation_alias=AliasChoices("foodCategorySummary", "food_category_summary"),
    )
    address_line1: str | None = Field(
        default=None,
        max_length=300,
        validation_alias=AliasChoices("addressLine1", "address_line1"),
    )
    address_line2: str | None = Field(
        default=None,
        max_length=300,
        validation_alias=AliasChoices("addressLine2", "address_line2"),
    )
    city: str | None = Field(default=None, max_length=120)
    district: str | None = Field(default=None, max_length=120)
    state: str | None = Field(default=None, max_length=120)
    pin_code: str | None = Field(
        default=None,
        validation_alias=AliasChoices("pincode", "pin_code"),
    )
    annual_turnover_band: str | None = Field(
        default=None,
        max_length=100,
        validation_alias=AliasChoices("annualTurnoverBand", "annual_turnover_band"),
    )
    contact_email: str | None = Field(
        default=None,
        max_length=254,
        validation_alias=AliasChoices("contactEmail", "contact_email"),
    )
    contact_phone: str | None = Field(
        default=None,
        max_length=25,
        validation_alias=AliasChoices("contactPhone", "contact_phone"),
    )

    @field_validator("name", "address_line1", "district", "state")
    @classmethod
    def validate_optional_non_nullable_strings(
        cls, value: str | None, info
    ) -> str | None:
        if value is None:
            return None
        return _strip_required_text(value, info.field_name)

    @field_validator(
        "legal_name",
        "food_category_summary",
        "address_line2",
        "city",
        "annual_turnover_band",
    )
    @classmethod
    def validate_optional_nullable_strings(cls, value: str | None) -> str | None:
        return _strip_optional_text(value)

    @field_validator("pin_code")
    @classmethod
    def validate_pin(cls, value: str | None) -> str | None:
        if value is None:
            return None
        return _validate_pin_code(value)

    @field_validator("contact_email")
    @classmethod
    def validate_contact_email(cls, value: str | None) -> str | None:
        return _validate_email(value)

    @field_validator("contact_phone")
    @classmethod
    def validate_contact_phone(cls, value: str | None) -> str | None:
        return _validate_phone(value)

    @model_validator(mode="after")
    def validate_patch_payload(self) -> "BusinessUpdate":
        if not self.model_fields_set:
            raise ValueError("At least one updatable business field must be provided.")

        non_nullable_fields = {
            "name",
            "legal_structure",
            "address_line1",
            "district",
            "state",
            "pin_code",
        }
        for field_name in self.model_fields_set & non_nullable_fields:
            if getattr(self, field_name) is None:
                raise ValueError(f"{field_name} cannot be null.")

        return self


class BusinessResponse(BaseModel):
    """Serialized business representation returned to the frontend."""

    model_config = ConfigDict(populate_by_name=True)

    id: UUID
    name: str
    legal_name: str | None = Field(default=None, serialization_alias="legalName")
    legal_structure: LegalStructure = Field(..., serialization_alias="entityType")
    food_category: FoodCategory | None = Field(
        default=None,
        serialization_alias="foodCategory",
    )
    food_category_summary: str | None = Field(
        default=None,
        serialization_alias="foodCategorySummary",
    )
    address_line1: str = Field(..., serialization_alias="addressLine1")
    address_line2: str | None = Field(
        default=None,
        serialization_alias="addressLine2",
    )
    city: str | None = None
    district: str
    state: str
    pin_code: str = Field(..., serialization_alias="pincode")
    annual_turnover_band: str | None = Field(
        default=None,
        serialization_alias="annualTurnoverBand",
    )
    contact_email: str | None = Field(
        default=None,
        serialization_alias="contactEmail",
    )
    contact_phone: str | None = Field(
        default=None,
        serialization_alias="contactPhone",
    )
    status: BusinessStatus
    created_at: datetime = Field(..., serialization_alias="createdAt")
    updated_at: datetime = Field(..., serialization_alias="updatedAt")
