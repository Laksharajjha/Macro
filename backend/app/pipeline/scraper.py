"""On-demand multi-URL article scraper & Google News RSS snippet fallback for grounded scriptwriting."""

from __future__ import annotations

import asyncio
import html
import importlib
import importlib.util
import logging
import re
import threading
import xml.etree.ElementTree as ET
from typing import Any
from urllib.parse import quote_plus

import httpx
from bs4 import BeautifulSoup

logger = logging.getLogger(__name__)

_BROWSER_USER_AGENT = (
    "Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) "
    "AppleWebKit/537.36 (KHTML, like Gecko) "
    "Chrome/128.0.0.0 Safari/537.36"
)

_NOISE_TAGS = ("script", "style", "noscript", "nav", "header", "footer", "aside", "form", "svg", "iframe")
_NOISE_CLASS_RE = re.compile(r"\b(nav|menu|footer|header|sidebar|advert|ad-|promo|cookie|newsletter|banner|social)\b", re.I)


def _run_coro_sync(coro: Any) -> Any:
    """Execute an async coroutine safely from sync code even if an event loop is active."""
    try:
        asyncio.get_running_loop()
    except RuntimeError:
        return asyncio.run(coro)

    result_box: dict[str, Any] = {}
    err_box: list[BaseException] = []

    def _runner() -> None:
        try:
            result_box["value"] = asyncio.run(coro)
        except BaseException as exc:  # noqa: BLE001
            err_box.append(exc)

    thread = threading.Thread(target=_runner, daemon=True)
    thread.start()
    thread.join()
    if err_box:
        raise err_box[0]
    return result_box.get("value")


def _clean_html_fragment(raw_html: str) -> str:
    """Strip tags and decode HTML entities cleanly."""
    if not raw_html:
        return ""
    soup = BeautifulSoup(raw_html, "html.parser")
    text = soup.get_text(" ", strip=True)
    return " ".join(html.unescape(text).split())


def _extract_readable_text(page_html: str) -> tuple[str, str]:
    """Return (page_title, clean_body_text) preferring trafilatura if present, else BeautifulSoup."""
    if not page_html or len(page_html.strip()) < 40:
        return "", ""

    soup = BeautifulSoup(page_html, "html.parser")
    title = ""
    if soup.title and soup.title.string:
        title = " ".join(soup.title.string.split())

    # Optional trafilatura fast-path when installed
    try:
        if importlib.util.find_spec("trafilatura") is not None:
            trafilatura = importlib.import_module("trafilatura")
            extracted = trafilatura.extract(page_html, include_comments=False, include_tables=False)
            if extracted and len(extracted.strip()) >= 120:
                return title, " ".join(extracted.split())
    except Exception as exc:
        logger.debug("trafilatura extraction skipped: %s", exc)

    for tag in soup.find_all(_NOISE_TAGS):
        tag.decompose()
    for tag in list(soup.find_all(attrs={"class": _NOISE_CLASS_RE})):
        tag.decompose()
    for tag in list(soup.find_all(attrs={"id": _NOISE_CLASS_RE})):
        tag.decompose()

    container = soup.find("article") or soup.find("main") or soup.body or soup
    paragraphs: list[str] = []
    seen: set[str] = set()
    for node in container.find_all(["h1", "h2", "p", "li"]):
        txt = " ".join(node.get_text(" ", strip=True).split())
        if len(txt) < 35:
            continue
        if txt in seen:
            continue
        seen.add(txt)
        paragraphs.append(txt)

    return title, "\n".join(paragraphs)


async def _fetch_single_article(client: httpx.AsyncClient, url: str) -> dict[str, str] | None:
    """Fetch and extract readable article text from a single URL."""
    if not url or not url.startswith(("http://", "https://")):
        return None
    try:
        resp = await client.get(url)
        if resp.status_code >= 400:
            logger.debug("Scraper HTTP %s for %s", resp.status_code, url)
            return None
        ctype = (resp.headers.get("content-type") or "").lower()
        if "text/html" not in ctype and "application/xhtml" not in ctype and "<html" not in resp.text[:400].lower():
            return None
        title, body = _extract_readable_text(resp.text)
        if not body or len(body) < 80:
            return None
        return {"url": str(resp.url), "title": title, "body": body}
    except Exception as exc:
        logger.debug("Article fetch failed for %s: %s", url, exc)
        return None


async def _fetch_articles_concurrently(urls: list[str], timeout_seconds: float = 6.0) -> list[dict[str, str]]:
    """Fetch top 2-3 source URLs concurrently via httpx.AsyncClient."""
    headers = {
        "User-Agent": _BROWSER_USER_AGENT,
        "Accept": "text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8",
        "Accept-Language": "en-US,en;q=0.9",
    }
    clean_urls = [u.strip() for u in urls if u and u.strip().startswith(("http://", "https://"))][:3]
    if not clean_urls:
        return []
    async with httpx.AsyncClient(timeout=timeout_seconds, follow_redirects=True, headers=headers) as client:
        results = await asyncio.gather(*(_fetch_single_article(client, u) for u in clean_urls))
    return [r for r in results if r is not None]


def _fetch_google_news_fallback_snippets(query: str, limit: int = 5) -> list[str]:
    """Fetch Google News RSS headline + summary snippets if direct URLs block scraping."""
    clean_q = " ".join((query or "").split())
    if not clean_q:
        return []
    url = f"https://news.google.com/rss/search?q={quote_plus(clean_q)}&hl=en-US&gl=US&ceid=US:en"
    headers = {"User-Agent": _BROWSER_USER_AGENT}
    try:
        with httpx.Client(timeout=6.0, follow_redirects=True, headers=headers) as client:
            resp = client.get(url)
            resp.raise_for_status()
        root = ET.fromstring(resp.text)
    except Exception as exc:
        logger.debug("Google News RSS fallback failed for '%s': %s", clean_q, exc)
        return []

    snippets: list[str] = []
    for item in root.findall("./channel/item")[:limit]:
        title = (item.findtext("title") or "").strip()
        pub_date = (item.findtext("pubDate") or "").strip()
        desc = _clean_html_fragment(item.findtext("description") or "")
        link = (item.findtext("link") or "").strip()
        parts = [p for p in (title, f"[{pub_date}]" if pub_date else "", desc, f"({link})" if link else "") if p]
        if parts:
            snippets.append(" — ".join(parts))
    return snippets


def scrape_topic_context(
    topic_title: str,
    source_urls: list[str] | None = None,
    search_query: str = "",
    max_chars: int = 3500,
) -> str:
    """Concurrently scrape top 2-3 source URLs into grounded article context, falling back to RSS snippets."""
    urls = [u for u in (source_urls or []) if u and u.strip()][:3]
    articles: list[dict[str, str]] = []
    if urls:
        try:
            articles = _run_coro_sync(_fetch_articles_concurrently(urls, timeout_seconds=6.0)) or []
        except Exception as exc:
            logger.debug("Concurrent scrape failed: %s", exc)
            articles = []

    sections: list[str] = []
    if articles:
        per_article_budget = max(700, (max_chars - 120) // len(articles))
        for idx, art in enumerate(articles, start=1):
            header = f"[Source {idx}] {art['title'] or topic_title} ({art['url']})"
            body_excerpt = art["body"][:per_article_budget].rstrip()
            sections.append(f"{header}\n{body_excerpt}")
    else:
        fallback_query = (search_query or topic_title).strip()
        snippets = _fetch_google_news_fallback_snippets(fallback_query, limit=5)
        if snippets:
            sections.append(
                f"[Google News RSS Fallback Snippets for: {fallback_query}]\n" + "\n".join(snippets)
            )
        elif urls:
            sections.append(f"Reference URLs (scraping blocked): {', '.join(urls)}")

    combined = "\n\n".join(sections).strip()
    if len(combined) > max_chars:
        combined = combined[: max_chars - 3].rstrip() + "..."
    return combined
