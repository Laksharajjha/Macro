"""Keyless copyright-safe media sourcing via SimpleIcons SVG, Wikimedia Commons & Openverse."""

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

_SIMPLEICONS_CDN = "https://cdn.simpleicons.org"
_WIKIMEDIA_API = "https://commons.wikimedia.org/w/api.php"
_OPENVERSE_API = "https://api.openverse.org/v1/images/"
_ALLOWED_MIME = {"image/jpeg", "image/png", "image/webp"}
_MIN_WIDTH = 800
_MIN_HEIGHT = 450
_MIN_ASPECT = 0.45
_MAX_ASPECT = 2.5
_MAX_OUTPUT_WIDTH = 1440

SIMPLEICONS_SLUGS: dict[str, str] = {
    "openai": "openai",
    "chatgpt": "openai",
    "anthropic": "anthropic",
    "claude": "anthropic",
    "nvidia": "nvidia",
    "asml": "asml",
    "github": "github",
    "linux": "linux",
    "python": "python",
    "rust": "rust",
    "apple": "apple",
    "iphone": "apple",
    "amd": "amd",
    "intel": "intel",
    "tsmc": "tsmc",
    "meta": "meta",
    "google": "google",
    "gemini": "googlegemini",
    "microsoft": "microsoft",
    "azure": "microsoftazure",
    "amazon": "amazon",
    "aws": "amazonwebservices",
    "tesla": "tesla",
    "docker": "docker",
    "kubernetes": "kubernetes",
    "bitcoin": "bitcoin",
    "btc": "bitcoin",
    "ethereum": "ethereum",
    "eth": "ethereum",
    "solana": "solana",
    "cloudflare": "cloudflare",
    "databricks": "databricks",
    "snowflake": "snowflake",
    "palantir": "palantir",
    "qualcomm": "qualcomm",
    "broadcom": "broadcom",
    "arm": "arm",
    "samsung": "samsung",
    "youtube": "youtube",
    "mistral": "mistralai",
    "huggingface": "huggingface",
    "perplexity": "perplexity",
    "vercel": "vercel",
    "nextjs": "nextdotjs",
    "typescript": "typescript",
    "react": "react",
    "postgresql": "postgresql",
    "redis": "redis",
    "x": "x",
    "twitter": "x",
    "deepseek": "deepseek",
}


def resolve_simpleicon_slug(text: str) -> str | None:
    """Match a company or developer tool name to a SimpleIcons CDN slug."""
    tokens = re.findall(r"[a-z0-9]+", (text or "").lower())
    if not tokens:
        return None
    joined = "".join(tokens)
    if joined in SIMPLEICONS_SLUGS:
        return SIMPLEICONS_SLUGS[joined]
    for tok in tokens:
        if tok in SIMPLEICONS_SLUGS:
            return SIMPLEICONS_SLUGS[tok]
    return None


def fetch_brand_icon(
    query: str,
    dest_dir: Path,
    color_hex: str = "",
) -> dict[str, str] | None:
    """Download crisp vector brand/tool SVG locally from cdn.simpleicons.org/{slug}."""
    slug = resolve_simpleicon_slug(query)
    if not slug:
        return None

    clean_hex = (color_hex or "").strip().lstrip("#")
    url = f"{_SIMPLEICONS_CDN}/{slug}/{clean_hex}" if clean_hex else f"{_SIMPLEICONS_CDN}/{slug}"
    headers = {"User-Agent": settings.sec_user_agent or "MacroPulseFactory/1.0"}

    try:
        with httpx.Client(timeout=10.0, headers=headers, follow_redirects=True) as client:
            resp = client.get(url)
            if resp.status_code != 200 or "<svg" not in resp.text.lower():
                return None
            svg_text = resp.text
    except Exception as exc:
        logger.debug("SimpleIcons fetch failed for slug=%r: %s", slug, exc)
        return None

    dest_dir.mkdir(parents=True, exist_ok=True)
    dest_path = dest_dir / f"icon_{slug}.svg"
    dest_path.write_text(svg_text, encoding="utf-8")
    return {
        "local_path": str(dest_path),
        "caption": f"{slug} vector icon",
        "credit": "SimpleIcons",
    }


def _strip_html(raw: str) -> str:
    return re.sub(r"<[^>]+>", "", raw or "").strip()


def _safe_filename(query: str) -> str:
    slug = re.sub(r"[^a-z0-9]+", "_", query.lower()).strip("_")[:40] or "media"
    digest = hashlib.sha1(query.encode("utf-8")).hexdigest()[:8]
    return f"{slug}_{digest}.jpg"


def _has_clean_aspect_ratio(width: int, height: int) -> bool:
    if width < _MIN_WIDTH or height < _MIN_HEIGHT:
        return False
    aspect = width / float(height)
    return _MIN_ASPECT <= aspect <= _MAX_ASPECT


def _search_wikimedia(query: str, headers: dict[str, str]) -> dict[str, str] | None:
    params = {
        "action": "query",
        "format": "json",
        "generator": "search",
        "gsrnamespace": "6",
        "gsrsearch": query,
        "gsrlimit": "10",
        "prop": "imageinfo",
        "iiprop": "url|size|mime|extmetadata",
    }
    with httpx.Client(timeout=15.0, headers=headers, follow_redirects=True) as client:
        resp = client.get(_WIKIMEDIA_API, params=params)
        resp.raise_for_status()
        pages: dict[str, Any] = resp.json().get("query", {}).get("pages", {})

    candidates: list[tuple[float, dict[str, str]]] = []
    for page in pages.values():
        infos = page.get("imageinfo") or []
        if not infos:
            continue
        info = infos[0]
        mime = (info.get("mime") or "").lower()
        width = int(info.get("width") or 0)
        height = int(info.get("height") or 0)
        url = info.get("url") or ""
        if mime not in _ALLOWED_MIME or not _has_clean_aspect_ratio(width, height) or not url:
            continue
        meta = info.get("extmetadata") or {}
        artist = _strip_html(meta.get("Artist", {}).get("value", ""))
        license_name = _strip_html(meta.get("LicenseShortName", {}).get("value", "")) or "Wikimedia Commons"
        caption = _strip_html(meta.get("ImageDescription", {}).get("value", "")) or page.get("title", "").replace("File:", "")
        credit = f"{artist} ({license_name})" if artist else license_name
        aspect_penalty = abs((width / float(height)) - 1.25) * 400.0
        rank_score = float(width) - aspect_penalty
        candidates.append((rank_score, {"url": url, "caption": caption[:160], "credit": credit[:100]}))

    if not candidates:
        return None
    candidates.sort(key=lambda x: x[0], reverse=True)
    return candidates[0][1]


def _search_openverse(query: str, headers: dict[str, str]) -> dict[str, str] | None:
    params = {
        "q": query,
        "license_type": "commercial",
        "page_size": "10",
    }
    with httpx.Client(timeout=15.0, headers=headers, follow_redirects=True) as client:
        resp = client.get(_OPENVERSE_API, params=params)
        resp.raise_for_status()
        results: list[dict[str, Any]] = resp.json().get("results", [])

    for item in results:
        url = item.get("url") or ""
        width = int(item.get("width") or 0)
        height = int(item.get("height") or 0)
        if not url:
            continue
        if (width and height) and not _has_clean_aspect_ratio(width, height):
            continue
        if width and width < _MIN_WIDTH:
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

    if len(raw_bytes) < 4096:
        raise ValueError(f"Downloaded image too small ({len(raw_bytes)} bytes)")

    with Image.open(io.BytesIO(raw_bytes)) as img:
        img.load()
        if img.width < 400 or img.height < 250:
            raise ValueError(f"Decoded image dimensions too small ({img.width}x{img.height})")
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
    """Fetch a copyright-safe editorial image (>=800x450px, clean aspect ratio) from Wikimedia or Openverse."""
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
