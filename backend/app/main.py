"""FastAPI application entrypoint with Telegram webhook auto-registration and Studio UI."""

import logging
from contextlib import asynccontextmanager
from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles
from telegram import Bot

from app.api.jobs import router as jobs_router
from app.core.config import settings
from app.db.session import ensure_sqlite_schema
from app.models.video import VideoJob  # noqa: F401 - register ORM metadata
from app.schemas.storyboard import VideoStoryboard

logger = logging.getLogger(__name__)

_BACKEND_DIR = Path(__file__).resolve().parents[1]
_REPO_ROOT = _BACKEND_DIR.parent
_STATIC_DIR = Path(__file__).resolve().parent / "static"
_RENDERER_OUT = _REPO_ROOT / "renderer" / "out"
_RENDERER_THUMBS = _REPO_ROOT / "renderer" / "public" / "thumbs"

_RENDERER_OUT.mkdir(parents=True, exist_ok=True)
_RENDERER_THUMBS.mkdir(parents=True, exist_ok=True)
ensure_sqlite_schema()


@asynccontextmanager
async def lifespan(_app: FastAPI):
    ensure_sqlite_schema()
    if settings.render_external_url and settings.telegram_bot_token:
        webhook_url = f"{settings.render_external_url.rstrip('/')}/api/telegram/webhook"
        try:
            bot = Bot(token=settings.telegram_bot_token)
            await bot.set_webhook(
                url=webhook_url,
                secret_token=settings.telegram_webhook_secret or None,
            )
            logger.info("Registered Telegram webhook at %s", webhook_url)
        except Exception as exc:
            logger.warning("Failed to register Telegram webhook: %s", exc)
    yield


app = FastAPI(
    title="Macro Pulse Factory Studio",
    version="0.3.0",
    description="Automated dark-mode finance & macro explainer video pipeline",
    lifespan=lifespan,
)

app.include_router(jobs_router)
app.mount("/media/videos", StaticFiles(directory=str(_RENDERER_OUT)), name="videos")
app.mount("/media/thumbs", StaticFiles(directory=str(_RENDERER_THUMBS)), name="thumbs")


@app.get("/")
def studio_dashboard() -> FileResponse:
    """Serve the single-page dark-mode Local Studio Dashboard."""
    return FileResponse(str(_STATIC_DIR / "index.html"))


@app.get("/health")
def health_check() -> dict[str, str]:
    """Liveness check endpoint."""
    return {"status": "ok"}


@app.post("/storyboards/validate", response_model=VideoStoryboard)
def validate_storyboard(storyboard: VideoStoryboard) -> VideoStoryboard:
    """Validate a VideoStoryboard payload against the canonical contract."""
    return storyboard
