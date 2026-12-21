import hashlib
import logging
from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from fpdf import FPDF
from postgrest.exceptions import APIError

from app.core.auth import AuthContext
from app.core.supabase import get_supabase_client
from app.schemas.fssai import ComplianceReportResponse
from app.services.assessments import _get_owned_assessment
from app.services.businesses import _require_active_profile
from app.services.fssai_engine import ADVISORY_DISCLAIMER, TIER_LABELS

logger = logging.getLogger(__name__)

REPORT_BUCKET = "compliance-reports"


def _pdf_safe(value: Any) -> str:
    text = str(value or "")
    replacements = {
        "₹": "INR ",
        "—": " - ",
        "–": "-",
        "’": "'",
        "‘": "'",
        "“": '"',
        "”": '"',
        "•": "*",
    }
    for src, dst in replacements.items():
        text = text.replace(src, dst)
    return text.encode("latin-1", "replace").decode("latin-1")


def render_fssai_filing_pdf(
    *,
    business: dict[str, Any],
    assessment: dict[str, Any],
    packet: dict[str, Any],
    checklist_rows: list[dict[str, Any]],
    uploaded_docs: list[dict[str, Any]],
    report_version: int,
) -> bytes:
    """Render a clean pre-filled FSSAI Form A / Form B filing dossier and compliance summary PDF."""
    pdf = FPDF()
    pdf.set_auto_page_break(auto=True, margin=15)
    pdf.add_page()

    classification = assessment.get("result_classification") or "manual_review_required"
    tier_title = TIER_LABELS.get(classification, classification)
    form_title = packet.get("formTitle") or "FSSAI Pre-Filled Registration Packet"
    verified_at = packet.get("verifiedAt") or ""

    # Header
    pdf.set_font("Helvetica", "B", 16)
    pdf.cell(0, 10, _pdf_safe("LICENTRA - FSSAI REGISTRATION PREPARATION PACKET"), ln=True)
    pdf.set_font("Helvetica", "", 10)
    pdf.cell(
        0,
        6,
        _pdf_safe(
            f"Business: {business.get('name', '')} | Packet Version: v{report_version} | Tier: {tier_title}"
        ),
        ln=True,
    )
    if verified_at:
        pdf.cell(0, 6, _pdf_safe(f"Verified by Applicant at: {verified_at}"), ln=True)
    pdf.ln(3)

    # Disclaimer box
    pdf.set_fill_color(245, 247, 250)
    pdf.set_font("Helvetica", "B", 9)
    pdf.multi_cell(0, 5, _pdf_safe(f"LEGAL NOTICE: {ADVISORY_DISCLAIMER}"), border=1, fill=True)
    pdf.ln(4)

    # Section 1: Pre-filled Form A / B fields
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, _pdf_safe(f"1. {form_title}"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    with pdf.table(
        col_widths=(68, 122),
        first_row_as_headings=False,
        line_height=5.5,
        padding=2,
    ) as table:
        for field in packet.get("fields", []):
            row = table.row()
            row.cell(_pdf_safe(field.get("label", "")), style=None)
            row.cell(_pdf_safe(field.get("value", "")) or "-")
    pdf.ln(4)

    # Section 2: Deterministic Regulatory Rationale
    trace = assessment.get("deterministic_trace") or {}
    rationale = trace.get("rationale_points") or []
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, _pdf_safe("2. Deterministic Eligibility Rationale"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    for point in rationale:
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(0, 5, _pdf_safe(f"- {point}"), new_x="LMARGIN", new_y="NEXT")
    if assessment.get("ai_explanation"):
        pdf.ln(2)
        pdf.set_font("Helvetica", "I", 9)
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(
            0,
            5,
            _pdf_safe(f"Guidance Note: {assessment['ai_explanation']}"),
            new_x="LMARGIN",
            new_y="NEXT",
        )
    pdf.ln(4)

    # Section 3: Statutory Document Checklist & Uploaded Proof Verification
    uploaded_by_doc_id = {
        d.get("checklist_document_id"): d
        for d in uploaded_docs
        if d.get("checklist_document_id")
    }
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, _pdf_safe("3. Required Enclosures & Upload Readiness"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    for item in checklist_rows:
        status_label = str(item.get("applicability_status", "")).upper()
        doc_id = item.get("document_id")
        uploaded = uploaded_by_doc_id.get(doc_id)
        upload_note = (
            f"File: {uploaded.get('file_name')} ({uploaded.get('status')})"
            if uploaded and uploaded.get("file_name")
            else "No file uploaded yet"
        )
        pdf.set_font("Helvetica", "B", 9)
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(
            0,
            5,
            _pdf_safe(f"[{status_label}] {item.get('document_title')}"),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        pdf.set_font("Helvetica", "", 8)
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(
            0,
            4,
            _pdf_safe(
                f"Reason: {item.get('reason')} | Clause: {item.get('clause_reference')} | {upload_note}"
            ),
            new_x="LMARGIN",
            new_y="NEXT",
        )
        pdf.ln(1)
    pdf.ln(3)

    # Section 4: FoSCoS Official Filing Steps
    pdf.set_font("Helvetica", "B", 12)
    pdf.cell(0, 8, _pdf_safe("4. FoSCoS Portal Filing Steps"), new_x="LMARGIN", new_y="NEXT")
    pdf.set_font("Helvetica", "", 9)
    for idx, step in enumerate(packet.get("filingSteps", []), start=1):
        pdf.set_x(pdf.l_margin)
        pdf.multi_cell(0, 5, _pdf_safe(f"{idx}. {step}"), new_x="LMARGIN", new_y="NEXT")

    output = pdf.output()
    return bytes(output)


def _to_report_response(
    report: dict[str, Any],
    business: dict[str, Any],
    assessment: dict[str, Any] | None,
) -> ComplianceReportResponse:
    classification = (assessment or {}).get("result_classification")
    tier_title = TIER_LABELS.get(classification, "FSSAI Preparation Packet")
    trace = (assessment or {}).get("deterministic_trace") or {}
    rationale = trace.get("rationale_points") or []

    gen_status = report.get("generation_status")
    ui_status = "ready" if gen_status == "completed" else "generating"

    return ComplianceReportResponse(
        id=str(report["id"]),
        businessId=str(business["id"]),
        businessName=business["name"],
        assessmentId=str(report["assessment_id"]),
        title=f"{business['name']} — Pre-Filled {tier_title} Packet (v{report['report_version']})",
        summary=f"Verified pre-filled FSSAI filing dossier and enclosure verification packet for {business['name']}.",
        highlights=rationale
        or ["Generated from verified business profile and deterministic FSSAI classification."],
        actionItems=[
            "Download the verified Pre-Filled FSSAI Application PDF.",
            "Upload your verified enclosures on https://foscos.fssai.gov.in and complete OTP/fee payment.",
        ],
        generatedAt=report.get("generated_at") or report["created_at"],
        status=ui_status,  # type: ignore[arg-type]
        hasPdf=bool(report.get("storage_path") and gen_status == "completed"),
    )


def list_reports(auth: AuthContext) -> list[ComplianceReportResponse]:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    biz_resp = (
        service_client.table("businesses")
        .select("id, name")
        .eq("owner_id", auth.user_id)
        .execute()
    )
    biz_map = {str(b["id"]): b for b in (biz_resp.data or [])}
    if not biz_map:
        return []

    asm_resp = (
        service_client.table("licensing_assessments")
        .select("*")
        .in_("business_id", list(biz_map.keys()))
        .execute()
    )
    asm_map = {str(a["id"]): a for a in (asm_resp.data or [])}
    if not asm_map:
        return []

    rep_resp = (
        service_client.table("compliance_reports")
        .select("*")
        .in_("assessment_id", list(asm_map.keys()))
        .neq("generation_status", "failed")
        .order("created_at", desc=True)
        .execute()
    )

    items: list[ComplianceReportResponse] = []
    for rep in rep_resp.data or []:
        asm = asm_map.get(str(rep["assessment_id"]))
        biz = biz_map.get(str(asm["business_id"])) if asm else None
        if biz:
            items.append(_to_report_response(rep, biz, asm))
    return items


def generate_report(auth: AuthContext, assessment_id: UUID) -> ComplianceReportResponse:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)
    assessment, business = _get_owned_assessment(
        service_client, auth.user_id, str(assessment_id)
    )
    if assessment["status"] not in ("completed", "superseded"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Complete the licensing assessment before generating the FSSAI filing PDF.",
        )

    packet_resp = (
        service_client.table("fssai_application_packets")
        .select("*")
        .eq("assessment_id", str(assessment_id))
        .limit(1)
        .execute()
    )
    packet_row = (packet_resp.data or [None])[0]
    if not packet_row or not packet_row.get("verified_by_user"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Please review and verify the pre-filled FSSAI Form A / Form B packet on the Results page first.",
        )

    try:
        created_resp = service_client.rpc(
            "create_compliance_report",
            {
                "p_actor_user_id": auth.user_id,
                "p_assessment_id": str(assessment_id),
            },
        ).execute()
    except APIError as exc:
        logger.warning("create_compliance_report failed: %s", getattr(exc, "message", ""))
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Unable to allocate compliance report version.",
        ) from exc

    pending_report = (
        created_resp.data[0]
        if isinstance(created_resp.data, list)
        else created_resp.data
    )
    report_id = str(pending_report["id"])
    report_version = int(pending_report["report_version"])

    try:
        service_client.rpc(
            "mark_compliance_report_generating",
            {
                "p_actor_user_id": auth.user_id,
                "p_report_id": report_id,
            },
        ).execute()

        checklist_resp = (
            service_client.table("document_checklists")
            .select("*")
            .eq("assessment_id", str(assessment_id))
            .execute()
        )
        uploaded_resp = (
            service_client.table("business_documents")
            .select("*")
            .eq("owner_id", auth.user_id)
            .eq("business_id", str(business["id"]))
            .execute()
        )

        packet_payload = {
            **packet_row["packet_payload"],
            "verifiedAt": packet_row.get("verified_at"),
        }
        pdf_bytes = render_fssai_filing_pdf(
            business=business,
            assessment=assessment,
            packet=packet_payload,
            checklist_rows=checklist_resp.data or [],
            uploaded_docs=uploaded_resp.data or [],
            report_version=report_version,
        )
        computed_sha256 = hashlib.sha256(pdf_bytes).hexdigest()

        storage_path = (
            f"{auth.user_id}/{business['id']}/{assessment_id}/"
            f"v{report_version}-{report_id}.pdf"
        )
        service_client.storage.from_(REPORT_BUCKET).upload(
            path=storage_path,
            file=pdf_bytes,
            file_options={"content-type": "application/pdf", "upsert": "false"},
        )

        read_back = service_client.storage.from_(REPORT_BUCKET).download(storage_path)
        if hashlib.sha256(read_back).hexdigest() != computed_sha256:
            raise ValueError("Uploaded PDF checksum mismatch during verification.")

        final_resp = service_client.rpc(
            "finalize_compliance_report",
            {
                "p_actor_user_id": auth.user_id,
                "p_report_id": report_id,
                "p_storage_bucket": REPORT_BUCKET,
                "p_storage_path": storage_path,
                "p_content_sha256": computed_sha256,
            },
        ).execute()
        final_row = (
            final_resp.data[0]
            if isinstance(final_resp.data, list)
            else final_resp.data
        )
        return _to_report_response(final_row, business, assessment)
    except Exception as exc:
        logger.exception("Compliance report PDF generation failed for %s", report_id)
        try:
            service_client.rpc(
                "fail_compliance_report",
                {
                    "p_actor_user_id": auth.user_id,
                    "p_report_id": report_id,
                    "p_error_message": str(exc)[:300] or "PDF generation failed.",
                },
            ).execute()
        except Exception:
            logger.warning("fail_compliance_report RPC failed", exc_info=True)
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to generate and verify compliance PDF report.",
        ) from exc


def download_report_pdf(auth: AuthContext, report_id: UUID) -> tuple[bytes, str]:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    rep_rows = (
        service_client.table("compliance_reports")
        .select("*")
        .eq("id", str(report_id))
        .limit(1)
        .execute()
    ).data or []
    if not rep_rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Compliance report not found.",
        )
    report = rep_rows[0]
    assessment, business = _get_owned_assessment(
        service_client, auth.user_id, str(report["assessment_id"])
    )
    if report.get("generation_status") != "completed" or not report.get("storage_path"):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Compliance PDF report is not ready for download.",
        )

    pdf_bytes = service_client.storage.from_(REPORT_BUCKET).download(
        report["storage_path"]
    )
    safe_biz = "".join(c if c.isalnum() or c in "-_" else "_" for c in business["name"])[:40]
    filename = f"LICENTRA_FSSAI_{safe_biz}_v{report['report_version']}.pdf"
    return pdf_bytes, filename
