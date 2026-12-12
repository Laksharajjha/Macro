"""GitHub Actions cloud worker: render (Scout->Script->Audio->MP4->Release->Telegram) & publish (YouTube)."""

from __future__ import annotations

import argparse
import asyncio
import json
import logging
import os
import subprocess
import sys
import tempfile
from pathlib import Path

_BACKEND_DIR = Path(__file__).resolve().parents[1]
_REPO_ROOT = _BACKEND_DIR.parent
_RENDERER_DIR = _REPO_ROOT / "renderer"

if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from app.db.session import Base, SessionLocal, engine  # noqa: E402
from app.integrations.github_dispatch import (  # noqa: E402
    download_release_artifacts,
    is_github_cloud_configured,
    upload_release_artifacts,
)
from app.integrations.telegram_bot import send_approval_preview  # noqa: E402
from app.integrations.youtube import upload_to_youtube  # noqa: E402
from app.models.video import VideoJob  # noqa: E402
from app.pipeline.analyst import generate_storyboard  # noqa: E402
from app.pipeline.audio import synthesize_and_align  # noqa: E402
from app.pipeline.media_resolver import (  # noqa: E402
    get_last_media_resolution_stats,
    resolve_storyboard_media,
)
from app.pipeline.scout import (  # noqa: E402
    Genre,
    build_topic_candidate_for_query,
    discover_anomalies,
)
from app.pipeline.thumbnail import generate_thumbnails  # noqa: E402
from app.schemas.storyboard import AspectRatio, VideoStoryboard  # noqa: E402

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("run_cloud_job")


def run_render_mode(
    *,
    job_id: str,
    aspect_ratio: AspectRatio,
    genre: Genre | None,
    topic: str,
) -> int:
    Base.metadata.create_all(bind=engine)
    active_job_id = job_id

    # 1. Short-lived DB session: load or create VideoJob and mark RENDERING, then close before pipeline.
    with SessionLocal() as db:
        job = db.get(VideoJob, active_job_id) if active_job_id else None
        if not job:
            job = VideoJob(
                video_id="pending_cloud_job",
                topic=topic.strip() or "Auto-Discover Macro Signal",
                genre=genre or "markets",
                aspect_ratio=aspect_ratio,
                status="RENDERING",
                github_run_id=os.getenv("GITHUB_RUN_ID") or None,
            )
            db.add(job)
        else:
            job.aspect_ratio = aspect_ratio
            if genre:
                job.genre = genre
            if topic.strip():
                job.topic = topic.strip()
            job.github_run_id = os.getenv("GITHUB_RUN_ID") or job.github_run_id
            job.status = "RENDERING"
        db.commit()
        db.refresh(job)
        active_job_id = job.id
        job_topic = job.topic
        job_genre = job.genre
        job_search_query = job.search_query or ""
        try:
            job_source_urls: list[str] = json.loads(job.source_urls_json) if job.source_urls_json else []
        except Exception:
            job_source_urls = []

    try:
        # 2. Data Scout (no DB session open)
        if topic.strip():
            candidate = build_topic_candidate_for_query(
                topic.strip(), genre=genre or job_genre or "markets"
            )
        elif job_id and job_topic and job_topic != "Auto-Discover Macro Signal":
            candidate = build_topic_candidate_for_query(
                job_topic, genre=genre or job_genre or "markets"
            )
        else:
            candidates = discover_anomalies(max_candidates=5, genre=genre)
            if not candidates:
                raise RuntimeError("discover_anomalies() returned no candidates.")
            candidate = candidates[0]

        # 3. On-Demand Article Scrape + Analyst & QA Schema Validation (no DB session open)
        target_seconds = 48 if aspect_ratio == "9:16" else 360
        storyboard = generate_storyboard(
            candidate,
            target_seconds=target_seconds,
            aspect_ratio=aspect_ratio,
            source_urls=job_source_urls,
            search_query=job_search_query,
        )
        VideoStoryboard.model_validate_json(storyboard.model_dump_json(by_alias=True))

        # 4. Voice, Alignment & Keyless Media Resolution (no DB session open)
        storyboard = synthesize_and_align(storyboard, mock_audio=False)
        storyboard = resolve_storyboard_media(storyboard, active_job_id)
        media_stats = get_last_media_resolution_stats()
        logger.info(
            "Cloud job %s media resolution: %d icons, %d photos, %d fallbacks",
            active_job_id,
            media_stats["resolved_icons"],
            media_stats["resolved_photos"],
            media_stats["fallback_count"],
        )
        storyboard_json = storyboard.model_dump_json(by_alias=True, indent=2)

        # 5. Thumbnails + Remotion MP4 Render (no DB session open)
        t0_rel, t1_rel = generate_thumbnails(storyboard)
        t0_path = _RENDERER_DIR / "public" / t0_rel
        t1_path = _RENDERER_DIR / "public" / t1_rel

        storyboard_path = _RENDERER_DIR / "public" / "sample_storyboard.json"
        storyboard_path.write_text(storyboard_json, encoding="utf-8")

        suffix = "9x16" if aspect_ratio == "9:16" else "16x9"
        out_rel = f"out/{storyboard.video_id}_{suffix}.mp4"
        mp4_path = _RENDERER_DIR / out_rel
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

        # 6. Upload temporary release artifacts for cloud publish (no DB session open)
        artifact_tag = f"job-{active_job_id}"
        uploaded_tag: str | None = None
        if is_github_cloud_configured():
            upload_release_artifacts(artifact_tag, [mp4_path, t0_path, t1_path])
            uploaded_tag = artifact_tag

        # 7. Fresh short-lived DB session: persist outputs & mark AWAITING_APPROVAL
        with SessionLocal() as db:
            job = db.get(VideoJob, active_job_id)
            if not job:
                raise RuntimeError(f"VideoJob {active_job_id} disappeared during render")
            job.video_id = candidate.topic_id
            job.topic = candidate.title
            job.genre = candidate.genre
            job.aspect_ratio = aspect_ratio
            job.hook_badge = storyboard.hook_badge
            job.description = storyboard.description
            job.storyboard_json = storyboard_json
            job.video_path = out_rel
            job.thumb_0_path = t0_rel
            job.thumb_1_path = t1_rel
            if uploaded_tag:
                job.artifact_tag = uploaded_tag
            job.status = "AWAITING_APPROVAL"
            db.commit()
            db.refresh(job)
            db.expunge(job)

        # 8. Send Telegram preview card (DB connection closed)
        asyncio.run(
            send_approval_preview(
                job=job,
                mp4_path=mp4_path,
                thumb_0=t0_path,
                thumb_1=t1_path,
                storyboard=storyboard,
            )
        )
        logger.info("Cloud render complete for job %s (status=AWAITING_APPROVAL)", active_job_id)
        return 0
    except Exception as exc:
        logger.exception("Cloud render failed")
        if active_job_id:
            try:
                with SessionLocal() as err_db:
                    j = err_db.get(VideoJob, active_job_id)
                    if j:
                        j.status = "FAILED"
                        j.error_message = str(exc)
                        err_db.commit()
            except Exception:
                logger.exception("Failed to mark job %s as FAILED in DB", active_job_id)
        raise


def run_publish_mode(job_id: str) -> int:
    if not job_id:
        raise ValueError("--job-id is required for publish mode")

    # 1. Short-lived DB session: read job & storyboard metadata, then close before download/upload
    with SessionLocal() as db:
        job = db.get(VideoJob, job_id)
        if not job:
            raise RuntimeError(f"VideoJob {job_id} not found")
        storyboard = (
            VideoStoryboard.model_validate_json(job.storyboard_json)
            if job.storyboard_json
            else None
        )
        tag = job.artifact_tag or f"job-{job.id}"
        selected_thumb_idx = job.selected_thumbnail_index
        db.expunge(job)

    try:
        with tempfile.TemporaryDirectory() as tmpdir:
            assets = download_release_artifacts(tag, Path(tmpdir))
            mp4_files = [p for name, p in assets.items() if name.endswith(".mp4")]
            if not mp4_files:
                raise RuntimeError(f"No MP4 found in release {tag}")
            mp4_path = mp4_files[0]

            thumb_name = f"thumb_{selected_thumb_idx}.png"
            thumb_path = assets.get(thumb_name) or assets.get("thumb_0.png")

            yt_id = upload_to_youtube(
                job=job,
                mp4_path=mp4_path,
                thumb_path=thumb_path,
                storyboard=storyboard,
            )

        # 2. Fresh short-lived DB session: persist PUBLISHED status & youtube_video_id
        with SessionLocal() as db:
            persisted = db.get(VideoJob, job_id)
            if persisted:
                persisted.youtube_video_id = yt_id
                persisted.status = "PUBLISHED"
                db.commit()
        logger.info("Cloud publish complete: job=%s youtube_id=%s", job_id, yt_id)
        return 0
    except Exception as exc:
        logger.exception("Cloud publish failed for job %s", job_id)
        try:
            with SessionLocal() as err_db:
                j = err_db.get(VideoJob, job_id)
                if j:
                    j.status = "FAILED"
                    j.error_message = str(exc)
                    err_db.commit()
        except Exception:
            logger.exception("Failed to mark job %s as FAILED in DB", job_id)
        raise


def main() -> int:
    parser = argparse.ArgumentParser(description="Cloud Render & Publish Worker")
    parser.add_argument("--mode", choices=["render", "publish"], default="render")
    parser.add_argument("--job-id", type=str, default="")
    parser.add_argument("--aspect-ratio", choices=["9:16", "16:9"], default="9:16")
    parser.add_argument("--genre", type=str, default="")
    parser.add_argument("--topic", type=str, default="")
    args = parser.parse_args()

    if args.mode == "publish":
        return run_publish_mode(args.job_id)

    genre_val: Genre | None = args.genre.strip() or None  # type: ignore[assignment]
    return run_render_mode(
        job_id=args.job_id.strip(),
        aspect_ratio=args.aspect_ratio,  # type: ignore[arg-type]
        genre=genre_val,
        topic=args.topic,
    )


if __name__ == "__main__":
    raise SystemExit(main())
