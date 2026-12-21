import hashlib
import logging
import re
from typing import Any
from uuid import UUID, uuid4

from fastapi import HTTPException, status

from app.core.auth import AuthContext
from app.core.supabase import get_supabase_client
from app.schemas.fssai import DocumentItemResponse
from app.services.businesses import _require_active_profile

logger = logging.getLogger(__name__)

DOCUMENT_BUCKET = "business-documents"
MAX_DOCUMENT_BYTES = 10 * 1024 * 1024  # 10 MB
ALLOWED_DOCUMENT_MIME_TYPES = frozenset(
    {
        "application/pdf",
        "image/jpeg",
        "image/jpg",
        "image/png",
        "image/webp",
    }
)


def _sanitize_filename(name: str | None) -> str:
    raw = (name or "document.pdf").strip()
    cleaned = re.sub(r"[^A-Za-z0-9._-]+", "_", raw)
    return cleaned[:100] or "document.pdf"


def _to_document_response(row: dict[str, Any], business_name: str) -> DocumentItemResponse:
    return DocumentItemResponse(
        id=str(row["id"]),
        businessId=str(row["business_id"]),
        businessName=business_name,
        assessmentId=str(row["assessment_id"]) if row.get("assessment_id") else None,
        checklistDocumentId=row.get("checklist_document_id"),
        title=row["title"],
        category=row["category"],
        status=row["status"],
        fileName=row.get("file_name"),
        fileType=row.get("file_type"),
        fileSizeBytes=row.get("file_size_bytes"),
        notes=row.get("notes"),
        updatedAt=row["updated_at"],
    )


def list_documents(auth: AuthContext) -> list[DocumentItemResponse]:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    biz_resp = (
        service_client.table("businesses")
        .select("id, name")
        .eq("owner_id", auth.user_id)
        .execute()
    )
    biz_map = {str(b["id"]): b["name"] for b in (biz_resp.data or [])}

    resp = (
        service_client.table("business_documents")
        .select("*")
        .eq("owner_id", auth.user_id)
        .order("created_at", desc=True)
        .execute()
    )
    return [
        _to_document_response(row, biz_map.get(str(row["business_id"]), "Business"))
        for row in (resp.data or [])
    ]


def upload_document(
    auth: AuthContext,
    *,
    business_id: UUID,
    title: str,
    category: str,
    file_name: str,
    file_bytes: bytes,
    content_type: str | None,
    document_id: UUID | None = None,
    notes: str | None = None,
) -> DocumentItemResponse:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    biz_resp = (
        service_client.table("businesses")
        .select("id, name, status")
        .eq("id", str(business_id))
        .eq("owner_id", auth.user_id)
        .limit(1)
        .execute()
    )
    biz_rows = biz_resp.data or []
    if not biz_rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Business profile not found.",
        )
    business = biz_rows[0]

    mime = (content_type or "application/octet-stream").split(";", 1)[0].strip().lower()
    if mime == "image/jpg":
        mime = "image/jpeg"
    if mime not in ALLOWED_DOCUMENT_MIME_TYPES:
        raise HTTPException(
            status_code=status.HTTP_415_UNSUPPORTED_MEDIA_TYPE,
            detail="Only PDF, JPG, PNG, and WEBP document files are accepted.",
        )

    if not file_bytes:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Uploaded document file is empty.",
        )
    if len(file_bytes) > MAX_DOCUMENT_BYTES:
        raise HTTPException(
            status_code=status.HTTP_413_REQUEST_ENTITY_TOO_LARGE,
            detail="Document file exceeds the 10 MB limit.",
        )

    cleaned_title = title.strip()
    cleaned_category = category.strip()
    if not cleaned_title or not cleaned_category:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Document title and category are required.",
        )

    target_doc_id = str(document_id or uuid4())
    safe_name = _sanitize_filename(file_name)
    storage_path = f"{auth.user_id}/{business_id}/{target_doc_id}/{safe_name}"
    sha256 = hashlib.sha256(file_bytes).hexdigest()

    if document_id is not None:
        existing = (
            service_client.table("business_documents")
            .select("*")
            .eq("id", target_doc_id)
            .eq("owner_id", auth.user_id)
            .limit(1)
            .execute()
        ).data or []
        if not existing:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Document record not found.",
            )
        old_path = existing[0].get("storage_path")
        if old_path and old_path != storage_path:
            try:
                service_client.storage.from_(DOCUMENT_BUCKET).remove([old_path])
            except Exception:
                logger.warning("Failed removing superseded document blob", exc_info=True)

    try:
        service_client.storage.from_(DOCUMENT_BUCKET).upload(
            path=storage_path,
            file=file_bytes,
            file_options={"content-type": mime, "upsert": "true"},
        )
    except Exception as exc:
        logger.exception("Supabase Storage upload failed for business-documents")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Failed to store document in private compliance storage.",
        ) from exc

    record_payload = {
        "title": cleaned_title,
        "category": cleaned_category,
        "status": "uploaded",
        "storage_bucket": DOCUMENT_BUCKET,
        "storage_path": storage_path,
        "file_name": safe_name,
        "file_type": mime,
        "file_size_bytes": len(file_bytes),
        "content_sha256": sha256,
        "notes": notes.strip() if notes and notes.strip() else None,
    }

    if document_id is not None:
        resp = (
            service_client.table("business_documents")
            .update(record_payload)
            .eq("id", target_doc_id)
            .eq("owner_id", auth.user_id)
            .execute()
        )
    else:
        resp = (
            service_client.table("business_documents")
            .insert(
                {
                    "id": target_doc_id,
                    "owner_id": auth.user_id,
                    "business_id": str(business_id),
                    **record_payload,
                }
            )
            .execute()
        )

    rows = resp.data or []
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
            detail="Could not save uploaded document metadata.",
        )
    return _to_document_response(rows[0], business["name"])


def update_document_status(
    auth: AuthContext, doc_id: UUID, new_status: str
) -> DocumentItemResponse:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    rows = (
        service_client.table("business_documents")
        .select("*")
        .eq("id", str(doc_id))
        .eq("owner_id", auth.user_id)
        .limit(1)
        .execute()
    ).data or []
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )
    existing = rows[0]
    if new_status in ("uploaded", "verified") and not existing.get("storage_path"):
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Upload a supporting file before marking this document as uploaded or verified.",
        )

    updated = (
        service_client.table("business_documents")
        .update({"status": new_status})
        .eq("id", str(doc_id))
        .eq("owner_id", auth.user_id)
        .execute()
    ).data or []

    biz_resp = (
        service_client.table("businesses")
        .select("name")
        .eq("id", existing["business_id"])
        .limit(1)
        .execute()
    )
    biz_name = (biz_resp.data or [{}])[0].get("name", "Business")
    return _to_document_response(updated[0], biz_name)


def delete_document(auth: AuthContext, doc_id: UUID) -> None:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    rows = (
        service_client.table("business_documents")
        .select("id, storage_path")
        .eq("id", str(doc_id))
        .eq("owner_id", auth.user_id)
        .limit(1)
        .execute()
    ).data or []
    if not rows:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Document not found.",
        )

    path = rows[0].get("storage_path")
    if path:
        try:
            service_client.storage.from_(DOCUMENT_BUCKET).remove([path])
        except Exception:
            logger.warning("Failed deleting document file from storage", exc_info=True)

    service_client.table("business_documents").delete().eq("id", str(doc_id)).eq(
        "owner_id", auth.user_id
    ).execute()


def download_document_bytes(
    auth: AuthContext, doc_id: UUID
) -> tuple[bytes, str, str]:
    service_client = get_supabase_client()
    _require_active_profile(service_client, auth.user_id)

    rows = (
        service_client.table("business_documents")
        .select("storage_path, file_name, file_type")
        .eq("id", str(doc_id))
        .eq("owner_id", auth.user_id)
        .limit(1)
        .execute()
    ).data or []
    if not rows or not rows[0].get("storage_path"):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Uploaded file not found for this document.",
        )
    doc = rows[0]
    data = service_client.storage.from_(DOCUMENT_BUCKET).download(doc["storage_path"])
    return (
        data,
        doc.get("file_name") or "document.pdf",
        doc.get("file_type") or "application/octet-stream",
    )
