"""SQLAlchemy engine and session factory (SQLite local default, PostgreSQL/Neon compatible)."""

from sqlalchemy import create_engine, inspect, text
from sqlalchemy.orm import DeclarativeBase, sessionmaker

from app.core.config import settings

_raw_db_url = settings.database_url
if _raw_db_url.startswith("postgres://"):
    _db_url = _raw_db_url.replace("postgres://", "postgresql+psycopg://", 1)
elif _raw_db_url.startswith("postgresql://"):
    _db_url = _raw_db_url.replace("postgresql://", "postgresql+psycopg://", 1)
else:
    _db_url = _raw_db_url

_is_sqlite = _db_url.startswith("sqlite")
_connect_args = {"check_same_thread": False} if _is_sqlite else {}

engine = create_engine(
    _db_url,
    connect_args=_connect_args,
    pool_pre_ping=True,
    pool_recycle=240,
)
SessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=engine)


class Base(DeclarativeBase):
    """Base class for SQLAlchemy ORM models."""


def ensure_sqlite_schema() -> None:
    """Create tables and safely add any missing columns on SQLite or Postgres (Neon)."""
    Base.metadata.create_all(bind=engine)
    if _is_sqlite:
        inspector = inspect(engine)
        if "video_jobs" not in inspector.get_table_names():
            return
        existing = {col["name"] for col in inspector.get_columns("video_jobs")}
        sqlite_migrations = {
            "hook_badge": "VARCHAR(128)",
            "description": "TEXT",
            "selected_thumbnail_index": "INTEGER DEFAULT 0",
            "artifact_tag": "VARCHAR(128)",
            "github_run_id": "VARCHAR(64)",
            "search_query": "VARCHAR(256)",
            "source_urls_json": "TEXT",
            "scheduled_publish_at": "DATETIME",
            "youtube_video_id": "VARCHAR(64)",
        }
        with engine.begin() as conn:
            for col_name, col_type in sqlite_migrations.items():
                if col_name not in existing:
                    conn.execute(text(f"ALTER TABLE video_jobs ADD COLUMN {col_name} {col_type}"))
    else:
        pg_migrations = [
            "ALTER TABLE video_jobs ADD COLUMN IF NOT EXISTS hook_badge VARCHAR(128)",
            "ALTER TABLE video_jobs ADD COLUMN IF NOT EXISTS description TEXT",
            "ALTER TABLE video_jobs ADD COLUMN IF NOT EXISTS selected_thumbnail_index INTEGER DEFAULT 0",
            "ALTER TABLE video_jobs ADD COLUMN IF NOT EXISTS artifact_tag VARCHAR(128)",
            "ALTER TABLE video_jobs ADD COLUMN IF NOT EXISTS github_run_id VARCHAR(64)",
            "ALTER TABLE video_jobs ADD COLUMN IF NOT EXISTS search_query VARCHAR(256)",
            "ALTER TABLE video_jobs ADD COLUMN IF NOT EXISTS source_urls_json TEXT",
            "ALTER TABLE video_jobs ADD COLUMN IF NOT EXISTS scheduled_publish_at TIMESTAMPTZ",
            "ALTER TABLE video_jobs ADD COLUMN IF NOT EXISTS youtube_video_id VARCHAR(64)",
        ]
        with engine.begin() as conn:
            for stmt in pg_migrations:
                conn.execute(text(stmt))
