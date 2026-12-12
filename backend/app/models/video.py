"""VideoJob ORM model for tracking pipeline execution, Telegram approval, and YouTube publishing."""

from __future__ import annotations

import uuid
from datetime import datetime, timezone

from sqlalchemy import DateTime, Integer, String, Text
from sqlalchemy.orm import Mapped, mapped_column

from app.db.session import Base


def _utcnow() -> datetime:
    return datetime.now(timezone.utc)


class VideoJob(Base):
    """Tracks a video job through SCOUTING -> AWAITING_APPROVAL -> APPROVED -> PUBLISHED."""

    __tablename__ = "video_jobs"

    id: Mapped[str] = mapped_column(
        String(36), primary_key=True, default=lambda: str(uuid.uuid4())
    )
    video_id: Mapped[str] = mapped_column(String(128), index=True)
    topic: Mapped[str] = mapped_column(String(512))
    genre: Mapped[str] = mapped_column(String(64), default="markets")
    aspect_ratio: Mapped[str] = mapped_column(String(16), default="9:16")
    status: Mapped[str] = mapped_column(String(32), default="SCOUTING", index=True)
    hook_badge: Mapped[str | None] = mapped_column(String(128), nullable=True)
    description: Mapped[str | None] = mapped_column(Text, nullable=True)
    storyboard_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    video_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    thumb_0_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    thumb_1_path: Mapped[str | None] = mapped_column(String(512), nullable=True)
    selected_thumbnail_index: Mapped[int] = mapped_column(Integer, default=0)
    artifact_tag: Mapped[str | None] = mapped_column(String(128), nullable=True)
    github_run_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    search_query: Mapped[str | None] = mapped_column(String(256), nullable=True)
    source_urls_json: Mapped[str | None] = mapped_column(Text, nullable=True)
    scheduled_publish_at: Mapped[datetime | None] = mapped_column(
        DateTime(timezone=True), nullable=True
    )
    youtube_video_id: Mapped[str | None] = mapped_column(String(64), nullable=True)
    error_message: Mapped[str | None] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow
    )
    updated_at: Mapped[datetime] = mapped_column(
        DateTime(timezone=True), default=_utcnow, onupdate=_utcnow
    )
