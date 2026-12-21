from uuid import UUID

from fastapi import APIRouter, Depends, status

from app.core.auth import AuthContext, get_auth_context
from app.schemas.fssai import (
    AssessmentCreateRequest,
    AssessmentDraftRequest,
    AssessmentQuestionResponse,
    AssessmentResultResponse,
    AssessmentSummaryResponse,
    FssaiFormPacketResponse,
)
from app.services.assessments import (
    create_assessment,
    get_assessment_questions,
    get_assessment_result,
    list_assessments,
    save_assessment_draft,
    submit_assessment,
    verify_assessment_packet,
)

router = APIRouter(prefix="/api/assessments", tags=["assessments"])


@router.get("", response_model=list[AssessmentSummaryResponse])
def get_assessments_route(
    auth: AuthContext = Depends(get_auth_context),
) -> list[AssessmentSummaryResponse]:
    return list_assessments(auth)


@router.post(
    "",
    response_model=AssessmentSummaryResponse,
    status_code=status.HTTP_201_CREATED,
)
def create_assessment_route(
    payload: AssessmentCreateRequest,
    auth: AuthContext = Depends(get_auth_context),
) -> AssessmentSummaryResponse:
    return create_assessment(auth, payload)


@router.get(
    "/{assessment_id}/questions",
    response_model=list[AssessmentQuestionResponse],
)
def get_questions_route(
    assessment_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
) -> list[AssessmentQuestionResponse]:
    return get_assessment_questions(auth, assessment_id)


@router.put("/{assessment_id}/draft", response_model=AssessmentSummaryResponse)
def save_draft_route(
    assessment_id: UUID,
    payload: AssessmentDraftRequest,
    auth: AuthContext = Depends(get_auth_context),
) -> AssessmentSummaryResponse:
    return save_assessment_draft(auth, assessment_id, payload.answers)


@router.post("/{assessment_id}/submit", response_model=AssessmentResultResponse)
def submit_assessment_route(
    assessment_id: UUID,
    payload: AssessmentDraftRequest,
    auth: AuthContext = Depends(get_auth_context),
) -> AssessmentResultResponse:
    return submit_assessment(auth, assessment_id, payload.answers)


@router.get("/{assessment_id}/result", response_model=AssessmentResultResponse)
def get_result_route(
    assessment_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
) -> AssessmentResultResponse:
    return get_assessment_result(auth, assessment_id)


@router.post(
    "/{assessment_id}/verify-packet",
    response_model=FssaiFormPacketResponse,
)
def verify_packet_route(
    assessment_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
) -> FssaiFormPacketResponse:
    return verify_assessment_packet(auth, assessment_id)
