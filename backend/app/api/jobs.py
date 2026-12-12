"""API endpoints for Multi-Genre Scout, VideoJob orchestration, and Telegram webhook."""

from __future__ import annotations

import asyncio
import json
import logging
import subprocess
import threading
from datetime import datetime
from pathlib import Path
from typing import Any, Literal

from fastapi import APIRouter, Depends, Header, HTTPException, Query, Request
from pydantic import BaseModel, Field
from sqlalchemy import desc
from sqlalchemy.orm import Session
from telegram import Bot, Update

from app.core.config import settings
from app.db.session import SessionLocal
from app.integrations.github_dispatch import (
    cancel_github_workflow_run,
    dispatch_render_workflow,
    is_github_cloud_configured,
)
from app.integrations.telegram_bot import (
    build_approval_keyboard,
    process_callback_query,
    send_approval_preview,
)
from app.models.video import VideoJob
from app.pipeline.analyst import generate_storyboard
from app.pipeline.audio import synthesize_and_align
from app.pipeline.media_resolver import resolve_storyboard_media
from app.pipeline.scout import (
    Genre,
    TopicCandidate,
    build_topic_candidate_for_query,
    discover_anomalies,
    search_guided_topics,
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
    genre: Genre = "markets"
    aspect_ratio: AspectRatio = "9:16"
    target_seconds: int = Field(default=35, ge=15, le=600)
    mock_audio: bool = False
    scheduled_publish_at: datetime | None = None
    source_urls: list[str] = Field(default_factory=list)
    search_query: str = ""


class ScheduleUpdateRequest(BaseModel):
    scheduled_publish_at: datetime | None = None


class JobResponse(BaseModel):
    id: str
    video_id: str
    topic: str
    genre: str
    aspect_ratio: str
    status: str
    hook_badge: str | None = None
    selected_thumbnail_index: int = 0
    github_run_id: str | None = None
    scheduled_publish_at: datetime | None = None
    youtube_video_id: str | None = None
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
        hook_badge=job.hook_badge,
        selected_thumbnail_index=job.selected_thumbnail_index,
        github_run_id=job.github_run_id,
        scheduled_publish_at=job.scheduled_publish_at,
        youtube_video_id=job.youtube_video_id,
        video_url=f"/media/videos/{Path(job.video_path).name}" if job.video_path else None,
        thumb_0_url=f"/media/{job.thumb_0_path}" if job.thumb_0_path else None,
        thumb_1_url=f"/media/{job.thumb_1_path}" if job.thumb_1_path else None,
        error_message=job.error_message,
        created_at=job.created_at,
        updated_at=job.updated_at,
    )


def _run_local_job_pipeline(
    job_id: str,
    topic: str,
    genre: Genre,
    aspect_ratio: AspectRatio,
    target_seconds: int,
    mock_audio: bool,
    source_urls: list[str] | None = None,
    search_query: str = "",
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

        # 2. ON-DEMAND ARTICLE SCRAPE + SCRIPTING
        storyboard = generate_storyboard(
            candidate,
            target_seconds=target_seconds,
            aspect_ratio=aspect_ratio,
            source_urls=source_urls,
            search_query=search_query,
        )
        job.hook_badge = storyboard.hook_badge
        job.description = storyboard.description
        job.status = "AUDIO_SYNC"
        db.commit()

        # 3. AUDIO_SYNC & MEDIA RESOLUTION
        storyboard = synthesize_and_align(storyboard, mock_audio=mock_audio)
        storyboard = resolve_storyboard_media(storyboard, job_id)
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
                "--gl=angle",
                "--angle-backend=swiftshader",
                "--image-format=jpeg",
                "--jpeg-quality=95",
                "--crf=18",
                "--concurrency=2",
            ],
            cwd=str(_RENDERER_DIR),
            check=True,
        )

        job.video_path = out_rel
        job.status = "AWAITING_APPROVAL"
        db.commit()
        db.refresh(job)

        asyncio.run(
            send_approval_preview(
                job=job,
                mp4_path=_RENDERER_DIR / out_rel,
                thumb_0=_RENDERER_DIR / "public" / t0,
                thumb_1=_RENDERER_DIR / "public" / t1,
                storyboard=storyboard,
            )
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


class ScoutRequest(BaseModel):
    genre: Genre | None = None
    limit: int = Field(default=8, ge=1, le=20)
    exclude_titles: list[str] = Field(default_factory=list)


class GuidedSearchRequest(BaseModel):
    query: str = Field(..., min_length=1)
    genre: Genre | None = "ai_tech"
    exclude_titles: list[str] = Field(default_factory=list)
    limit: int = Field(default=5, ge=1, le=10)


def _recent_job_titles(db: Session, limit: int = 40) -> list[str]:
    rows = db.query(VideoJob.topic).order_by(desc(VideoJob.created_at)).limit(limit).all()
    return [r[0] for r in rows if r and r[0]]


@router.get("/scout/search")
def guided_search_get(
    q: str = Query(..., min_length=1),
    genre: Genre | None = Query(default="ai_tech"),
    limit: int = Query(default=5, ge=1, le=10),
    exclude_titles: list[str] = Query(default_factory=list),
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    """Guided keyword search across Google News, HN Algolia, and ArXiv."""
    combined_exclusions = list(exclude_titles) + _recent_job_titles(db)
    return search_guided_topics(
        query=q,
        genre=genre or "ai_tech",
        exclude_titles=combined_exclusions,
        limit=limit,
    )


@router.post("/scout/search")
def guided_search_post(
    req: GuidedSearchRequest,
    db: Session = Depends(get_db),
) -> list[dict[str, Any]]:
    """Guided keyword search synthesizing 4-5 distinct video angles for a topic."""
    combined_exclusions = list(req.exclude_titles) + _recent_job_titles(db)
    return search_guided_topics(
        query=req.query,
        genre=req.genre or "ai_tech",
        exclude_titles=combined_exclusions,
        limit=req.limit,
    )


@router.get("/scout", response_model=list[TopicCandidate])
def scout_trending(
    genre: Genre | None = Query(default=None),
    limit: int = Query(default=8, ge=1, le=20),
    exclude_titles: list[str] = Query(default_factory=list),
    db: Session = Depends(get_db),
) -> list[TopicCandidate]:
    """Scan all 4 editorial pillars (or a single pillar) for live trending stories."""
    combined_exclusions = list(exclude_titles) + _recent_job_titles(db)
    return discover_anomalies(
        max_candidates=limit,
        genre=genre,
        exclude_titles=combined_exclusions,
    )


@router.post("/scout", response_model=list[TopicCandidate])
def scout_trending_post(
    req: ScoutRequest,
    db: Session = Depends(get_db),
) -> list[TopicCandidate]:
    """Scan trending stories while excluding previously seen/dismissed/generated titles."""
    combined_exclusions = list(req.exclude_titles) + _recent_job_titles(db)
    return discover_anomalies(
        max_candidates=req.limit,
        genre=req.genre,
        exclude_titles=combined_exclusions,
    )


@router.post("/jobs", response_model=JobResponse)
def create_job(req: CreateJobRequest, db: Session = Depends(get_db)) -> JobResponse:
    """Create a VideoJob and dispatch to GitHub Actions (cloud) or local worker thread."""
    slug = "".join(c if c.isalnum() else "_" for c in req.topic.lower()).strip("_")[:40]
    clean_urls = [u.strip() for u in req.source_urls if u and u.strip()]
    clean_query = req.search_query.strip()
    job = VideoJob(
        video_id=f"topic_{slug or 'macro'}",
        topic=req.topic,
        genre=req.genre,
        aspect_ratio=req.aspect_ratio,
        status="SCOUTING",
        search_query=clean_query or None,
        source_urls_json=json.dumps(clean_urls) if clean_urls else None,
        scheduled_publish_at=req.scheduled_publish_at,
    )
    db.add(job)
    db.commit()
    db.refresh(job)

    if is_github_cloud_configured():
        dispatch_render_workflow(
            job_id=job.id,
            aspect_ratio=req.aspect_ratio,
            genre=req.genre,
            topic=req.topic,
            mode="render",
        )
    else:
        worker = threading.Thread(
            target=_run_local_job_pipeline,
            args=(
                job.id,
                req.topic,
                req.genre,
                req.aspect_ratio,
                req.target_seconds,
                req.mock_audio,
                clean_urls,
                clean_query,
            ),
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


@router.post("/jobs/{job_id}/cancel", response_model=JobResponse)
def cancel_job(job_id: str, db: Session = Depends(get_db)) -> JobResponse:
    """Cancel an active/queued job and stop its GitHub Actions workflow run."""
    job = db.get(VideoJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    if job.status in ("SCOUTING", "SCRIPTING", "AUDIO_SYNC", "RENDERING", "QUEUED"):
        if is_github_cloud_configured():
            cancel_github_workflow_run(job.github_run_id)
        job.status = "CANCELLED"
        db.commit()
        db.refresh(job)
    return _job_to_response(job)


@router.patch("/jobs/{job_id}/schedule", response_model=JobResponse)
def update_job_schedule(
    job_id: str,
    req: ScheduleUpdateRequest,
    db: Session = Depends(get_db),
) -> JobResponse:
    """Set or clear scheduled_publish_at for a VideoJob."""
    job = db.get(VideoJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    job.scheduled_publish_at = req.scheduled_publish_at
    db.commit()
    db.refresh(job)
    return _job_to_response(job)


@router.delete("/jobs/{job_id}")
def delete_job(job_id: str, db: Session = Depends(get_db)) -> dict[str, Any]:
    """Delete a single VideoJob from the database."""
    job = db.get(VideoJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    db.delete(job)
    db.commit()
    return {"deleted": 1, "id": job_id}


@router.delete("/jobs")
def clear_jobs(
    scope: Literal["inactive", "all"] = Query(default="inactive"),
    db: Session = Depends(get_db),
) -> dict[str, int]:
    """Bulk-delete completed/cancelled/failed jobs (or all jobs)."""
    if scope == "all":
        count = db.query(VideoJob).delete()
    else:
        inactive_statuses = ("PUBLISHED", "APPROVED", "REJECTED", "CANCELLED", "FAILED")
        count = db.query(VideoJob).filter(VideoJob.status.in_(inactive_statuses)).delete(
            synchronize_session=False
        )
    db.commit()
    return {"deleted": int(count or 0)}


@router.post("/jobs/{job_id}/{decision}", response_model=JobResponse)
def decide_job(
    job_id: str,
    decision: Literal["approve", "reject"],
    db: Session = Depends(get_db),
) -> JobResponse:
    """Approve & publish or reject a VideoJob."""
    job = db.get(VideoJob, job_id)
    if not job:
        raise HTTPException(status_code=404, detail="Job not found")
    process_callback_query(f"{decision}:{job_id}", db)
    db.refresh(job)
    return _job_to_response(job)


@router.post("/telegram/webhook")
async def telegram_webhook(
    request: Request,
    db: Session = Depends(get_db),
    x_telegram_bot_api_secret_token: str | None = Header(default=None),
) -> dict[str, Any]:
    """Receive Telegram webhook updates (verified by X-Telegram-Bot-Api-Secret-Token)."""
    if settings.telegram_webhook_secret:
        if x_telegram_bot_api_secret_token != settings.telegram_webhook_secret:
            raise HTTPException(status_code=403, detail="Invalid Telegram webhook secret")

    payload = await request.json()
    if not settings.telegram_bot_token:
        return {"ok": True, "ignored": "TELEGRAM_BOT_TOKEN unset"}

    bot = Bot(token=settings.telegram_bot_token)
    update = Update.de_json(payload, bot)
    if update and update.callback_query and update.callback_query.data:
        query = update.callback_query
        alert_text, updated_caption = process_callback_query(query.data, db)
        await bot.answer_callback_query(callback_query_id=query.id, text=alert_text[:200])
        if updated_caption and query.message:
            job_id = query.data.split(":", 1)[1] if ":" in query.data else ""
            try:
                await bot.edit_message_caption(
                    chat_id=query.message.chat_id,
                    message_id=query.message.message_id,
                    caption=updated_caption,
                    reply_markup=build_approval_keyboard(job_id) if job_id else None,
                )
            except Exception as exc:
                logger.debug("Webhook edit_message_caption skipped: %s", exc)
    return {"ok": True}
