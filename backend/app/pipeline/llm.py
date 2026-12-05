"""Resilient Google GenAI helper with jittered backoff and automatic model fallback."""

from __future__ import annotations

import logging
import random
import time
from typing import Any

from google import genai
from google.genai import errors as genai_errors
from google.genai import types

logger = logging.getLogger(__name__)

FALLBACK_MODELS: tuple[str, ...] = (
    "gemini-3.8-flash",
    "gemini-3.5-flash-lite",
    "gemini-3.1-flash-lite",
)


def _is_retryable_client_error(exc: genai_errors.ClientError) -> bool:
    code = getattr(exc, "code", None)
    if code == 429:
        return True
    return "429" in str(exc) or "RESOURCE_EXHAUSTED" in str(exc)


def generate_with_fallback(
    client: genai.Client,
    *,
    model: str,
    contents: Any,
    config: types.GenerateContentConfig | None = None,
    max_retries_per_model: int = 2,
    base_delay_seconds: float = 0.8,
) -> types.GenerateContentResponse:
    """Call client.models.generate_content with jittered retry & model fallback on 429/500/503."""
    ordered_models: list[str] = []
    for candidate in (model, *FALLBACK_MODELS):
        if candidate and candidate not in ordered_models:
            ordered_models.append(candidate)

    last_exc: Exception | None = None
    for model_name in ordered_models:
        for attempt in range(max_retries_per_model):
            try:
                return client.models.generate_content(
                    model=model_name,
                    contents=contents,
                    config=config,
                )
            except genai_errors.ServerError as exc:
                last_exc = exc
                delay = base_delay_seconds * (2**attempt) + random.uniform(0.1, 0.6)
                logger.warning(
                    "Gemini ServerError on %s (attempt %d/%d): %s — retrying in %.2fs",
                    model_name,
                    attempt + 1,
                    max_retries_per_model,
                    exc,
                    delay,
                )
                time.sleep(delay)
            except genai_errors.ClientError as exc:
                if not _is_retryable_client_error(exc):
                    raise
                last_exc = exc
                delay = base_delay_seconds * (2**attempt) + random.uniform(0.1, 0.6)
                logger.warning(
                    "Gemini 429/rate-limit on %s (attempt %d/%d): %s — retrying in %.2fs",
                    model_name,
                    attempt + 1,
                    max_retries_per_model,
                    exc,
                    delay,
                )
                time.sleep(delay)

    assert last_exc is not None
    raise last_exc
