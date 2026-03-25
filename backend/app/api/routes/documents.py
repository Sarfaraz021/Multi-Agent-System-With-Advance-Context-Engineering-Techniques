"""Upload documents for RAG."""

from __future__ import annotations

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from app.models.schemas import IngestResponse
from app.services.ingest import ingest_file_bytes

router = APIRouter(tags=["documents"])


@router.post("/documents/upload", response_model=IngestResponse)
async def upload_document(
    file: UploadFile = File(...),
    user_id: str = Form(...),
) -> IngestResponse:
    if not user_id.strip():
        raise HTTPException(status_code=400, detail="user_id is required.")
    data = await file.read()
    if not data:
        raise HTTPException(status_code=400, detail="Empty file.")
    try:
        result = ingest_file_bytes(user_id, file.filename or "upload", data, file.content_type)
    except ValueError as e:
        raise HTTPException(status_code=400, detail=str(e)) from e
    except Exception as e:
        raise HTTPException(status_code=500, detail=f"Ingest failed: {e!s}") from e
    return IngestResponse(document_id=str(result["document_id"]), chunks=int(result["chunks"]))
