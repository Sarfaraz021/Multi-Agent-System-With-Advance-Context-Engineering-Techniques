"""Gemini image generation (gemini-3.1-flash-image-preview)."""

from __future__ import annotations

import base64
import os

from langchain_core.messages import AIMessage
from langchain_google_genai import ChatGoogleGenerativeAI, Modality

from app.config.settings import ensure_google_key, get_settings


def generate_image_base64(prompt: str) -> tuple[str, str | None]:
    """Returns (mime_type, base64) or ('text/plain', explanation) on failure."""
    ensure_google_key()
    s = get_settings()
    key = s.google_api_key or s.gemini_api_key
    os.environ.setdefault("GOOGLE_API_KEY", key)

    llm = ChatGoogleGenerativeAI(
        model=s.gemini_image_model,
        response_modalities=[Modality.IMAGE],
        temperature=1.0,
    )
    response: AIMessage = llm.invoke(prompt)
    content = response.content
    if isinstance(content, list):
        for block in content:
            if not isinstance(block, dict):
                continue
            if block.get("image_url"):
                url = block["image_url"].get("url", "")
                if isinstance(url, str) and url.startswith("data:"):
                    head, b64 = url.split(",", 1)
                    mime = head.split(";")[0].replace("data:", "")
                    return mime, b64
            if block.get("type") == "image_url" and isinstance(block.get("image_url"), str):
                url = block["image_url"]
                if url.startswith("data:"):
                    head, b64 = url.split(",", 1)
                    mime = head.split(";")[0].replace("data:", "")
                    return mime, b64
    text = getattr(response, "text", None) or ""
    if not text and isinstance(content, str):
        text = content
    return "text/plain", text or "No image data in model response."
