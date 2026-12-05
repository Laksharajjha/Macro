"""Keyless copyright-safe media sourcing via Wikimedia Commons & Openverse."""

from __future__ import annotations

import hashlib
import io
import logging
import re
from pathlib import Path
from typing import Any

import httpx
from PIL import Image

from app.core.config import settings

logger = logging.getLogger(__name__)

_WIKIMEDIA_API = "https://commons.wikimedia.org/w/api.php"
_OPENVERSE_API = "https://api.openverse.org/v1/images/"
_ALLOWED_MIME = {"image/jpeg", "image/png", "image/webp"}
_MIN_WIDTH = 800
_MAX_OUTPUT_WIDTH = 1440


def _strip_html(raw: str) -> str:
    return re.sub(r"<[^>]+>", "", raw or "").strip()


def _safe_filename(query: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", query.lower()).strip("_")[:40] or "media"
    digest = hashlib.sha1(query.encode("utf-8")).hexdigest()[:8]
    return f"{slug}_{digest}.jpg"


def _search_wikimedia(query: str, headers: dict[str, str]) -> dict[str, str] | None:
    params = {
        "action": "query",
        "format": "json",
        "generator": "search",
        "gsrnamespace": "6",
        "gsrsearch": query,
        "gsrlimit": "8",
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
    }
    with httpx.Client(timeout=15.0, headers=headers, follow_redirects=True) as client:
        resp = client.get(_WIKIMEDIA_API, params=params)
        resp.raise_for_status()
        pages: dict[str, Any] = resp.json().get("query", {}).get("pages", {})

    candidates: list[tuple[int, dict[str, str]]] = []
    for page in pages.values():
        infos = page.get("imageinfo") or []
        if not infos:
            continue
        info = infos[0]
        mime = (info.get("mime") or "").lower()
        width = int(info.get("width") or 0)
        url = info.get("url") or ""
        if mime not in _ALLOWED_MIME or width < _MIN_WIDTH or not url:
            continue
        meta = info.get("extmetadata") or {}
        artist = _strip_html(meta.get("Artist", {}).get("value", ""))
        license_name = _strip_html(meta.get("LicenseShortName", {}).get("value", "")) or "Wikimedia Commons"
        caption = _strip_html(meta.get("ImageDescription", {}).get("value", "")) or page.get("title", "").replace("File:", "")
        credit = f"{artist} ({license_name})" if artist else license_name
        candidates.append((width, {"url": url, "caption": caption[:160], "credit": credit[:100]}))

    if not candidates:
        return None
    candidates.sort(key=lambda x: x[0], reverse=True)
    return candidates[0][1]


def _search_openverse(query: str, headers: dict[str, str]) -> dict[str, str] | None:
    params = {
        "q": query,
        "license_type": "commercial",
        "page_size": "8",
    }
    with httpx.Client(timeout=15.0, headers=headers, follow_redirects=True) as client:
        resp = client.get(_OPENVERSE_API, params=params)
        resp.raise_for_status()
        results: list[dict[str, Any]] = resp.json().get("results", [])

    for item in results:
        url = item.get("url") or ""
        width = int(item.get("width") or 0)
        if not url or (width and width < _MIN_WIDTH):
            continue
        creator = (item.get("creator") or "").strip()
        lic = (item.get("license") or "CC").upper()
        credit = f"{creator} ({lic})" if creator else f"Openverse ({lic})"
        caption = (item.get("title") or query)[:160]
        return {"url": url, "caption": caption, "credit": credit[:100]}
    return None


def _download_and_optimize_jpeg(url: str, dest_path: Path, headers: dict[str, str]) -> None:
    with httpx.Client(timeout=20.0, headers=headers, follow_redirects=True) as client:
        resp = client.get(url)
        resp.raise_for_status()
        raw_bytes = resp.content

    with Image.open(io.BytesIO(raw_bytes)) as img:
        if img.mode not in ("RGB", "L"):
            img = img.convert("RGB")
        elif img.mode == "L":
            img = img.convert("RGB")
        if img.width > _MAX_OUTPUT_WIDTH:
            ratio = _MAX_OUTPUT_WIDTH / float(img.width)
            new_h = max(1, int(round(img.height * ratio)))
            img = img.resize((_MAX_OUTPUT_WIDTH, new_h), Image.Resampling.LANCZOS)
        dest_path.parent.mkdir(parents=True, exist_ok=True)
        img.save(dest_path, format="JPEG", quality=88, optimize=True)


def fetch_beat_image(query: str, dest_dir: Path) -> dict[str, str] | None:
    """Fetch a copyright-safe editorial image (>=800px) from Wikimedia Commons or Openverse."""
    if not query or not query.strip():
        return None

    headers = {"User-Agent": settings.sec_user_agent or "MacroPulseFactory/1.0"}
    hit: dict[str, str] | None = None

    try:
        hit = _search_wikimedia(query, headers)
    except Exception as exc:
        logger.debug("Wikimedia search failed for %r: %s", query, exc)

    if hit is None:
        try:
            hit = _search_openverse(query, headers)
        except Exception as exc:
            logger.debug("Openverse search failed for %r: %s", query, exc)

    if hit is None:
        return None

    dest_path = dest_dir / _safe_filename(query)
    try:
        _download_and_optimize_jpeg(hit["url"], dest_path, headers)
    except Exception as exc:
        logger.warning("Failed downloading/optimizing image %s: %s", hit["url"], exc)
        return None

    return {
        "local_path": str(dest_path),
        "caption": hit["caption"],
        "credit": hit["credit"],
    }
