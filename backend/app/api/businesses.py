from uuid import UUID

from fastapi import APIRouter, Depends, status

from app.core.auth import AuthContext, get_auth_context
from app.schemas.business import BusinessCreate, BusinessResponse, BusinessUpdate
from app.services.businesses import create_business, list_businesses, update_business

router = APIRouter(prefix="/api/businesses", tags=["Businesses"])


@router.get("", response_model=list[BusinessResponse])
def get_my_businesses(
    auth: AuthContext = Depends(get_auth_context),
) -> list[BusinessResponse]:
    """List non-archived businesses owned by the authenticated user."""
    return list_businesses(auth)


@router.post("", response_model=BusinessResponse, status_code=status.HTTP_201_CREATED)
def create_my_business(
    payload: BusinessCreate,
    auth: AuthContext = Depends(get_auth_context),
) -> BusinessResponse:
    """Register a new business for the authenticated user."""
    return create_business(auth, payload)


@router.patch("/{business_id}", response_model=BusinessResponse)
def update_my_business(
    business_id: UUID,
    payload: BusinessUpdate,
    auth: AuthContext = Depends(get_auth_context),
) -> BusinessResponse:
    """Update permitted profile fields on a non-archived business owned by the user."""
    return update_business(auth, business_id, payload)
