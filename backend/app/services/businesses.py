from enum import Enum
import logging
from typing import Any
from uuid import UUID

from fastapi import HTTPException, status
from postgrest.exceptions import APIError
from supabase import Client

from app.core.auth import AuthContext
from app.core.supabase import get_supabase_client
from app.schemas.business import (
    BusinessCreate,
    BusinessResponse,
    BusinessUpdate,
)

logger = logging.getLogger(__name__)

_MUTABLE_BUSINESS_FIELDS = (
    "name",
    "legal_name",
    "legal_structure",
    "food_category",
    "food_category_summary",
    "address_line1",
    "address_line2",
    "city",
    "district",
    "state",
    "pin_code",
    "annual_turnover_band",
    "contact_email",
    "contact_phone",
)

_BUSINESS_SELECT_COLUMNS = (
    "id, owner_id, name, legal_name, legal_structure, food_category, "
    "food_category_summary, address_line1, address_line2, city, district, "
    "state, pin_code, annual_turnover_band, contact_email, contact_phone, "
    "status, archived_at, archived_by_account_deactivation, created_at, updated_at"
)


def _handle_postgrest_error(exc: APIError, operation: str) -> HTTPException:
    """Translate Supabase/PostgREST errors into safe HTTP responses without leaking internals."""
    code = getattr(exc, "code", None)
    message = (getattr(exc, "message", None) or "").lower()

    logger.warning("Supabase APIError during %s (code=%s)", operation, code)

    if code == "23514":
        return HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Business data violates validation constraints.",
        )

    if code == "23503":
        return HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account profile is not eligible for this operation.",
        )

    if code == "P0001" and (
        "owner account is" in message
        or "account is not active" in message
        or "restoration is pending" in message
    ):
        return HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is not active or business modification is currently restricted.",
        )

    return HTTPException(
        status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
        detail="Unable to process business request at this time.",
    )


def _require_active_profile(service_client: Client, user_id: str) -> None:
    """Verify the authenticated user has an active profile before any service-role write/read."""
    try:
        resp = (
            service_client.table("profiles")
            .select("id, account_status")
            .eq("id", user_id)
            .limit(1)
            .execute()
        )
    except APIError as exc:
        raise _handle_postgrest_error(exc, "profile_check") from exc
    except Exception as exc:
        logger.exception("Unexpected error checking active profile")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to verify user profile status.",
        ) from exc

    rows = resp.data or []
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="User profile does not exist.",
        )

    if rows[0].get("account_status") != "active":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Account is not active.",
        )


def _serialize_field_value(value: Any) -> Any:
    if isinstance(value, Enum):
        return value.value
    return value


def _to_business_response(row: dict[str, Any]) -> BusinessResponse:
    return BusinessResponse.model_validate(row)


def list_businesses(auth: AuthContext) -> list[BusinessResponse]:
    """Return all non-archived businesses owned by the authenticated user."""
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    try:
        resp = (
            service_client.table("businesses")
            .select(_BUSINESS_SELECT_COLUMNS)
            .eq("owner_id", auth.user_id)
            .neq("status", "archived")
            .order("created_at", desc=True)
            .execute()
        )
    except APIError as exc:
        raise _handle_postgrest_error(exc, "list_businesses") from exc
    except Exception as exc:
        logger.exception("Unexpected error listing businesses")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to retrieve businesses.",
        ) from exc

    rows = resp.data or []
    return [_to_business_response(row) for row in rows]


def create_business(auth: AuthContext, payload: BusinessCreate) -> BusinessResponse:
    """Create a business owned by the authenticated user after verifying active account status."""
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    insert_data: dict[str, Any] = {
        "owner_id": auth.user_id,
        "status": "draft",
    }
    for field_name in _MUTABLE_BUSINESS_FIELDS:
        insert_data[field_name] = _serialize_field_value(getattr(payload, field_name))

    try:
        resp = (
            service_client.table("businesses")
            .insert(insert_data)
            .execute()
        )
    except APIError as exc:
        raise _handle_postgrest_error(exc, "create_business") from exc
    except Exception as exc:
        logger.exception("Unexpected error creating business")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to create business.",
        ) from exc

    rows = resp.data or []
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Business creation did not return a record.",
        )

    created = rows[0]
    if created.get("owner_id") != auth.user_id:
        logger.error("Ownership mismatch on created business record")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to verify created business ownership.",
        )

    return _to_business_response(created)


def update_business(
    auth: AuthContext,
    business_id: UUID,
    payload: BusinessUpdate,
) -> BusinessResponse:
    """Update permitted fields on an existing non-archived business owned by the user."""
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    business_id_str = str(business_id)

    try:
        existing_resp = (
            service_client.table("businesses")
            .select(_BUSINESS_SELECT_COLUMNS)
            .eq("id", business_id_str)
            .limit(1)
            .execute()
        )
    except APIError as exc:
        raise _handle_postgrest_error(exc, "fetch_business_for_update") from exc
    except Exception as exc:
        logger.exception("Unexpected error fetching business for update")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to retrieve business.",
        ) from exc

    existing_rows = existing_resp.data or []
    if not existing_rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Business not found.",
        )

    existing = existing_rows[0]
    if existing.get("owner_id") != auth.user_id:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You do not have permission to modify this business.",
        )

    if (
        existing.get("status") == "archived"
        or existing.get("archived_by_account_deactivation") is True
    ):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Archived businesses cannot be modified.",
        )

    update_data: dict[str, Any] = {}
    for field_name in _MUTABLE_BUSINESS_FIELDS:
        if field_name in payload.model_fields_set:
            update_data[field_name] = _serialize_field_value(getattr(payload, field_name))

    if not update_data:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="At least one updatable business field must be provided.",
        )

    try:
        query = (
            service_client.table("businesses")
            .update(update_data)
            .eq("id", business_id_str)
            .eq("owner_id", auth.user_id)
            .neq("status", "archived")
            .eq("archived_by_account_deactivation", False)
        )
        if existing.get("updated_at") is not None:
            query = query.eq("updated_at", existing["updated_at"])
        update_resp = query.execute()
    except APIError as exc:
        raise _handle_postgrest_error(exc, "update_business") from exc
    except Exception as exc:
        logger.exception("Unexpected error updating business")
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Unable to update business.",
        ) from exc

    updated_rows = update_resp.data or []
    if not updated_rows:
        # Distinguish concurrent archival from concurrent modification or deletion.
        try:
            recheck_resp = (
                service_client.table("businesses")
                .select("id, owner_id, status, archived_by_account_deactivation")
                .eq("id", business_id_str)
                .limit(1)
                .execute()
            )
        except APIError as exc:
            raise _handle_postgrest_error(exc, "recheck_business_after_update") from exc

        recheck_rows = recheck_resp.data or []
        if not recheck_rows:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Business not found.",
            )

        latest = recheck_rows[0]
        if latest.get("owner_id") != auth.user_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You do not have permission to modify this business.",
            )
        if (
            latest.get("status") == "archived"
            or latest.get("archived_by_account_deactivation") is True
        ):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Archived businesses cannot be modified.",
            )

        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Business was modified concurrently. Please reload and try again.",
        )

    return _to_business_response(updated_rows[0])
