"""FastAPI application entrypoint."""

from fastapi import FastAPI

from app.schemas.storyboard import VideoStoryboard

app = FastAPI(
    title="Macro Pulse Factory API",
    version="0.1.0",
    description="Automated dark-mode finance & macro explainer video pipeline",
)


@app.get("/health")
def health_check() -> dict[str, str]:
    """Liveness check endpoint."""
    return {"status": "ok"}


@app.post("/storyboards/validate", response_model=VideoStoryboard)
def validate_storyboard(storyboard: VideoStoryboard) -> VideoStoryboard:
    """Validate a VideoStoryboard payload against the canonical contract."""
    return storyboard
