from uuid import UUID

from fastapi import APIRouter, Depends, File, Form, Response, UploadFile, status

from app.core.auth import AuthContext, get_auth_context
from app.schemas.fssai import DocumentItemResponse, DocumentStatusUpdateRequest
from app.services.documents import (
    delete_document,
    download_document_bytes,
    list_documents,
    update_document_status,
    upload_document,
)

router = APIRouter(prefix="/api/documents", tags=["documents"])


@router.get("", response_model=list[DocumentItemResponse])
def list_documents_route(
    auth: AuthContext = Depends(get_auth_context),
) -> list[DocumentItemResponse]:
    return list_documents(auth)


@router.post(
    "/upload",
    response_model=DocumentItemResponse,
    status_code=status.HTTP_201_CREATED,
)
async def upload_document_route(
    businessId: UUID = Form(...),
    title: str = Form(...),
    category: str = Form(...),
    documentId: UUID | None = Form(default=None),
    notes: str | None = Form(default=None),
    file: UploadFile = File(...),
    auth: AuthContext = Depends(get_auth_context),
) -> DocumentItemResponse:
    file_bytes = await file.read()
    return upload_document(
        auth,
        business_id=businessId,
        title=title,
        category=category,
        document_id=documentId,
        notes=notes,
        file_name=file.filename or "document.pdf",
        file_bytes=file_bytes,
        content_type=file.content_type,
    )


@router.patch("/{doc_id}", response_model=DocumentItemResponse)
def update_document_status_route(
    doc_id: UUID,
    payload: DocumentStatusUpdateRequest,
    auth: AuthContext = Depends(get_auth_context),
) -> DocumentItemResponse:
    return update_document_status(auth, doc_id, payload.status)


@router.delete("/{doc_id}", status_code=status.HTTP_204_NO_CONTENT)
def delete_document_route(
    doc_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
) -> Response:
    delete_document(auth, doc_id)
    return Response(status_code=status.HTTP_204_NO_CONTENT)


@router.get("/{doc_id}/download")
def download_document_route(
    doc_id: UUID,
    auth: AuthContext = Depends(get_auth_context),
) -> Response:
    data, filename, mime = download_document_bytes(auth, doc_id)
    return Response(
        content=data,
        media_type=mime,
        headers={"Content-Disposition": f'inline; filename="{filename}"'},
    )
