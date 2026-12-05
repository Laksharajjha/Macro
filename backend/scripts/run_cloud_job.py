"""GitHub Actions cloud worker: render (Scout->Script->Audio->MP4->Release->Telegram) & publish (YouTube)."""

from __future__ import annotations

import argparse
import asyncio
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
    db = SessionLocal()
    try:
        job = db.get(VideoJob, job_id) if job_id else None

        # 1. Data Scout
        if topic.strip():
            candidate = build_topic_candidate_for_query(
                topic.strip(), genre=genre or "macro_markets"
            )
        else:
            candidates = discover_anomalies(max_candidates=5, genre=genre)
            if not candidates:
                raise RuntimeError("discover_anomalies() returned no candidates.")
            candidate = candidates[0]

        if not job:
            job = VideoJob(
                video_id=candidate.topic_id,
                topic=candidate.title,
                genre=candidate.genre,
                aspect_ratio=aspect_ratio,
                status="SCOUTING",
                github_run_id=os.getenv("GITHUB_RUN_ID") or None,
            )
            db.add(job)
            db.commit()
            db.refresh(job)
        else:
            job.video_id = candidate.topic_id
            job.genre = candidate.genre
            job.aspect_ratio = aspect_ratio
            job.github_run_id = os.getenv("GITHUB_RUN_ID") or job.github_run_id
            job.status = "SCRIPTING"
            db.commit()

        # 2. Analyst & QA Schema Validation
        target_seconds = 48 if aspect_ratio == "9:16" else 360
        storyboard = generate_storyboard(
            candidate,
            target_seconds=target_seconds,
            aspect_ratio=aspect_ratio,
        )
        # Validate roundtrip strictly before rendering
        VideoStoryboard.model_validate_json(storyboard.model_dump_json(by_alias=True))

        job.hook_badge = storyboard.hook_badge
        job.description = storyboard.description
        job.status = "AUDIO_SYNC"
        db.commit()

        # 3. Voice & Alignment
        storyboard = synthesize_and_align(storyboard, mock_audio=False)
        job.storyboard_json = storyboard.model_dump_json(by_alias=True, indent=2)
        job.status = "RENDERING"
        db.commit()

        # 4. Thumbnails + Remotion MP4 Render
        t0_rel, t1_rel = generate_thumbnails(storyboard)
        t0_path = _RENDERER_DIR / "public" / t0_rel
        t1_path = _RENDERER_DIR / "public" / t1_rel

        storyboard_path = _RENDERER_DIR / "public" / "sample_storyboard.json"
        storyboard_path.write_text(job.storyboard_json, encoding="utf-8")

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

        # 5. Upload temporary release artifacts for cloud publish
        artifact_tag = f"job-{job.id}"
        if is_github_cloud_configured():
            upload_release_artifacts(artifact_tag, [mp4_path, t0_path, t1_path])
            job.artifact_tag = artifact_tag

        job.video_path = out_rel
        job.thumb_0_path = t0_rel
        job.thumb_1_path = t1_rel
        job.status = "AWAITING_APPROVAL"
        db.commit()
        db.refresh(job)

        # 6. Send Telegram preview card
        asyncio.run(
            send_approval_preview(
                job=job,
                mp4_path=mp4_path,
                thumb_0=t0_path,
                thumb_1=t1_path,
                storyboard=storyboard,
            )
        )
        logger.info("Cloud render complete for job %s (status=AWAITING_APPROVAL)", job.id)
        return 0
    except Exception as exc:
        logger.exception("Cloud render failed")
        if job_id:
            j = db.get(VideoJob, job_id)
            if j:
                j.status = "FAILED"
                j.error_message = str(exc)
                db.commit()
        raise
    finally:
        db.close()


def run_publish_mode(job_id: str) -> int:
    if not job_id:
        raise ValueError("--job-id is required for publish mode")
    db = SessionLocal()
    try:
        job = db.get(VideoJob, job_id)
        if not job:
            raise RuntimeError(f"VideoJob {job_id} not found")

        storyboard = (
            VideoStoryboard.model_validate_json(job.storyboard_json)
            if job.storyboard_json
            else None
        )
        tag = job.artifact_tag or f"job-{job.id}"
        with tempfile.TemporaryDirectory() as tmpdir:
            assets = download_release_artifacts(tag, Path(tmpdir))
            mp4_files = [p for name, p in assets.items() if name.endswith(".mp4")]
            if not mp4_files:
                raise RuntimeError(f"No MP4 found in release {tag}")
            mp4_path = mp4_files[0]

            thumb_name = f"thumb_{job.selected_thumbnail_index}.png"
            thumb_path = assets.get(thumb_name) or assets.get("thumb_0.png")

            yt_id = upload_to_youtube(
                job=job,
                mp4_path=mp4_path,
                thumb_path=thumb_path,
                storyboard=storyboard,
            )
            db.commit()
            logger.info("Cloud publish complete: job=%s youtube_id=%s", job.id, yt_id)
        return 0
    finally:
        db.close()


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
