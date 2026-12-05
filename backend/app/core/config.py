"""Application settings loaded from environment variables and optional .env file."""

import os
from dataclasses import dataclass
from pathlib import Path

from dotenv import load_dotenv

# Load .env from /backend/.env or repo root/.env if present
_BACKEND_DIR = Path(__file__).resolve().parents[2]
_ROOT_DIR = _BACKEND_DIR.parent
load_dotenv(_ROOT_DIR / ".env")
load_dotenv(_BACKEND_DIR / ".env")


@dataclass(frozen=True)
class Settings:
    database_url: str = os.getenv("DATABASE_URL", "sqlite:///./macro_pulse.db")
    redis_url: str = os.getenv("REDIS_URL", "redis://localhost:6379/0")
    celery_broker_url: str = os.getenv("CELERY_BROKER_URL", "redis://localhost:6379/0")
    celery_result_backend: str = os.getenv("CELERY_RESULT_BACKEND", "redis://localhost:6379/1")

    # Pipeline API keys & models
    gemini_api_key: str = os.getenv("GEMINI_API_KEY", "")
    gemini_model: str = os.getenv("GEMINI_MODEL", "gemini-3.8-flash")
    gemini_qa_model: str = os.getenv("GEMINI_QA_MODEL", "gemini-3.5-flash-lite")
    gemini_scout_model: str = os.getenv("GEMINI_SCOUT_MODEL", "gemini-3.5-flash-lite")
    fred_api_key: str = os.getenv("FRED_API_KEY", "")

    # TTS & Alignment
    tts_provider: str = os.getenv("TTS_PROVIDER", "edge")
    edge_tts_voice: str = os.getenv("EDGE_TTS_VOICE", "en-US-AndrewMultilingualNeural")
    edge_tts_rate: str = os.getenv("EDGE_TTS_RATE", "+5%")
    elevenlabs_api_key: str = os.getenv("ELEVENLABS_API_KEY", "")
    elevenlabs_voice_id: str = os.getenv("ELEVENLABS_VOICE_ID", "pNInz6obpgDQGcFmaJgB")

    # Telegram Control Plane
    telegram_bot_token: str = os.getenv("TELEGRAM_BOT_TOKEN", "")
    admin_telegram_chat_id: str = os.getenv("ADMIN_TELEGRAM_CHAT_ID", "")
    telegram_webhook_secret: str = os.getenv("TELEGRAM_WEBHOOK_SECRET", "")

    # Cloud Orchestration (Render + GitHub Actions)
    render_external_url: str = os.getenv("RENDER_EXTERNAL_URL", "")
    github_token: str = os.getenv("GITHUB_TOKEN", "")
    github_repo: str = os.getenv("GITHUB_REPO", "")

    # YouTube Data API v3
    yt_client_id: str = os.getenv("YT_CLIENT_ID", "")
    yt_client_secret: str = os.getenv("YT_CLIENT_SECRET", "")
    yt_refresh_token: str = os.getenv("YT_REFRESH_TOKEN", "")
    yt_default_privacy: str = os.getenv("YT_DEFAULT_PRIVACY", "private")

    sec_user_agent: str = os.getenv(
        "SEC_USER_AGENT", "MacroPulseFactory/1.0 (research@macropulse.local)"
    )


settings = Settings()
