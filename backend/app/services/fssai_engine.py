from dataclasses import dataclass
from typing import Any


ADVISORY_DISCLAIMER = (
    "Provisional regulatory classification and preparation packet only; "
    "does not constitute or guarantee FSSAI registration or license approval. "
    "Final filing must be verified and submitted on the official FoSCoS portal."
)

TIER_LABELS = {
    "basic_registration": "Basic FSSAI Registration (Form A)",
    "state_license": "State FSSAI License (Form B)",
    "central_license": "Central FSSAI License (Form B)",
    "manual_review_required": "Manual Regulatory Review Required",
    "insufficient_data": "Insufficient Data",
}

_KOB_LABELS = {
    "food_services": "Food Services (Cloud Kitchen / Restaurant / Catering)",
    "manufacturer_processor": "Manufacturer / Processor / Bakery / Repacker",
    "dairy_processing": "Dairy Units / Milk Chilling & Processing",
    "wholesale_storage": "Wholesaler / Distributor / Cold Storage / Transporter",
    "retail_trade": "Retailer / Grocery Store",
}

_TURNOVER_LABELS = {
    "up_to_12_lakhs": "Up to ₹12 Lakhs per year",
    "12_lakhs_to_20_crores": "₹12 Lakhs to ₹20 Crores per year",
    "above_20_crores": "Above ₹20 Crores per year",
}

_CAPACITY_LABELS = {
    "not_applicable": "Not applicable (Food service / retail / wholesale)",
    "up_to_100_kg_l": "Up to 100 kg/L per day",
    "101_to_2000_kg_l": "101 kg/L to 2,000 kg/L per day",
    "above_2000_kg_l": "Above 2,000 kg/L per day",
    "milk_up_to_500_lpd": "Dairy up to 500 litres/day",
    "milk_501_to_50000_lpd": "Dairy 501 to 50,000 litres/day",
    "milk_above_50000_lpd": "Dairy above 50,000 litres/day",
}

_TENURE_LABELS = {
    "owned": "Owned Premise",
    "rented_or_leased": "Rented / Leased Premise",
    "shared_or_noc": "Family / Co-Working / NOC Premise",
}


@dataclass(frozen=True)
class ChecklistDocumentSpec:
    rule_code: str
    document_id: str
    document_title: str
    category: str
    applicability_status: str
    reason: str


@dataclass(frozen=True)
class DeterministicFssaiEvaluation:
    result_classification: str
    tier_title: str
    form_type: str
    form_title: str
    summary: str
    rationale_points: list[str]
    next_steps: list[str]
    checklist_specs: list[ChecklistDocumentSpec]
    business_facts_snapshot: dict[str, Any]
    deterministic_trace: dict[str, Any]
    packet_payload: dict[str, Any]


def _as_str(value: Any, default: str = "") -> str:
    if isinstance(value, str):
        return value.strip() or default
    return default


def _as_list(value: Any) -> list[str]:
    if isinstance(value, list):
        return [str(v).strip() for v in value if isinstance(v, str) and v.strip()]
    if isinstance(value, str) and value.strip():
        return [value.strip()]
    return []


def evaluate_fssai_assessment(
    business: dict[str, Any],
    answers: dict[str, Any],
) -> DeterministicFssaiEvaluation:
    """Deterministically evaluate FSSAI license tier, required documents, and Form A/B fields."""
    kob = _as_str(answers.get("kob_role"), "food_services")
    scope = _as_str(answers.get("premises_scope"), "single_state")
    triggers = [t for t in _as_list(answers.get("special_central_triggers")) if t != "none"]
    turnover = _as_str(answers.get("annual_turnover_exact_band"), "up_to_12_lakhs")
    capacity = _as_str(answers.get("production_capacity_band"), "not_applicable")
    ownership = _as_str(answers.get("premises_ownership"), "rented_or_leased")
    fsms_status = _as_str(answers.get("food_safety_plan_status"), "need_template")
    kyc_status = _as_str(answers.get("signatory_kyc_ready"), "yes_ready")

    central_reasons: list[str] = []
    state_reasons: list[str] = []
    basic_reasons: list[str] = []

    if turnover == "above_20_crores":
        central_reasons.append("Annual turnover exceeds ₹20 Crores.")
    if scope == "multi_state":
        central_reasons.append("Operations span multiple Indian States / Union Territories.")
    if "importer" in triggers:
        central_reasons.append("Business imports food products or ingredients into India.")
    if "exporter" in triggers:
        central_reasons.append("Business exports food products / operates as 100% EOU.")
    if "ecommerce_operator" in triggers:
        central_reasons.append("Business operates an e-commerce food platform / nationwide marketplace.")
    if "central_govt_premises" in triggers:
        central_reasons.append("Premise is located inside Central Government / Airport / Seaport / Railway property.")
    if capacity == "above_2000_kg_l":
        central_reasons.append("Daily manufacturing capacity exceeds 2 MT (2,000 kg/L) per day.")
    if capacity == "milk_above_50000_lpd":
        central_reasons.append("Daily dairy handling exceeds 50,000 litres per day.")

    if not central_reasons:
        if turnover == "12_lakhs_to_20_crores":
            state_reasons.append("Single-state annual turnover is between ₹12 Lakhs and ₹20 Crores.")
        if capacity == "101_to_2000_kg_l":
            state_reasons.append("Daily manufacturing capacity is between 101 kg/L and 2,000 kg/L.")
        if capacity == "milk_501_to_50000_lpd":
            state_reasons.append("Daily dairy handling capacity is between 501 and 50,000 litres/day.")

    if central_reasons:
        classification = "central_license"
        form_type = "form_b"
        form_title = "FSSAI Form B — Application for Central License"
        rationale_points = central_reasons
        summary = (
            f"{business.get('name', 'This food business')} requires a Central FSSAI License (Form B) "
            "based on statutory Central licensing triggers."
        )
    elif state_reasons:
        classification = "state_license"
        form_type = "form_b"
        form_title = "FSSAI Form B — Application for State License"
        rationale_points = state_reasons
        summary = (
            f"{business.get('name', 'This food business')} requires a State FSSAI License (Form B) "
            "for single-state operations within State turnover/capacity thresholds."
        )
    else:
        classification = "basic_registration"
        form_type = "form_a"
        form_title = "FSSAI Form A — Application for Registration of Petty Food Business"
        basic_reasons = [
            "Annual turnover is up to ₹12 Lakhs.",
            "Operations are within a single State / UT with no Central triggers.",
            "Installed production/dairy capacity is within petty food business limits.",
        ]
        rationale_points = basic_reasons
        summary = (
            f"{business.get('name', 'This food business')} qualifies for Basic FSSAI Registration (Form A) "
            "subject to document verification."
        )

    tier_title = TIER_LABELS[classification]
    entity_type = _as_str(business.get("legal_structure"), "proprietorship")
    is_non_proprietorship = entity_type != "proprietorship"
    needs_rent_noc = ownership in ("rented_or_leased", "shared_or_noc")
    is_license_tier = classification in ("state_license", "central_license")
    is_manufacturing = kob in ("manufacturer_processor", "dairy_processing")
    needs_iec = ("importer" in triggers) or ("exporter" in triggers)

    checklist_specs = [
        ChecklistDocumentSpec(
            rule_code="FSSAI_DOC_ID_PHOTO",
            document_id="doc_identity_photo",
            document_title="Applicant Passport Photo & Photo ID (PAN / Aadhaar / Voter ID)",
            category="Identity & KYC",
            applicability_status="applicable",
            reason=(
                "Mandatory KYC and recent passport photograph of the proprietor / authorized signatory."
                if kyc_status == "yes_ready"
                else "Mandatory KYC and photo ID required before Form A / Form B upload (marked as gathering)."
            ),
        ),
        ChecklistDocumentSpec(
            rule_code="FSSAI_DOC_PREMISES_PROOF",
            document_id="doc_premises_proof",
            document_title="Proof of Possession of Premise (Electricity / Water Bill / Sale Deed)",
            category="Premises Proof",
            applicability_status="applicable",
            reason="Mandatory address proof confirming the registered food business premise.",
        ),
        ChecklistDocumentSpec(
            rule_code="FSSAI_DOC_RENT_NOC",
            document_id="doc_rent_noc",
            document_title="Valid Rental / Lease Agreement & Signed Landlord NOC",
            category="Premises Proof",
            applicability_status="applicable" if needs_rent_noc else "inapplicable",
            reason=(
                "Premise is rented/leased/NOC-held; valid agreement and owner NOC are mandatory."
                if needs_rent_noc
                else "Owned premise selected; rental agreement and landlord NOC are not applicable."
            ),
        ),
        ChecklistDocumentSpec(
            rule_code="FSSAI_DOC_ENTITY_REG",
            document_id="doc_entity_incorporation",
            document_title="Entity Constitution Certificate (COI / Partnership Deed / LLP / Society) & Board Resolution",
            category="Entity & Governance",
            applicability_status="applicable" if is_non_proprietorship else "inapplicable",
            reason=(
                f"Legal structure is '{entity_type}'; constitution proof and signatory authorization are mandatory."
                if is_non_proprietorship
                else "Sole proprietorship does not require company incorporation documents."
            ),
        ),
        ChecklistDocumentSpec(
            rule_code="FSSAI_DOC_FSMS_FOSTAC",
            document_id="doc_fsms_declaration",
            document_title="FSMS Hygiene Declaration / Plan & Form IX Nomination",
            category="Food Safety & Hygiene",
            applicability_status="applicable" if is_license_tier else "conditional",
            reason=(
                "Mandatory signed FSMS plan and Form IX declaration for State / Central Form B licenses."
                if is_license_tier
                else "Recommended Schedule 4 hygiene declaration for Basic Form A registration."
            ),
        ),
        ChecklistDocumentSpec(
            rule_code="FSSAI_DOC_TECH_MANUFACTURING",
            document_id="doc_layout_water_plan",
            document_title="Premise Blueprint / Layout, Machinery List, Product List & NABL Water Test Report",
            category="Technical & Manufacturing",
            applicability_status="applicable" if (is_license_tier and is_manufacturing) else "inapplicable",
            reason=(
                "Manufacturing/dairy unit requires State/Central license layout plan, equipment list, and water potability report."
                if (is_license_tier and is_manufacturing)
                else "Only required for manufacturing, processing, or dairy units holding a State/Central License."
            ),
        ),
        ChecklistDocumentSpec(
            rule_code="FSSAI_DOC_IEC_IMPORT_EXPORT",
            document_id="doc_ie_code",
            document_title="DGFT Import Export Code (IEC) Certificate",
            category="Trade & Central Triggers",
            applicability_status="applicable" if needs_iec else "inapplicable",
            reason=(
                "Mandatory DGFT IEC certificate for Food Importers / Exporters."
                if needs_iec
                else "Not an importer/exporter; IEC certificate is not required."
            ),
        ),
    ]

    full_address = ", ".join(
        part
        for part in [
            business.get("address_line1"),
            business.get("address_line2"),
            business.get("city"),
            business.get("district"),
            business.get("state"),
            business.get("pin_code"),
        ]
        if part
    )

    form_fields = [
        {
            "key": "application_form",
            "label": "Statutory Form",
            "value": form_title,
            "section": "Licensing Classification",
        },
        {
            "key": "license_tier",
            "label": "Determined FSSAI Tier",
            "value": tier_title,
            "section": "Licensing Classification",
        },
        {
            "key": "applicant_name",
            "label": "Name of Applicant / Brand Name",
            "value": business.get("name") or "",
            "section": "Applicant & Entity",
        },
        {
            "key": "legal_name",
            "label": "Registered Legal Entity Name",
            "value": business.get("legal_name") or business.get("name") or "",
            "section": "Applicant & Entity",
        },
        {
            "key": "legal_structure",
            "label": "Constitution of Business",
            "value": str(entity_type).replace("_", " ").title(),
            "section": "Applicant & Entity",
        },
        {
            "key": "kind_of_business",
            "label": "Kind of Business (FoSCoS)",
            "value": _KOB_LABELS.get(kob, kob),
            "section": "Food Business Details",
        },
        {
            "key": "food_category_summary",
            "label": "Food Products / Operational Summary",
            "value": business.get("food_category_summary") or business.get("food_category") or "",
            "section": "Food Business Details",
        },
        {
            "key": "annual_turnover",
            "label": "Annual Turnover Declaration",
            "value": _TURNOVER_LABELS.get(turnover, turnover),
            "section": "Food Business Details",
        },
        {
            "key": "installed_capacity",
            "label": "Installed Daily Production / Handling Capacity",
            "value": _CAPACITY_LABELS.get(capacity, capacity),
            "section": "Food Business Details",
        },
        {
            "key": "premises_address",
            "label": "Address of Food Business Premise",
            "value": full_address,
            "section": "Premises Details",
        },
        {
            "key": "premises_tenure",
            "label": "Premises Ownership / Possession Type",
            "value": _TENURE_LABELS.get(ownership, ownership),
            "section": "Premises Details",
        },
        {
            "key": "contact_email",
            "label": "Applicant Email (for FoSCoS Login & Alerts)",
            "value": business.get("contact_email") or "Not provided — add in Business Profile",
            "section": "Communication & Declaration",
        },
        {
            "key": "contact_phone",
            "label": "Applicant Mobile (for FoSCoS OTP)",
            "value": business.get("contact_phone") or "Not provided — add in Business Profile",
            "section": "Communication & Declaration",
        },
        {
            "key": "fsms_readiness",
            "label": "FSMS Hygiene Declaration Status",
            "value": "Ready" if fsms_status == "yes_ready" else "Declaration template needed",
            "section": "Communication & Declaration",
        },
    ]

    filing_steps = [
        "Upload all required supporting documents in LICENTRA's Document Readiness Centre.",
        "Review every pre-filled field on this Form A / Form B dossier and tick final verification.",
        "Generate and download your verified Pre-Filled FSSAI Filing Packet PDF.",
        "Log into https://foscos.fssai.gov.in with your applicant mobile/email OTP, copy these verified values into "
        + ("Form A (Registration)" if form_type == "form_a" else "Form B (License)")
        + ", upload the collected document PDFs/images, and complete official fee payment & e-Sign.",
    ]

    next_steps = [
        "Upload the required supporting documents listed in your checklist.",
        "Verify all pre-filled Form A / Form B registration fields below.",
        "Generate your verified Compliance & Pre-Filled FSSAI Application PDF before filing on FoSCoS.",
    ]

    facts_snapshot = {
        "business_id": str(business.get("id")),
        "business_name": business.get("name"),
        "legal_name": business.get("legal_name") or business.get("name"),
        "legal_structure": entity_type,
        "food_category": business.get("food_category"),
        "state": business.get("state"),
        "district": business.get("district"),
        "pin_code": business.get("pin_code"),
        "answers": answers,
    }

    packet_payload = {
        "formType": form_type,
        "formTitle": form_title,
        "tierClassification": classification,
        "fields": form_fields,
        "filingSteps": filing_steps,
        "advisoryDisclaimer": ADVISORY_DISCLAIMER,
    }

    deterministic_trace = {
        "engine": "licentra-fssai-rules-2026.1",
        "result_classification": classification,
        "form_type": form_type,
        "rationale_points": rationale_points,
        "fssai_application_packet": packet_payload,
    }

    return DeterministicFssaiEvaluation(
        result_classification=classification,
        tier_title=tier_title,
        form_type=form_type,
        form_title=form_title,
        summary=summary,
        rationale_points=rationale_points,
        next_steps=next_steps,
        checklist_specs=checklist_specs,
        business_facts_snapshot=facts_snapshot,
        deterministic_trace=deterministic_trace,
        packet_payload=packet_payload,
    )
