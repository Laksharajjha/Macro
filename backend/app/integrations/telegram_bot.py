"""Telegram Control Plane: 480p preview compression, approval cards, webhook & polling handlers."""

from __future__ import annotations

import logging
import os
import subprocess
import tempfile
from pathlib import Path

from sqlalchemy.orm import Session
from telegram import (
    Bot,
    InlineKeyboardButton,
    InlineKeyboardMarkup,
    InputMediaPhoto,
    Update,
)
from telegram.ext import ContextTypes

from app.core.config import settings
from app.integrations.github_dispatch import (
    dispatch_render_workflow,
    is_github_cloud_configured,
)
from app.integrations.youtube import upload_to_youtube
from app.models.video import VideoJob
from app.pipeline.audio import _find_ffmpeg
from app.schemas.storyboard import VideoStoryboard

logger = logging.getLogger(__name__)

_REPO_ROOT = Path(__file__).resolve().parents[3]


def compress_preview_480p(input_mp4: Path, output_mp4: Path) -> Path:
    """Compress MP4 to <=45MB 480p preview for Telegram's 50MB bot upload limit."""
    ffmpeg = _find_ffmpeg()
    env = os.environ.copy()
    ffmpeg_dir = str(Path(ffmpeg).parent)
    existing_dyld = env.get("DYLD_LIBRARY_PATH", "")
    env["DYLD_LIBRARY_PATH"] = f"{ffmpeg_dir}:{existing_dyld}" if existing_dyld else ffmpeg_dir

    output_mp4.parent.mkdir(parents=True, exist_ok=True)
    cmd = [
        ffmpeg,
        "-y",
        "-i",
        str(input_mp4),
        "-vf",
        "scale=-2:854",
        "-c:v",
        "libx264",
        "-crf",
        "28",
        "-preset",
        "veryfast",
        "-c:a",
        "aac",
        "-b:a",
        "96k",
        str(output_mp4),
    ]
    subprocess.run(cmd, check=True, capture_output=True, env=env)
    return output_mp4


def build_approval_keyboard(job_id: str) -> InlineKeyboardMarkup:
    """Build inline approval keyboard for Telegram preview card."""
    return InlineKeyboardMarkup(
        [
            [
                InlineKeyboardButton("✅ Approve & Publish", callback_data=f"approve:{job_id}"),
                InlineKeyboardButton("🖼️ Swap Thumb (0/1)", callback_data=f"swap_thumb:{job_id}"),
            ],
            [
                InlineKeyboardButton("🔄 Regen Script", callback_data=f"regen:{job_id}"),
                InlineKeyboardButton("❌ Reject", callback_data=f"reject:{job_id}"),
            ],
        ]
    )


def format_approval_caption(
    job: VideoJob,
    storyboard: VideoStoryboard | None = None,
) -> str:
    """Format concise Telegram caption with title, genre, hook badge, thumb index, and description."""
    title = (storyboard.title if storyboard else job.topic)[:120]
    hook = (storyboard.hook_badge if storyboard else job.hook_badge) or "N/A"
    desc = ((storyboard.description if storyboard else job.description) or "")[:360]
    return (
        f"🎬 {title}\n"
        f"• Genre: {job.genre} | Format: {job.aspect_ratio}\n"
        f"• Hook Badge: {hook}\n"
        f"• Selected Thumb: #{job.selected_thumbnail_index}\n"
        f"• Status: {job.status}\n\n"
        f"{desc}"
    )[:1024]


async def send_approval_preview(
    job: VideoJob,
    mp4_path: Path,
    thumb_0: Path,
    thumb_1: Path,
    storyboard: VideoStoryboard | None = None,
) -> None:
    """Compress preview MP4 and send thumbnails + approval card to ADMIN_TELEGRAM_CHAT_ID."""
    if not settings.telegram_bot_token or not settings.admin_telegram_chat_id:
        logger.info("Telegram credentials not configured; skipping preview dispatch.")
        return

    bot = Bot(token=settings.telegram_bot_token)
    chat_id = settings.admin_telegram_chat_id
    caption = format_approval_caption(job, storyboard=storyboard)
    keyboard = build_approval_keyboard(job.id)

    # Send both thumbnails as a media group
    photos = []
    for idx, tp in enumerate((thumb_0, thumb_1)):
        if tp.exists():
            photos.append(
                InputMediaPhoto(
                    media=tp.read_bytes(),
                    caption=f"Thumb #{idx}" if idx == 0 else None,
                )
            )
    if photos:
        await bot.send_media_group(chat_id=chat_id, media=photos)

    # Compress to 480p preview (<=45MB) and send with inline approval keyboard
    with tempfile.TemporaryDirectory() as tmpdir:
        preview_path = Path(tmpdir) / f"{job.video_id}_preview.mp4"
        compress_preview_480p(mp4_path, preview_path)
        size_mb = preview_path.stat().st_size / (1024 * 1024)
        logger.info("Sending Telegram 480p preview (%.2f MB) for job %s", size_mb, job.id)
        with preview_path.open("rb") as vf:
            await bot.send_video(
                chat_id=chat_id,
                video=vf,
                caption=caption,
                reply_markup=keyboard,
                supports_streaming=True,
            )


def process_callback_query(callback_data: str, db: Session) -> tuple[str, str | None]:
    """Process Telegram inline button callback against VideoJob in DB."""
    if ":" not in callback_data:
        return "Invalid callback action.", None

    action, job_id = callback_data.split(":", 1)
    job = db.get(VideoJob, job_id)
    if not job:
        return f"Job {job_id} not found.", None

    storyboard = (
        VideoStoryboard.model_validate_json(job.storyboard_json)
        if job.storyboard_json
        else None
    )

    if action == "swap_thumb":
        job.selected_thumbnail_index = 1 - int(job.selected_thumbnail_index or 0)
        db.commit()
        db.refresh(job)
        return (
            f"Swapped to Thumbnail #{job.selected_thumbnail_index}",
            format_approval_caption(job, storyboard=storyboard),
        )

    if action == "reject":
        job.status = "REJECTED"
        db.commit()
        db.refresh(job)
        return "Job rejected.", format_approval_caption(job, storyboard=storyboard)

    if action == "regen":
        job.status = "REGEN_REQUESTED"
        db.commit()
        db.refresh(job)
        if is_github_cloud_configured():
            dispatch_render_workflow(
                job_id=job.id,
                aspect_ratio=job.aspect_ratio,
                genre=job.genre,
                topic=job.topic,
                mode="render",
            )
        return "Regeneration requested!", format_approval_caption(job, storyboard=storyboard)

    if action == "approve":
        job.status = "APPROVED"
        db.commit()
        db.refresh(job)

        local_mp4 = (_REPO_ROOT / "renderer" / job.video_path) if job.video_path else None
        if local_mp4 and local_mp4.exists():
            thumb_rel = (
                job.thumb_1_path
                if job.selected_thumbnail_index == 1 and job.thumb_1_path
                else job.thumb_0_path
            )
            thumb_path = (_REPO_ROOT / "renderer" / "public" / thumb_rel) if thumb_rel else None
            yt_id = upload_to_youtube(job, local_mp4, thumb_path=thumb_path, storyboard=storyboard)
            db.commit()
            db.refresh(job)
            return (
                f"Published to YouTube: {yt_id}",
                format_approval_caption(job, storyboard=storyboard),
            )

        if is_github_cloud_configured():
            dispatch_render_workflow(
                job_id=job.id,
                aspect_ratio=job.aspect_ratio,
                genre=job.genre,
                topic=job.topic,
                mode="publish",
            )
            return (
                "Approved! Dispatched cloud YouTube publish.",
                format_approval_caption(job, storyboard=storyboard),
            )

        return (
            "Approved (no local MP4 or GitHub cloud runner configured).",
            format_approval_caption(job, storyboard=storyboard),
        )

    return f"Unknown action: {action}", None


async def handle_ptb_callback(update: Update, context: ContextTypes.DEFAULT_TYPE) -> None:
    """python-telegram-bot CallbackQueryHandler for local polling mode."""
    query = update.callback_query
    if not query or not query.data:
        return

    from app.db.session import SessionLocal

    db = SessionLocal()
    try:
        alert_text, updated_caption = process_callback_query(query.data, db)
    finally:
        db.close()

    await query.answer(text=alert_text[:200], show_alert=False)
    if updated_caption and query.message:
        job_id = query.data.split(":", 1)[1] if ":" in query.data else ""
        try:
            await query.edit_message_caption(
                caption=updated_caption,
                reply_markup=build_approval_keyboard(job_id) if job_id else None,
            )
        except Exception as exc:
            logger.debug("Could not edit Telegram caption: %s", exc)
