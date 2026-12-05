"""YouTube Data API v3 OAuth2 auto-publisher."""

from __future__ import annotations

import logging
from datetime import datetime, timezone
from pathlib import Path
from typing import Any

import httpx
from google.oauth2.credentials import Credentials
from googleapiclient.discovery import build
from googleapiclient.http import MediaFileUpload

from app.core.config import settings
from app.models.video import VideoJob
from app.schemas.storyboard import VideoStoryboard

logger = logging.getLogger(__name__)


def build_youtube_insert_body(
    job: VideoJob,
    storyboard: VideoStoryboard | None = None,
    privacy_status: str | None = None,
) -> dict[str, Any]:
    """Build the YouTube videos.insert request body with synthetic media disclosure."""
    raw_title = storyboard.title if storyboard else job.topic
    title = raw_title[:100]
    if job.aspect_ratio == "9:16" and "#shorts" not in title.lower():
        if len(title) <= 92:
            title = f"{title} #Shorts"

    desc = (storyboard.description if storyboard else job.description) or job.topic
    tags = list(storyboard.tags) if storyboard else [job.genre, "macro", "finance"]
    if job.aspect_ratio == "9:16" and "Shorts" not in tags:
        tags.append("Shorts")

    status_payload: dict[str, Any] = {
        "privacyStatus": privacy_status or settings.yt_default_privacy or "private",
        "selfDeclaredMadeForKids": False,
        "containsSyntheticMedia": True,
    }

    if job.scheduled_publish_at is not None:
        sched = job.scheduled_publish_at
        if sched.tzinfo is None:
            sched = sched.replace(tzinfo=timezone.utc)
        else:
            sched = sched.astimezone(timezone.utc)
        if sched > datetime.now(timezone.utc):
            status_payload["privacyStatus"] = "private"
            status_payload["publishAt"] = sched.strftime("%Y-%m-%dT%H:%M:%SZ")

    return {
        "snippet": {
            "title": title,
            "description": f"{desc}\n\nData sources: FRED, SEC EDGAR, market feeds.",
            "tags": tags[:15],
            "categoryId": "27",  # Education
        },
        "status": status_payload,
    }


def _get_youtube_service():
    if not (settings.yt_client_id and settings.yt_client_secret and settings.yt_refresh_token):
        raise RuntimeError(
            "YT_CLIENT_ID, YT_CLIENT_SECRET, and YT_REFRESH_TOKEN must be set for YouTube upload."
        )
    creds = Credentials(
        token=None,
        refresh_token=settings.yt_refresh_token,
        token_uri="https://oauth2.googleapis.com/token",
        client_id=settings.yt_client_id,
        client_secret=settings.yt_client_secret,
        scopes=[
            "https://www.googleapis.com/auth/youtube.upload",
            "https://www.googleapis.com/auth/youtube.force-ssl",
        ],
    )
    return build("youtube", "v3", credentials=creds, cache_discovery=False)


def _reply_telegram(message: str) -> None:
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
        logger.warning("Failed to send Telegram publish confirmation: %s", exc)


def upload_to_youtube(
    job: VideoJob,
    mp4_path: Path,
    thumb_path: Path | None = None,
    storyboard: VideoStoryboard | None = None,
) -> str:
    """Resumably upload MP4, set selected thumbnail, post engagement comment, and notify Telegram."""
    youtube = _get_youtube_service()
    body = build_youtube_insert_body(job, storyboard=storyboard)

    media = MediaFileUpload(
        str(mp4_path),
        mimetype="video/mp4",
        chunksize=1024 * 1024,
        resumable=True,
    )
    request = youtube.videos().insert(part="snippet,status", body=body, media_body=media)

    response = None
    while response is None:
        _status, response = request.next_chunk()

    video_id: str = response["id"]
    logger.info("Uploaded YouTube video id=%s for job=%s", video_id, job.id)

    if thumb_path and thumb_path.exists():
        youtube.thumbnails().set(
            videoId=video_id,
            media_body=MediaFileUpload(str(thumb_path), mimetype="image/png"),
        ).execute()
        logger.info("Set custom thumbnail %s on video %s", thumb_path.name, video_id)

    # Post engagement / CTA comment
    cta_text = (
        f"What macro signal should we break down next? Drop a ticker or FRED series below! "
        f"[{job.genre}]"
    )
    try:
        youtube.commentThreads().insert(
            part="snippet",
            body={
                "snippet": {
                    "videoId": video_id,
                    "topLevelComment": {"snippet": {"textOriginal": cta_text}},
                }
            },
        ).execute()
    except Exception as exc:
        logger.warning("Comment insert skipped for %s: %s", video_id, exc)

    job.youtube_video_id = video_id
    job.status = "PUBLISHED"

    live_url = (
        f"https://youtube.com/shorts/{video_id}"
        if job.aspect_ratio == "9:16"
        else f"https://www.youtube.com/watch?v={video_id}"
    )
    _reply_telegram(f"Published to YouTube!\n{body['snippet']['title']}\n{live_url}")
    return video_id
