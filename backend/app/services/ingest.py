"""Ingest uploaded file: load → split → embed → Supabase."""

from __future__ import annotations

from app.services.document_loaders import load_bytes_to_documents
from app.services.embeddings import embed_documents
from app.services.supabase_vector import insert_chunks, insert_document_row
from app.services.text_splitter import get_splitter


def ingest_file_bytes(user_id: str, filename: str, data: bytes, mime_type: str | None) -> dict[str, str | int]:
    docs = load_bytes_to_documents(filename, data)
    splitter = get_splitter()
    splits = splitter.split_documents(docs)
    if not splits:
        raise ValueError("No text extracted from document.")

    texts = [s.page_content for s in splits]
    metas = [s.metadata for s in splits]

    doc_id = insert_document_row(user_id, filename, mime_type, len(data))
    embeddings = embed_documents(texts)
    chunks = [(t, m) for t, m in zip(texts, metas)]
    insert_chunks(user_id, doc_id, chunks, embeddings)

    return {"document_id": doc_id, "chunks": len(chunks)}
