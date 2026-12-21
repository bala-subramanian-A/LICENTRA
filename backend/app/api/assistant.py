from fastapi import APIRouter, Depends, status

from app.core.auth import AuthContext, get_auth_context
from app.schemas.fssai import (
    AssistantMessageRequest,
    AssistantMessageResponse,
)
from app.services.assistant import answer_assistant_message

router = APIRouter(prefix="/api/assistant", tags=["assistant"])


@router.post(
    "/messages",
    response_model=AssistantMessageResponse,
    status_code=status.HTTP_200_OK,
)
def send_assistant_message_route(
    payload: AssistantMessageRequest,
    auth: AuthContext = Depends(get_auth_context),
) -> AssistantMessageResponse:
    return answer_assistant_message(auth, payload)
