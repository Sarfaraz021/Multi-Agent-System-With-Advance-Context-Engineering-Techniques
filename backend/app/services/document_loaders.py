"""Load CSV, TXT, PDF, DOCX into LangChain documents."""

from __future__ import annotations

import io
import tempfile
from pathlib import Path

from docx import Document as DocxDocument
from langchain_community.document_loaders import CSVLoader, PyPDFLoader
from langchain_core.documents import Document


def load_bytes_to_documents(filename: str, data: bytes) -> list[Document]:
    suffix = Path(filename).suffix.lower()
    if suffix == ".pdf":
        with tempfile.NamedTemporaryFile(suffix=".pdf", delete=True) as tmp:
            tmp.write(data)
            tmp.flush()
            return PyPDFLoader(tmp.name).load()
    if suffix == ".txt":
        text = data.decode("utf-8", errors="replace")
        return [Document(page_content=text, metadata={"source": filename})]
    if suffix == ".csv":
        with tempfile.NamedTemporaryFile(suffix=".csv", delete=True) as tmp:
            tmp.write(data)
            tmp.flush()
            return CSVLoader(tmp.name).load()
    if suffix in (".docx",):
        doc = DocxDocument(io.BytesIO(data))
        text = "\n".join(p.text for p in doc.paragraphs if p.text.strip())
        return [Document(page_content=text, metadata={"source": filename})]
    raise ValueError(f"Unsupported file type: {suffix}. Use .pdf, .txt, .csv, or .docx.")
