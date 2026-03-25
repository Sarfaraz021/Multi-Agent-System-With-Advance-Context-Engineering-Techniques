import os
from functools import lru_cache
from pathlib import Path

from dotenv import load_dotenv
from pydantic import Field
from pydantic_settings import BaseSettings, SettingsConfigDict

_REPO_ROOT = Path(__file__).resolve().parents[3]
load_dotenv(_REPO_ROOT / ".env")


class Settings(BaseSettings):
    model_config = SettingsConfigDict(env_file=_REPO_ROOT / ".env", extra="ignore")

    groq_api_key: str = ""
    langsmith_api_key: str = ""
    tavily_api_key: str = ""
    cohere_api_key: str = ""
    google_api_key: str = ""
    gemini_api_key: str = ""

    supabase_url: str = ""
    supabase_secret_key: str = ""

    groq_model: str = "llama-3.3-70b-versatile"
    # Research subagent only; env GROQ_RESEARCH_MODEL (stronger tool use on Groq than some main models).
    groq_research_model: str = "qwen/qwen3-32b"
    groq_temperature: float = 0.6
    groq_max_tokens: int = 4096

    gemini_image_model: str = "gemini-3.1-flash-image-preview"

    cohere_embed_model: str = "embed-v4.0"
    cohere_embed_dimensions: int = 1536

    chunk_size: int = 2000
    chunk_overlap: int = 400


@lru_cache
def get_settings() -> Settings:
    s = Settings()
    # Explicit env names (pydantic-settings maps groq_api_key -> GROQ_API_KEY)
    if not s.google_api_key:
        s.google_api_key = os.environ.get("GOOGLE_API_KEY", "") or os.environ.get("GEMINI_API_KEY", "") or os.environ.get(
            "GEMENI_API_KEY", ""
        ).strip()
    if not s.gemini_api_key:
        s.gemini_api_key = os.environ.get("GEMINI_API_KEY", "") or os.environ.get("GEMENI_API_KEY", "").strip()
    return s


def ensure_google_key() -> str:
    s = get_settings()
    key = s.google_api_key or s.gemini_api_key
    if not key:
        raise ValueError("Set GOOGLE_API_KEY or GEMINI_API_KEY (or GEMENI_API_KEY) for Gemini image generation.")
    return key
