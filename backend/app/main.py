import app.ssl_bundle  # noqa: F401 — set SSL_CERT_FILE from certifi before Tavily/aiohttp
import app.config.settings  # noqa: F401 — load repo-root `.env` on startup

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.chat import router as chat_router
from app.api.routes.documents import router as documents_router
from app.api.routes.health import router as health_router
from app.api.routes.images import router as images_router

app = FastAPI(title="ChatGPT Replica API", version="0.2.0")

app.add_middleware(
    CORSMiddleware,
    allow_origins=[
        "http://localhost:8080",
        "http://127.0.0.1:8080",
        "http://localhost:5173",
        "http://127.0.0.1:5173",
    ],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.include_router(health_router, prefix="/api")
app.include_router(chat_router, prefix="/api")
app.include_router(documents_router, prefix="/api")
app.include_router(images_router, prefix="/api")


@app.get("/")
def root() -> dict[str, str]:
    return {"service": "chatgpt-replica-api"}
