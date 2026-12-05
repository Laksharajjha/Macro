"""API endpoints for Multi-Genre Scout, VideoJob orchestration, and Studio approval."""

from __future__ import annotations

import logging
import subprocess
import threading
from datetime import datetime
from pathlib import Path
from typing import Literal

import httpx
from fastapi import APIRouter, Depends, HTTPException, Query
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlalchemy.orm import Session

from app.core.config import settings
from app.db.session import SessionLocal
from app.models.video import VideoJob
from app.pipeline.analyst import generate_storyboard
from app.pipeline.audio import synthesize_and_align
from app.pipeline.scout import (
    Genre,
    TopicCandidate,
    build_topic_candidate_for_query,
    discover_anomalies,
)
from app.pipeline.thumbnail import generate_thumbnails
from app.schemas.storyboard import AspectRatio

logger = logging.getLogger(__name__)

router = APIRouter(prefix="/api", tags=["studio"])

_REPO_ROOT = Path(__file__).resolve().parents[3]
_RENDERER_DIR = _REPO_ROOT / "renderer"


def get_db():
    db = SessionLocal()
    try:
        yield db
    finally:
        db.close()


class CreateJobRequest(BaseModel):
    topic: str = Field(..., min_length=2)
    genre: Genre = "macro_markets"
    aspect_ratio: AspectRatio = "9:16"
    target_seconds: int = Field(default=35, ge=15, le=600)
    mock_audio: bool = False


class JobResponse(BaseModel):
    id: str
    video_id: str
    topic: str
    genre: str
    aspect_ratio: str
    status: str
    video_url: str | None = None
    thumb_0_url: str | None = None
    thumb_1_url: str | None = None
    error_message: str | None = None
    created_at: datetime
    updated_at: datetime


def _job_to_response(job: VideoJob) -> JobResponse:
    return JobResponse(
        id=job.id,
        video_id=job.video_id,
        topic=job.topic,
        genre=job.genre,
        aspect_ratio=job.aspect_ratio,
        status=job.status,
        video_url=f"/media/videos/{Path(job.video_path).name}" if job.video_path else None,
        thumb_0_url=f"/media/{job.thumb_0_path}" if job.thumb_0_path else None,
        thumb_1_url=f"/media/{job.thumb_1_path}" if job.thumb_1_path else None,
        error_message=job.error_message,
        created_at=job.created_at,
        updated_at=job.updated_at,
    )


def _send_telegram_notification(message: str) -> None:
    """Send optional Telegram admin alert if credentials are configured."""
    if not settings.telegram_bot_token or not settings.admin_telegram_chat_id:
        return
    url = f"https://api.telegram.org/bot{settings.telegram_bot_token}/sendMessage"
    try:
        with httpx.Client(timeout=10.0) as client:
            client.post(
                url,
                json={"chat_id": settings.admin_telegram_chat_id, "text": message},
            )
    except Exception as exc:
        logger.warning("Telegram notification failed: %s", exc)


def _run_job_pipeline(
    job_id: str,
    topic: str,
    genre: Genre,
    aspect_ratio: AspectRatio,
    target_seconds: int,
    mock_audio: bool,
) -> None:
    db = SessionLocal()
    try:
        job = db.get(VideoJob, job_id)
        if not job:
            return

        # 1. SCOUTING
        candidate = build_topic_candidate_for_query(topic, genre=genre)
        job.video_id = candidate.topic_id
        job.genre = candidate.genre
        job.status = "SCRIPTING"
        db.commit()

        # 2. SCRIPTING
        storyboard = generate_storyboard(
            candidate,
            target_seconds=target_seconds,
            aspect_ratio=aspect_ratio,
        )
        job.status = "AUDIO_SYNC"
        db.commit()

        # 3. AUDIO_SYNC
        storyboard = synthesize_and_align(storyboard, mock_audio=mock_audio)
        job.storyboard_json = storyboard.model_dump_json(by_alias=True, indent=2)
        job.status = "RENDERING"
        db.commit()

        # 4. THUMBNAILS + REMOTION RENDER
        t0, t1 = generate_thumbnails(storyboard)
        job.thumb_0_path = t0
        job.thumb_1_path = t1
        db.commit()

        storyboard_path = _RENDERER_DIR / "public" / "sample_storyboard.json"
        storyboard_path.write_text(job.storyboard_json, encoding="utf-8")

        suffix = "9x16" if aspect_ratio == "9:16" else "16x9"
        out_rel = f"out/{storyboard.video_id}_{suffix}.mp4"
        subprocess.run(
            [
                "npx",
                "remotion",
                "render",
                "src/index.ts",
                "MacroPulseVideo",
                out_rel,
                "--concurrency=2",
            ],
            cwd=str(_RENDERER_DIR),
            check=True,
        )

        job.video_path = out_rel
        job.status = "READY"
        db.commit()

        _send_telegram_notification(
            f"Macro Pulse READY [{aspect_ratio}] ({genre}): {topic}\nVideo: {out_rel}"
        )
    except Exception as exc:
        logger.exception("Pipeline failed for job %s", job_id)
        job = db.get(VideoJob, job_id)
        if job:
            job.status = "FAILED"
            job.error_message = str(exc)
            db.commit()
    finally:
        db.close()


@router.get("/scout", response_model=list[TopicCandidate])
def scout_trending(
    genre: Genre | None = Query(default=None),
    limit: int = Query(default=8, ge=1, le=20),
) -> list[TopicCandidate]:
    """Scan all 5 high-RPM genres (or a single genre) for live trending anomalies."""
    return discover_anomalies(max_candidates=limit, genre=genre)


@router.post("/jobs", response_model=JobResponse)
def create_job(req: CreateJobRequest, db: Session = Depends(get_db)) -> JobResponse:
    """Create a VideoJob and launch the end-to-end generation pipeline in background."""
    slug = "".join(c if c.isalnum() else "_" for c in req.topic.lower()).strip("_")[:40]
    job = VideoJob(
        video_id=f"topic_{slug or 'macro'}",
        topic=req.topic,
        genre=req.genre,
        aspect_ratio=req.aspect_ratio,
        status="SCOUTING",
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    worker = threading.Thread(
        target=_run_job_pipeline,
        args=(job.id, req.topic, req.genre, req.aspect_ratio, req.target_seconds, req.mock_audio),
        daemon=True,
    )
    worker.start()
    return _job_to_response(job)


@router.get("/jobs", response_model=list[JobResponse])
def list_jobs(db: Session = Depends(get_db)) -> list[JobResponse]:
    """List all VideoJobs newest-first."""
    jobs = db.query(VideoJob).order_by(desc(VideoJob.created_at)).limit(50).all()
    return [_job_to_response(j) for j in jobs]


@router.get("/jobs/{job_id}", response_model=JobResponse)
def get_job(job_id: str, db: Session = Depends(get_db)) -> JobResponse:
    """Fetch a single VideoJob by ID."""
    job = db.get(VideoJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    return _job_to_response(job)


@router.post("/jobs/{job_id}/{decision}", response_model=JobResponse)
def decide_job(
    job_id: str,
    decision: Literal["approve", "reject"],
    db: Session = Depends(get_db),
) -> JobResponse:
    """Mark a READY VideoJob as APPROVED or REJECTED."""
    job = db.get(VideoJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    job.status = "APPROVED" if decision == "approve" else "REJECTED"
    db.commit()
    db.refresh(job)
    _send_telegram_notification(
        f"Macro Pulse {job.status}: {job.topic} ({job.aspect_ratio})"
    )
    return _job_to_response(job)
