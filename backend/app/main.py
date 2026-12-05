"""FastAPI application entrypoint with Local Studio Dashboard and media mounts."""

from pathlib import Path

from fastapi import FastAPI
from fastapi.responses import FileResponse
from fastapi.staticfiles import StaticFiles

from app.api.jobs import router as jobs_router
from app.db.session import Base, engine
from app.models.video import VideoJob  # noqa: F401 - register ORM metadata
from app.schemas.storyboard import VideoStoryboard

_BACKEND_DIR = Path(__file__).resolve().parents[1]
_REPO_ROOT = _BACKEND_DIR.parent
_STATIC_DIR = Path(__file__).resolve().parent / "static"
_RENDERER_OUT = _REPO_ROOT / "renderer" / "out"
_RENDERER_THUMBS = _REPO_ROOT / "renderer" / "public" / "thumbs"

_RENDERER_OUT.mkdir(parents=True, exist_ok=True)
_RENDERER_THUMBS.mkdir(parents=True, exist_ok=True)

Base.metadata.create_all(bind=engine)

app = FastAPI(
    title="Macro Pulse Factory Studio",
    version="0.2.0",
    description="Automated dark-mode finance & macro explainer video pipeline",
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
