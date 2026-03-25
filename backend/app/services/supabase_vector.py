"""Supabase pgvector: insert chunks and similarity search (service role on server)."""

from __future__ import annotations

import uuid
from typing import Any

from supabase import Client, create_client

from app.config.settings import get_settings


def get_supabase_service() -> Client:
    s = get_settings()
    if not s.supabase_url or not s.supabase_secret_key:
        raise ValueError("SUPABASE_URL and SUPABASE_SECRET_KEY must be set for vector storage.")
    return create_client(s.supabase_url, s.supabase_secret_key)


def insert_document_row(user_id: str, filename: str, mime_type: str | None, byte_size: int) -> str:
    doc_id = str(uuid.uuid4())
    sb = get_supabase_service()
    sb.table("user_documents").insert(
        {
            "id": doc_id,
            "user_id": user_id,
            "filename": filename,
            "mime_type": mime_type,
            "byte_size": byte_size,
        }
    ).execute()
    return doc_id


def insert_chunks(
    user_id: str,
    document_id: str,
    chunks: list[tuple[str, dict[str, Any]]],
    embeddings: list[list[float]],
) -> None:
    if len(chunks) != len(embeddings):
        raise ValueError("chunks and embeddings length mismatch.")
    sb = get_supabase_service()
    rows = []
    for i, ((content, meta), emb) in enumerate(zip(chunks, embeddings)):
        rows.append(
            {
                "id": str(uuid.uuid4()),
                "user_id": user_id,
                "document_id": document_id,
                "chunk_index": i,
                "content": content,
                "metadata": meta,
                "embedding": emb,
            }
        )
    if rows:
        sb.table("document_chunks").insert(rows).execute()


def match_chunks(user_id: str, query_embedding: list[float], match_count: int = 8) -> list[dict[str, Any]]:
    sb = get_supabase_service()
    res = sb.rpc(
        "match_document_chunks",
        {
            "query_embedding": query_embedding,
            "match_count": match_count,
            "p_user_id": user_id,
        },
    ).execute()
    return res.data or []
