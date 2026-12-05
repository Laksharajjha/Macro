"""Run Telegram bot in local polling mode for testing inline approval callbacks."""

from __future__ import annotations

import logging
import sys
from pathlib import Path

from telegram.ext import Application, CallbackQueryHandler

_BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from app.core.config import settings  # noqa: E402
from app.integrations.telegram_bot import handle_ptb_callback  # noqa: E402

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)


def main() -> int:
    if not settings.telegram_bot_token:
        raise RuntimeError("TELEGRAM_BOT_TOKEN must be set in backend/.env")
    application = Application.builder().token(settings.telegram_bot_token).build()
    application.add_handler(CallbackQueryHandler(handle_ptb_callback))
    logging.info("Starting Telegram bot in local polling mode...")
    application.run_polling()
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
