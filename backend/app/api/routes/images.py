"""Gemini image generation."""

from __future__ import annotations

from fastapi import APIRouter, HTTPException

from app.models.schemas import ImageRequest
from app.services.image_generation import generate_image_base64

router = APIRouter(tags=["images"])


@router.post("/images/generate")
async def generate_image(body: ImageRequest) -> dict[str, str]:
    try:
        mime, payload = generate_image_base64(body.prompt)
    except Exception as e:
        raise HTTPException(status_code=500, detail=str(e)) from e
    if mime == "text/plain":
        return {"error": "model_returned_text", "text": payload or ""}
    return {"mime": mime, "base64": payload or ""}
