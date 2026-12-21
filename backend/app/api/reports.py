from uuid import UUID

from fastapi import APIRouter, Depends, Response, status

from app.core.auth import AuthContext, get_auth_context
from app.schemas.fssai import ComplianceReportCreateRequest, ComplianceReportResponse
from app.services.reports import download_report_pdf, generate_report, list_reports

router = APIRouter(prefix="/api/reports", tags=["reports"])


@router.get("", response_model=list[ComplianceReportResponse])
def list_reports_route(
    auth: AuthContext = Depends(get_auth_context),
) -> list[ComplianceReportResponse]:
    return list_reports(auth)


@router.post(
    "",
    response_model=ComplianceReportResponse,
    status_code=status.HTTP_201_CREATED,
)
def generate_report_route(
    payload: ComplianceReportCreateRequest,
    auth: AuthContext = Depends(get_auth_context),
) -> ComplianceReportResponse:
    return generate_report(auth, payload.assessment_id)


@router.get("/{report_id}/download")
def download_report_route(
    report_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
) -> Response:
    pdf_bytes, filename = download_report_pdf(auth, report_id)
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={"Content-Disposition": f'attachment; filename="{filename}"'},
    )
