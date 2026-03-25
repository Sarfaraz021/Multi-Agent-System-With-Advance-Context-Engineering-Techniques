from langchain_text_splitters import RecursiveCharacterTextSplitter

from app.config.settings import get_settings


def get_splitter() -> RecursiveCharacterTextSplitter:
    s = get_settings()
    return RecursiveCharacterTextSplitter(
        chunk_size=s.chunk_size,
        chunk_overlap=s.chunk_overlap,
        add_start_index=True,
    )
