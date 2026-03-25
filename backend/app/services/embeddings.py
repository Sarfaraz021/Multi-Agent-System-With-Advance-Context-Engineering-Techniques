"""Cohere embed-v4.0 with fixed output dimension (1536) for pgvector — uses ClientV2."""

from __future__ import annotations

import cohere

from app.config.settings import get_settings


def get_cohere_client() -> cohere.ClientV2:
    s = get_settings()
    if not s.cohere_api_key:
        raise ValueError("COHERE_API_KEY is not set.")
    return cohere.ClientV2(api_key=s.cohere_api_key)


def _float_matrix(resp: object) -> list[list[float]]:
    emb = getattr(resp, "embeddings", None)
    if emb is None:
        raise RuntimeError("Cohere embed response missing embeddings.")
    floats = getattr(emb, "float_", None) or getattr(emb, "float", None)
    if floats is None and isinstance(emb, list):
        return [list(map(float, row)) for row in emb]
    if floats is None:
        raise RuntimeError("Cohere embed response missing float embeddings.")
    return [list(map(float, row)) for row in floats]


def embed_documents(texts: list[str]) -> list[list[float]]:
    s = get_settings()
    client = get_cohere_client()
    resp = client.embed(
        texts=texts,
        model=s.cohere_embed_model,
        input_type="search_document",
        embedding_types=["float"],
        output_dimension=s.cohere_embed_dimensions,
    )
    return _float_matrix(resp)


def embed_query(text: str) -> list[float]:
    return embed_documents([text])[0]
