from pydantic import BaseModel, Field


class ChatMessageItem(BaseModel):
    role: str = Field(..., description="user | assistant | system")
    content: str = ""


class ChatRequest(BaseModel):
    messages: list[ChatMessageItem]
    session_id: str | None = None
    user_id: str | None = None
    web_search: bool = False
    summarize: bool = False
    ingested_session_summary: str | None = None


class ImageRequest(BaseModel):
    prompt: str = Field(..., min_length=1)


class IngestResponse(BaseModel):
    document_id: str
    chunks: int
