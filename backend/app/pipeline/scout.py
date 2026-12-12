"""Multi-Pillar Data Scout: live trend & anomaly discovery across 4 editorial domains."""

from __future__ import annotations

import csv
import hashlib
import html
import io
import json
import logging
import math
import re
import xml.etree.ElementTree as ET
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from email.utils import parsedate_to_datetime
from typing import Any, Literal
from urllib.parse import quote_plus

import httpx
import yfinance as yf
from bs4 import BeautifulSoup
from google import genai
from google.genai import types
from pydantic import BaseModel, Field

from app.core.config import settings
from app.pipeline.llm import generate_with_fallback

logger = logging.getLogger(__name__)

Genre = Literal[
    "ai_tech",
    "geopolitics_macro",
    "business_strategy",
    "markets",
]

ALL_GENRES: tuple[Genre, ...] = (
    "ai_tech",
    "geopolitics_macro",
    "business_strategy",
    "markets",
)

_LEGACY_GENRE_MAP: dict[str, Genre] = {
    "ai_tech": "ai_tech",
    "geopolitics_macro": "geopolitics_macro",
    "geopolitics_supply": "geopolitics_macro",
    "business_strategy": "business_strategy",
    "startup_autopsy": "business_strategy",
    "markets": "markets",
    "macro_markets": "markets",
    "crypto_onchain": "markets",
}


def normalize_genre(raw: str | None) -> Genre | None:
    if not raw:
        return None
    return _LEGACY_GENRE_MAP.get(raw.strip().lower(), "markets")


class TimeSeriesPoint(BaseModel):
    """Single verified observation in a financial or macro time series."""

    date: str
    value: float


class MarketSeries(BaseModel):
    """Normalized time series returned by any Data Scout connector."""

    symbol: str
    source: Literal["yfinance", "fred", "coingecko", "sec_edgar", "hackernews", "github"]
    title: str
    unit: str = ""
    points: list[TimeSeriesPoint] = Field(default_factory=list)


class TopicCandidate(BaseModel):
    """Ranked anomaly or editorial story ready for Analyst scriptwriting."""

    topic_id: str
    genre: Genre = "markets"
    title: str
    hook_angle: str
    statistical_summary: str
    anomaly_score: float
    viral_potential_score: float = Field(default=50.0, ge=0.0, le=100.0)
    primary_metric_value: float
    primary_metric_unit: str = ""
    news_headlines: list[str] = Field(default_factory=list)
    series: list[MarketSeries] = Field(default_factory=list)
    is_market_proxy: bool = False
    has_major_daily_move: bool = False


def fetch_yfinance_series(
    symbol: str,
    period: str = "2y",
    interval: str = "1d",
    title: str | None = None,
    unit: str = "",
    max_points: int = 180,
) -> MarketSeries:
    """Fetch historical closes from yfinance and normalize to MarketSeries."""
    ticker = yf.Ticker(symbol)
    hist = ticker.history(period=period, interval=interval)
    points: list[TimeSeriesPoint] = []
    if not hist.empty and "Close" in hist.columns:
        for idx, row in hist.iterrows():
            val = row["Close"]
            if val is None or (isinstance(val, float) and math.isnan(val)):
                continue
            date_str = idx.strftime("%Y-%m-%d") if hasattr(idx, "strftime") else str(idx)[:10]
            points.append(TimeSeriesPoint(date=date_str, value=round(float(val), 4)))

    if max_points > 0 and len(points) > max_points:
        step = max(1, len(points) // max_points)
        sampled = points[::step]
        if sampled[-1].date != points[-1].date:
            sampled.append(points[-1])
        points = sampled

    return MarketSeries(
        symbol=symbol,
        source="yfinance",
        title=title or symbol,
        unit=unit,
        points=points,
    )


def fetch_fred_series(
    series_id: str,
    limit: int = 120,
    title: str | None = None,
    unit: str = "%",
) -> MarketSeries:
    """Fetch a FRED series via fredapi if FRED_API_KEY is set, else public FRED CSV."""
    points: list[TimeSeriesPoint] = []

    if settings.fred_api_key:
        from fredapi import Fred

        fred = Fred(api_key=settings.fred_api_key)
        ser = fred.get_series(series_id)
        for idx, val in ser.items():
            if val is None or (isinstance(val, float) and math.isnan(val)):
                continue
            date_str = idx.strftime("%Y-%m-%d") if hasattr(idx, "strftime") else str(idx)[:10]
            points.append(TimeSeriesPoint(date=date_str, value=round(float(val), 4)))
    else:
        url = f"https://fred.stlouisfed.org/graph/fredgraph.csv?id={series_id}"
        with httpx.Client(timeout=15.0, follow_redirects=True) as client:
            resp = client.get(url)
            resp.raise_for_status()
            reader = csv.reader(io.StringIO(resp.text))
            next(reader, None)
            for row in reader:
                if len(row) < 2:
                    continue
                date_str, raw_val = row[0].strip(), row[1].strip()
                if not raw_val or raw_val == ".":
                    continue
                try:
                    points.append(TimeSeriesPoint(date=date_str, value=round(float(raw_val), 4)))
                except ValueError:
                    continue

    if limit > 0 and len(points) > limit:
        points = points[-limit:]

    return MarketSeries(
        symbol=series_id,
        source="fred",
        title=title or series_id,
        unit=unit,
        points=points,
    )


def fetch_hackernews_top(limit: int = 10) -> list[dict[str, Any]]:
    """Fetch HackerNews stories across top, best, and show feeds via Firebase API."""
    feeds = ("topstories", "beststories", "showstories")
    per_feed = max(4, math.ceil(limit / len(feeds)) + 2)
    seen_ids: set[int] = set()
    stories: list[dict[str, Any]] = []
    with httpx.Client(timeout=8.0) as client:
        candidate_ids: list[int] = []
        for feed in feeds:
            try:
                ids_resp = client.get(f"https://hacker-news.firebaseio.com/v0/{feed}.json")
                ids_resp.raise_for_status()
                for item_id in ids_resp.json()[:per_feed]:
                    if item_id not in seen_ids:
                        seen_ids.add(item_id)
                        candidate_ids.append(item_id)
            except Exception as exc:
                logger.debug("HN %s fetch failed: %s", feed, exc)

        for item_id in candidate_ids[: limit * 2]:
            try:
                r = client.get(f"https://hacker-news.firebaseio.com/v0/item/{item_id}.json")
                if r.status_code == 200:
                    item = r.json() or {}
                    if item.get("title"):
                        stories.append(
                            {
                                "title": item["title"],
                                "score": item.get("score", 0),
                                "descendants": item.get("descendants", 0),
                                "url": item.get("url", ""),
                            }
                        )
                if len(stories) >= limit:
                    break
            except Exception:
                continue
    return stories


def fetch_rss_headlines(url: str, limit: int = 8) -> list[str]:
    """Fetch titles from any RSS 2.0 or Atom XML feed without API keys."""
    headers = {"User-Agent": settings.sec_user_agent or "MacroPulseStudio/1.0"}
    with httpx.Client(timeout=8.0, follow_redirects=True) as client:
        resp = client.get(url, headers=headers)
        resp.raise_for_status()
    root = ET.fromstring(resp.text)
    titles: list[str] = []
    # RSS 2.0
    for item in root.findall("./channel/item/title"):
        if item.text and item.text.strip():
            titles.append(item.text.strip())
            if len(titles) >= limit:
                return titles
    # Atom
    ns = "{http://www.w3.org/2005/Atom}"
    for entry in root.findall(f"./{ns}entry"):
        t = entry.find(f"{ns}title")
        if t is not None and t.text and t.text.strip():
            titles.append(" ".join(t.text.split()))
            if len(titles) >= limit:
                return titles
    return titles


def fetch_arxiv_recent(
    categories: tuple[str, ...] = ("cs.AI", "cs.CL"),
    limit: int = 6,
) -> list[str]:
    """Fetch recent AI/ML paper titles from the keyless ArXiv Atom API."""
    cat_query = "+OR+".join(f"cat:{c}" for c in categories)
    url = (
        f"https://export.arxiv.org/api/query?search_query={cat_query}"
        f"&sortBy=submittedDate&sortOrder=descending&max_results={limit}"
    )
    try:
        return fetch_rss_headlines(url, limit=limit)
    except Exception as exc:
        logger.debug("ArXiv fetch failed: %s", exc)
        return []


def fetch_github_trending_ai(limit: int = 5) -> list[dict[str, Any]]:
    """Fetch fast-growing AI/robotics/infra repositories from GitHub Search API."""
    since_date = (datetime.now(timezone.utc) - timedelta(days=14)).strftime("%Y-%m-%d")
    url = "https://api.github.com/search/repositories"
    params = {
        "q": f"ai OR llm OR robotics pushed:>{since_date} stars:>1000",
        "sort": "stars",
        "order": "desc",
        "per_page": limit,
    }
    headers = {"Accept": "application/vnd.github+json", "User-Agent": settings.sec_user_agent}
    with httpx.Client(timeout=10.0) as client:
        resp = client.get(url, params=params, headers=headers)
        resp.raise_for_status()
        items = resp.json().get("items", [])[:limit]
    return [
        {
            "full_name": it.get("full_name"),
            "stars": it.get("stargazers_count", 0),
            "description": (it.get("description") or "")[:120],
        }
        for it in items
    ]


def fetch_google_news_rss(topic: str = "WORLD", limit: int = 6) -> list[str]:
    """Fetch breaking headlines from Google News RSS for a given section (WORLD, BUSINESS, TECHNOLOGY)."""
    url = f"https://news.google.com/rss/headlines/section/topic/{topic}?hl=en-US&gl=US&ceid=US:en"
    with httpx.Client(timeout=10.0, follow_redirects=True) as client:
        resp = client.get(url)
        resp.raise_for_status()
    root = ET.fromstring(resp.text)
    titles: list[str] = []
    for item in root.findall("./channel/item/title")[:limit]:
        if item.text:
            titles.append(item.text.strip())
    return titles


def search_sec_recent_filings(
    query: str = "restructuring acquisition pivot",
    limit: int = 5,
) -> list[dict[str, Any]]:
    """Search recent SEC EDGAR 8-K/10-K filings via EFTS search index."""
    url = "https://efts.sec.gov/LATEST/search-index"
    headers = {"User-Agent": settings.sec_user_agent, "Accept": "application/json"}
    with httpx.Client(timeout=15.0) as client:
        resp = client.get(
            url,
            params={"q": query, "forms": "8-K,10-K"},
            headers=headers,
        )
        resp.raise_for_status()
        data = resp.json()
    hits = data.get("hits", {}).get("hits", [])[:limit]
    return [
        {
            "id": h.get("_id"),
            "form": h.get("_source", {}).get("form"),
            "file_date": h.get("_source", {}).get("file_date"),
            "display_names": h.get("_source", {}).get("display_names", []),
        }
        for h in hits
    ]


def _analyze_series_anomaly(
    series: MarketSeries,
    has_live_headline: bool = False,
) -> tuple[float, float, str, str, float]:
    """Return (anomaly_score, viral_potential_score, hook_angle, summary, primary_value)."""
    pts = series.points
    if len(pts) < 10:
        return 0.0, 20.0, "", "Insufficient data", 0.0

    values = [p.value for p in pts]
    latest = values[-1]
    prev = values[-2]
    recent_30 = values[-min(30, len(values)) :]
    recent_window = values[-min(90, len(values)) :]
    peak_30 = max(recent_30)
    peak_90 = max(recent_window)
    trough_90 = min(recent_window)
    full_min = min(values)
    full_max = max(values)

    day_move_pct = ((latest - prev) / abs(prev)) * 100.0 if prev != 0 else 0.0
    drawdown_30_pct = ((peak_30 - latest) / abs(peak_30)) * 100.0 if peak_30 != 0 else 0.0
    drawdown_pct = ((peak_90 - latest) / abs(peak_90)) * 100.0 if peak_90 != 0 else 0.0
    rally_pct = ((latest - trough_90) / abs(trough_90)) * 100.0 if trough_90 != 0 else 0.0

    prev_quarter = values[-min(65, len(values))]
    regime_flip = (prev_quarter < 0 <= latest) or (prev_quarter > 0 >= latest)

    span = (full_max - full_min) or 1.0
    pct_rank = (latest - full_min) / span
    is_extreme = pct_rank >= 0.92 or pct_rank <= 0.08

    score = 0.0
    reasons: list[str] = []
    if abs(day_move_pct) > 3.5:
        score += abs(day_move_pct) * 2.5
        reasons.append(f"{day_move_pct:+.1f}% 24h shift")
    if drawdown_30_pct > 10.0:
        score += drawdown_30_pct * 1.4
        reasons.append(f"{drawdown_30_pct:.1f}% 30d drop from {peak_30:.2f}")
    if drawdown_pct > 15.0:
        score += drawdown_pct * 1.5
        reasons.append(f"{drawdown_pct:.1f}% 90d drawdown from {peak_90:.2f}")
    if rally_pct > 25.0:
        score += rally_pct * 1.1
        reasons.append(f"+{rally_pct:.1f}% 90d surge from {trough_90:.2f}")
    if regime_flip:
        score += 35.0
        reasons.append(f"regime flip across zero ({prev_quarter:.2f} -> {latest:.2f})")
    if is_extreme:
        score += 25.0
        pos_label = "multi-year high" if pct_rank >= 0.92 else "multi-year low"
        reasons.append(f"at {pos_label} ({latest:.2f}{series.unit})")

    if not reasons:
        mean_val = sum(values) / len(values)
        vol = math.sqrt(sum((v - mean_val) ** 2 for v in values) / len(values)) or 1.0
        z = abs(latest - mean_val) / vol
        score = z * 15.0
        reasons.append(f"{z:.1f} sigma from period mean ({mean_val:.2f}{series.unit})")

    recency_pts = min(25.0, abs(day_move_pct) * 4.0 + (10.0 if has_live_headline else 0.0))
    magnitude_pts = min(45.0, score * 0.55)
    contrarian_pts = 20.0 if (regime_flip or drawdown_pct > 15.0 or is_extreme) else 8.0
    viral_score = round(min(99.0, max(15.0, recency_pts + magnitude_pts + contrarian_pts)), 1)

    hook_angle = f"{series.title} reached {latest:.2f}{series.unit} — " + "; ".join(reasons)
    summary = (
        f"{series.title} ({series.symbol}) latest={latest:.2f}{series.unit}, "
        f"min={full_min:.2f}, max={full_max:.2f}, 30d_drop={drawdown_30_pct:.1f}%, "
        f"90d_drawdown={drawdown_pct:.1f}%, 90d_rally={rally_pct:.1f}%."
    )
    return round(score, 2), viral_score, hook_angle, summary, latest


def _normalize_title_key(title: str) -> str:
    """Normalize a topic title for case- and punctuation-insensitive deduplication."""
    return re.sub(r"[^a-z0-9]+", " ", title.lower()).strip()


def _series_has_major_move(series: MarketSeries, threshold_pct: float = 5.0) -> bool:
    """Return True only when the latest 24h bar moved >= threshold_pct."""
    if len(series.points) < 2:
        return False
    prev = series.points[-2].value
    latest = series.points[-1].value
    if prev == 0:
        return False
    return abs(((latest - prev) / abs(prev)) * 100.0) >= threshold_pct


def _rewrite_curiosity_hook(raw_title: str, genre: Genre) -> str:
    """Rewrite a raw news/feed headline into a curiosity-gap YouTube Short hook."""
    clean = " ".join(raw_title.split()).rstrip(".")
    templates: dict[Genre, tuple[str, ...]] = {
        "ai_tech": (
            f"Why this AI shift changes everything: {clean}",
            f"Nobody is ready for what happens next: {clean}",
            f"The real bottleneck behind {clean}",
        ),
        "geopolitics_macro": (
            f"The hidden global shock inside: {clean}",
            f"Why every supply chain just felt this: {clean}",
            f"What nobody is telling you about: {clean}",
        ),
        "business_strategy": (
            f"The ruthless strategy play behind {clean}",
            f"Why incumbents are quietly panicking over {clean}",
            f"Follow the margin shift: {clean}",
        ),
        "markets": (
            f"Why smart money is watching: {clean}",
            f"The macro signal hiding in plain sight: {clean}",
            f"What just broke in the market: {clean}",
        ),
    }
    pool = templates.get(genre, templates["markets"])
    idx = int(hashlib.sha1(clean.encode("utf-8")).hexdigest(), 16) % len(pool)
    return pool[idx]


def _make_news_candidate(
    raw_title: str,
    source_tag: str,
    genre: Genre,
    viral_score: float,
    related_headlines: list[str],
    metric_val: float = 1.0,
    metric_unit: str = "",
) -> TopicCandidate:
    """Construct a news-driven TopicCandidate with curiosity-gap hook."""
    clean_title = " ".join(raw_title.split())[:92]
    slug = hashlib.sha1(f"{genre}:{clean_title}".encode("utf-8")).hexdigest()[:10]
    return TopicCandidate(
        topic_id=f"{genre}_news_{slug}",
        genre=genre,
        title=clean_title,
        hook_angle=_rewrite_curiosity_hook(clean_title, genre),
        statistical_summary=f"Live {source_tag} signal ({genre}): {clean_title}.",
        anomaly_score=round(viral_score * 0.65, 2),
        viral_potential_score=round(min(96.0, max(50.0, viral_score)), 1),
        primary_metric_value=metric_val,
        primary_metric_unit=metric_unit,
        news_headlines=related_headlines[:5] or [f"{source_tag}: {clean_title}"],
        series=[],
        is_market_proxy=False,
        has_major_daily_move=False,
    )


def _scout_ai_tech_stories() -> list[TopicCandidate]:
    """Pillar 1: AI & Frontier Tech (HN top/best/show, TechCrunch, Verge, Ars, Google News, ArXiv, GitHub)."""
    candidates: list[TopicCandidate] = []
    headlines: list[str] = []

    try:
        stories = fetch_hackernews_top(limit=18)
        ai_kw = ("ai", "llm", "model", "gpu", "chip", "robot", "agent", "openai", "anthropic", "nvidia", "deep", "compute", "inference", "open-weight")
        ai_stories = [s for s in stories if any(k in s["title"].lower() for k in ai_kw)]
        pool = ai_stories or stories[:6]
        for s in pool[:6]:
            pts = float(s.get("score", 150))
            headlines.append(f"HN ({int(pts)} pts): {s['title']}")
            candidates.append(
                _make_news_candidate(
                    raw_title=s["title"],
                    source_tag=f"Hacker News ({int(pts)} pts)",
                    genre="ai_tech",
                    viral_score=74.0 + min(22.0, pts / 20.0),
                    related_headlines=headlines,
                    metric_val=pts,
                    metric_unit=" pts",
                )
            )
    except Exception as exc:
        logger.debug("HN fetch failed: %s", exc)

    rss_sources = (
        ("TechCrunch", "https://techcrunch.com/feed/"),
        ("The Verge", "https://www.theverge.com/rss/index.xml"),
        ("Ars Technica", "https://feeds.arstechnica.com/arstechnica/technology-lab"),
        ("Google Tech", "https://news.google.com/rss/headlines/section/topic/TECHNOLOGY?hl=en-US&gl=US&ceid=US:en"),
    )
    for src_name, url in rss_sources:
        try:
            items = fetch_rss_headlines(url, limit=5)
            for idx, title in enumerate(items[:3]):
                headlines.append(f"{src_name}: {title}")
                candidates.append(
                    _make_news_candidate(
                        raw_title=title,
                        source_tag=src_name,
                        genre="ai_tech",
                        viral_score=86.0 - idx * 3.0,
                        related_headlines=headlines,
                    )
                )
        except Exception as exc:
            logger.debug("%s RSS fetch failed: %s", src_name, exc)

    try:
        papers = fetch_arxiv_recent(("cs.AI", "cs.CL"), limit=4)
        for idx, ptitle in enumerate(papers[:2]):
            headlines.append(f"ArXiv: {ptitle}")
            candidates.append(
                _make_news_candidate(
                    raw_title=ptitle,
                    source_tag="ArXiv CS.AI/CS.CL",
                    genre="ai_tech",
                    viral_score=76.0 - idx * 2.0,
                    related_headlines=headlines,
                )
            )
    except Exception as exc:
        logger.debug("ArXiv fetch failed: %s", exc)

    try:
        gh_repos = fetch_github_trending_ai(limit=3)
        for r in gh_repos[:2]:
            headlines.append(f"GitHub ({r['stars']:,}★): {r['full_name']}")
    except Exception as exc:
        logger.debug("GitHub fetch failed: %s", exc)

    # Static market-proxy tickers: capped to at most 1 and down-ranked unless >=5% 24h move
    proxy_added = False
    for sym, title, unit in [("NVDA", "AI Compute & GPU Demand Proxy (NVDA)", "$"), ("AVGO", "Custom AI Silicon Infra (AVGO)", "$")]:
        if proxy_added:
            break
        try:
            ser = fetch_yfinance_series(sym, period="1y", interval="1d", title=title, unit=unit, max_points=45)
            if len(ser.points) >= 10:
                major_move = _series_has_major_move(ser, threshold_pct=5.0)
                score, viral, hook, summary, latest = _analyze_series_anomaly(ser, has_live_headline=bool(headlines))
                if not major_move:
                    viral = min(viral, 58.0)
                candidates.append(
                    TopicCandidate(
                        topic_id=f"ai_tech_{sym.lower()}",
                        genre="ai_tech",
                        title=f"AI Infrastructure Shift: {title}",
                        hook_angle=hook,
                        statistical_summary=summary,
                        anomaly_score=score,
                        viral_potential_score=viral,
                        primary_metric_value=latest,
                        primary_metric_unit=unit,
                        news_headlines=headlines[:5],
                        series=[ser],
                        is_market_proxy=True,
                        has_major_daily_move=major_move,
                    )
                )
                proxy_added = True
        except Exception as exc:
            logger.debug("ai_tech series %s skipped: %s", sym, exc)

    return candidates


def _scout_geopolitics_macro_stories() -> list[TopicCandidate]:
    """Pillar 2: Geopolitics & Global Economy (Google News, BBC World, CNBC World + capped macro proxies)."""
    candidates: list[TopicCandidate] = []
    headlines: list[str] = []

    rss_sources = (
        ("Google World", "https://news.google.com/rss/headlines/section/topic/WORLD?hl=en-US&gl=US&ceid=US:en"),
        ("BBC World", "https://feeds.bbci.co.uk/news/world/rss.xml"),
        ("CNBC World", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=100727362"),
        ("Google Business", "https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-US&gl=US&ceid=US:en"),
    )
    for src_name, url in rss_sources:
        try:
            items = fetch_rss_headlines(url, limit=5)
            for idx, title in enumerate(items[:3]):
                headlines.append(f"{src_name}: {title}")
                candidates.append(
                    _make_news_candidate(
                        raw_title=title,
                        source_tag=src_name,
                        genre="geopolitics_macro",
                        viral_score=87.0 - idx * 3.0,
                        related_headlines=headlines,
                    )
                )
        except Exception as exc:
            logger.debug("%s RSS failed: %s", src_name, exc)

    watchlist = [
        ("yfinance", "CL=F", "Global Crude Oil Supply Shock (WTI)", "$"),
        ("yfinance", "TSM", "Taiwan Semiconductor Supply Chain Bottleneck", "$"),
        ("yfinance", "^NSEI", "India Macro Growth Benchmark (Nifty 50)", ""),
        ("fred", "FEDFUNDS", "Federal Reserve Policy Rate Regime", "%"),
        ("fred", "CPIAUCSL", "US Consumer Inflation Trajectory (CPI)", "idx"),
    ]
    proxy_added = False
    for source, sym, title, unit in watchlist:
        if proxy_added and source == "yfinance":
            continue
        try:
            ser = (
                fetch_fred_series(sym, limit=45, title=title, unit=unit)
                if source == "fred"
                else fetch_yfinance_series(sym, period="1y", interval="1d", title=title, unit=unit, max_points=45)
            )
            if len(ser.points) < 10:
                continue
            major_move = _series_has_major_move(ser, threshold_pct=5.0)
            score, viral, hook, summary, latest = _analyze_series_anomaly(ser, has_live_headline=bool(headlines))
            is_proxy = source == "yfinance"
            if is_proxy and not major_move:
                viral = min(viral, 58.0)
            candidates.append(
                TopicCandidate(
                    topic_id=f"geopolitics_{sym.lower().replace('^', '').replace('=', '')}",
                    genre="geopolitics_macro",
                    title=title,
                    hook_angle=hook,
                    statistical_summary=summary,
                    anomaly_score=score,
                    viral_potential_score=viral,
                    primary_metric_value=latest,
                    primary_metric_unit=unit,
                    news_headlines=headlines[:5],
                    series=[ser],
                    is_market_proxy=is_proxy,
                    has_major_daily_move=major_move,
                )
            )
            if is_proxy:
                proxy_added = True
        except Exception as exc:
            logger.debug("geopolitics_macro %s skipped: %s", sym, exc)

    return candidates


def _scout_business_strategy_stories() -> list[TopicCandidate]:
    """Pillar 3: Business Strategy & Tech Power Plays (Google Business, CNBC, HN, SEC EDGAR + capped proxies)."""
    candidates: list[TopicCandidate] = []
    headlines: list[str] = []

    rss_sources = (
        ("Google Business", "https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-US&gl=US&ceid=US:en"),
        ("CNBC Business", "https://search.cnbc.com/rs/search/combinedcms/view.xml?partnerId=wrss01&id=10001147"),
    )
    for src_name, url in rss_sources:
        try:
            items = fetch_rss_headlines(url, limit=5)
            for idx, title in enumerate(items[:3]):
                headlines.append(f"{src_name}: {title}")
                candidates.append(
                    _make_news_candidate(
                        raw_title=title,
                        source_tag=src_name,
                        genre="business_strategy",
                        viral_score=85.0 - idx * 3.0,
                        related_headlines=headlines,
                    )
                )
        except Exception as exc:
            logger.debug("%s RSS failed: %s", src_name, exc)

    try:
        filings = search_sec_recent_filings("restructuring acquisition pivot", limit=4)
        for f in filings:
            if f.get("display_names"):
                company = ", ".join(f["display_names"][:1])
                raw = f"SEC {f['form']} Filing ({f['file_date']}): {company} Restructuring & M&A Move"
                headlines.append(raw)
                candidates.append(
                    _make_news_candidate(
                        raw_title=raw,
                        source_tag="SEC EDGAR",
                        genre="business_strategy",
                        viral_score=77.0,
                        related_headlines=headlines,
                    )
                )
    except Exception as exc:
        logger.debug("SEC EDGAR search failed: %s", exc)

    try:
        hn = fetch_hackernews_top(limit=15)
        biz_kw = ("startup", "saas", "revenue", "pricing", "layoff", "acquisition", "pivot", "margin", "cloud", "ipo", "founder")
        biz_stories = [s for s in hn if any(k in s["title"].lower() for k in biz_kw)]
        for s in biz_stories[:4]:
            pts = float(s.get("score", 120))
            headlines.append(f"HN ({int(pts)} pts): {s['title']}")
            candidates.append(
                _make_news_candidate(
                    raw_title=s["title"],
                    source_tag=f"Hacker News ({int(pts)} pts)",
                    genre="business_strategy",
                    viral_score=76.0 + min(18.0, pts / 25.0),
                    related_headlines=headlines,
                    metric_val=pts,
                    metric_unit=" pts",
                )
            )
    except Exception as exc:
        logger.debug("HN business fetch failed: %s", exc)

    proxy_added = False
    for sym, title, unit in [
        ("IGV", "Enterprise SaaS Valuation & Margin Reset (IGV)", "$"),
        ("WCLD", "Cloud Software Unit Economics Shift (WCLD)", "$"),
    ]:
        if proxy_added:
            break
        try:
            ser = fetch_yfinance_series(sym, period="1y", interval="1d", title=title, unit=unit, max_points=45)
            if len(ser.points) < 10:
                continue
            major_move = _series_has_major_move(ser, threshold_pct=5.0)
            score, viral, hook, summary, latest = _analyze_series_anomaly(ser, has_live_headline=bool(headlines))
            if not major_move:
                viral = min(viral, 58.0)
            candidates.append(
                TopicCandidate(
                    topic_id=f"biz_{sym.lower()}",
                    genre="business_strategy",
                    title=title,
                    hook_angle=hook,
                    statistical_summary=summary,
                    anomaly_score=score,
                    viral_potential_score=viral,
                    primary_metric_value=latest,
                    primary_metric_unit=unit,
                    news_headlines=headlines[:5],
                    series=[ser],
                    is_market_proxy=True,
                    has_major_daily_move=major_move,
                )
            )
            proxy_added = True
        except Exception as exc:
            logger.debug("business_strategy %s skipped: %s", sym, exc)

    return candidates


def _scout_high_signal_market_catalysts() -> list[TopicCandidate]:
    """Pillar 4: High-Signal Market Catalysts (macro-driven inflection events + market news)."""
    candidates: list[TopicCandidate] = []
    headlines: list[str] = []
    try:
        for title in fetch_google_news_rss("BUSINESS", limit=4)[:3]:
            headlines.append(f"Google Business: {title}")
            candidates.append(
                _make_news_candidate(
                    raw_title=title,
                    source_tag="Market Wire",
                    genre="markets",
                    viral_score=81.0,
                    related_headlines=headlines,
                )
            )
    except Exception as exc:
        logger.debug("Markets RSS failed: %s", exc)

    watchlist = [
        ("fred", "T10Y2Y", "10Y-2Y Treasury Yield Curve Inversion Signal", "%"),
        ("fred", "DRCCLACBS", "US Consumer Credit Card Delinquency Surge", "%"),
        ("yfinance", "^TNX", "10-Year Treasury Yield Shock", "%"),
        ("yfinance", "GC=F", "Gold Safe-Haven Breakout", "$"),
        ("yfinance", "BTC-USD", "Bitcoin Institutional Liquidity Catalyst", "$"),
    ]
    for source, sym, title, unit in watchlist:
        try:
            ser = (
                fetch_fred_series(sym, limit=60, title=title, unit=unit)
                if source == "fred"
                else fetch_yfinance_series(sym, period="2y", interval="1d", title=title, unit=unit, max_points=60)
            )
            if len(ser.points) < 10:
                continue
            major_move = _series_has_major_move(ser, threshold_pct=5.0)
            score, viral, hook, summary, latest = _analyze_series_anomaly(ser)
            is_proxy = source == "yfinance"
            if is_proxy and not major_move:
                viral = min(viral, 58.0)
            candidates.append(
                TopicCandidate(
                    topic_id=f"markets_{sym.lower().replace('^', '').replace('=', '').replace('-', '_')}",
                    genre="markets",
                    title=title,
                    hook_angle=hook,
                    statistical_summary=summary,
                    anomaly_score=score,
                    viral_potential_score=viral,
                    primary_metric_value=latest,
                    primary_metric_unit=unit,
                    news_headlines=headlines[:4],
                    series=[ser],
                    is_market_proxy=is_proxy,
                    has_major_daily_move=major_move,
                )
            )
        except Exception as exc:
            logger.debug("markets %s skipped: %s", sym, exc)

    return candidates


def _filter_and_cap_candidates(
    items: list[TopicCandidate],
    excluded_keys: set[str],
    seen_keys: set[str],
    proxy_budget: list[int],
) -> list[TopicCandidate]:
    """Deduplicate by normalized title, drop excluded titles, and cap static market proxies."""
    kept: list[TopicCandidate] = []
    for c in items:
        key = _normalize_title_key(c.title)
        if not key or key in excluded_keys or key in seen_keys:
            continue
        if c.is_market_proxy and not c.has_major_daily_move:
            if proxy_budget[0] <= 0:
                continue
            proxy_budget[0] -= 1
        seen_keys.add(key)
        kept.append(c)
    return kept


def discover_anomalies(
    max_candidates: int = 8,
    genre: str | None = None,
    exclude_titles: list[str] | None = None,
) -> list[TopicCandidate]:
    """Scan across the 4 editorial pillars with deduplication, exclude_titles filtering, and proxy cap."""
    target_genre = normalize_genre(genre)
    excluded_keys = {_normalize_title_key(t) for t in (exclude_titles or []) if _normalize_title_key(t)}
    seen_keys: set[str] = set()
    proxy_budget = [1]  # At most 1 static market-proxy ticker card per scan unless >=5% 24h move

    pillar_scouts = {
        "ai_tech": _scout_ai_tech_stories,
        "geopolitics_macro": _scout_geopolitics_macro_stories,
        "business_strategy": _scout_business_strategy_stories,
        "markets": _scout_high_signal_market_catalysts,
    }

    if target_genre is not None:
        items = pillar_scouts[target_genre]()
        items.sort(key=lambda c: (c.viral_potential_score, c.anomaly_score), reverse=True)
        filtered = _filter_and_cap_candidates(items, excluded_keys, seen_keys, proxy_budget)
        return filtered[:max_candidates]

    # Round-robin rotation across all 4 pillars so no single stock category dominates
    buckets: list[list[TopicCandidate]] = []
    for g in ALL_GENRES:
        items = pillar_scouts[g]()
        items.sort(key=lambda c: (c.viral_potential_score, c.anomaly_score), reverse=True)
        filtered = _filter_and_cap_candidates(items, excluded_keys, seen_keys, proxy_budget)
        if filtered:
            buckets.append(filtered)

    rotated: list[TopicCandidate] = []
    idx = 0
    while len(rotated) < max_candidates and any(idx < len(b) for b in buckets):
        for b in buckets:
            if idx < len(b) and len(rotated) < max_candidates:
                rotated.append(b[idx])
        idx += 1

    return rotated


def build_topic_candidate_for_query(
    topic: str,
    genre: str = "markets",
) -> TopicCandidate:
    """Fetch relevant verified data for a custom user topic across the 4 editorial pillars."""
    lower = topic.lower()
    inferred_genre: Genre = normalize_genre(genre) or "markets"
    series_list: list[MarketSeries] = []
    fetch_plan: list[tuple[str, str, str, str]] = []

    if any(k in lower for k in ["ai", "llm", "robot", "nvidia", "nvda", "chip", "compute", "openai", "anthropic"]):
        inferred_genre = "ai_tech"
        fetch_plan.append(("yfinance", "NVDA", "AI Compute Infra Proxy (NVDA)", "$"))
    elif any(k in lower for k in ["geopolit", "supply", "oil", "crude", "energy", "india", "china", "tariff", "trade", "tsmc"]):
        inferred_genre = "geopolitics_macro"
        fetch_plan.append(("yfinance", "CL=F", "WTI Crude Oil Futures", "$"))
    elif any(k in lower for k in ["saas", "startup", "strategy", "pivot", "margin", "layoff", "incumbent", "unit economics"]):
        inferred_genre = "business_strategy"
        fetch_plan.append(("yfinance", "IGV", "Enterprise SaaS Benchmark (IGV)", "$"))
    elif any(k in lower for k in ["10y", "2y", "yield", "curve", "inversion", "treasury", "fed", "btc", "gold"]):
        inferred_genre = "markets"
        fetch_plan.append(("fred", "T10Y2Y", "10Y-2Y Treasury Yield Spread", "%"))

    if not fetch_plan:
        fetch_plan = [("fred", "T10Y2Y", "10Y-2Y Treasury Yield Spread", "%")]

    for source, symbol, title, unit in fetch_plan:
        try:
            ser = (
                fetch_fred_series(symbol, limit=36, title=title, unit=unit)
                if source == "fred"
                else fetch_yfinance_series(symbol, period="1y", interval="1wk", title=title, unit=unit, max_points=36)
            )
            if ser.points:
                series_list.append(ser)
        except Exception as exc:
            logger.warning("Failed fetching %s for topic '%s': %s", symbol, topic, exc)

    headlines: list[str] = []
    try:
        if inferred_genre == "ai_tech":
            headlines = [f"HN: {s['title']}" for s in fetch_hackernews_top(limit=4)]
        elif inferred_genre == "geopolitics_macro":
            headlines = fetch_google_news_rss("WORLD", limit=4)
        elif inferred_genre == "business_strategy":
            headlines = fetch_google_news_rss("BUSINESS", limit=4)
    except Exception:
        pass

    if series_list:
        primary = series_list[0]
        score, viral_score, hook, summary, latest = _analyze_series_anomaly(
            primary, has_live_headline=bool(headlines)
        )
    else:
        score, viral_score, latest = 45.0, 75.0, 1.0
        hook = f"Key shift in {topic}"
        summary = f"Editorial breakdown of {topic} ({inferred_genre})."

    slug = "".join(c if c.isalnum() else "_" for c in topic.lower()).strip("_")[:40]
    return TopicCandidate(
        topic_id=f"{inferred_genre}_{slug or 'story'}",
        genre=inferred_genre,
        title=topic,
        hook_angle=hook,
        statistical_summary=summary,
        anomaly_score=score,
        viral_potential_score=viral_score,
        primary_metric_value=latest,
        primary_metric_unit=series_list[0].unit if series_list else "",
        news_headlines=headlines,
        series=series_list,
    )


class _GuidedAngleItem(BaseModel):
    title: str
    hook_subtitle: str
    viral_score: float = Field(ge=0.0, le=100.0)
    source_urls: list[str] = Field(default_factory=list)
    published_at: str = ""


class _GuidedAngleResponse(BaseModel):
    angles: list[_GuidedAngleItem] = Field(default_factory=list)


def _format_pub_date(raw_date: str) -> str:
    """Normalize RFC-2822 or ISO date strings into concise YYYY-MM-DD format."""
    text = (raw_date or "").strip()
    if not text:
        return datetime.now(timezone.utc).strftime("%Y-%m-%d")
    if len(text) >= 10 and re.match(r"^\d{4}-\d{2}-\d{2}", text):
        return text[:10]
    try:
        return parsedate_to_datetime(text).strftime("%Y-%m-%d")
    except Exception:
        return text[:16]


def _strip_snippet_html(raw: str) -> str:
    if not raw:
        return ""
    text = BeautifulSoup(raw, "html.parser").get_text(" ", strip=True)
    return " ".join(html.unescape(text).split())[:280]


def _search_google_news_rss(query: str, limit: int = 8) -> list[dict[str, Any]]:
    """Query Google News RSS search feed for a specific keyword."""
    url = f"https://news.google.com/rss/search?q={quote_plus(query)}&hl=en-US&gl=US&ceid=US:en"
    headers = {"User-Agent": settings.sec_user_agent or "MacroPulseStudio/1.0"}
    with httpx.Client(timeout=8.0, follow_redirects=True, headers=headers) as client:
        resp = client.get(url)
        resp.raise_for_status()
    root = ET.fromstring(resp.text)
    items: list[dict[str, Any]] = []
    for node in root.findall("./channel/item")[:limit]:
        title = (node.findtext("title") or "").strip()
        link = (node.findtext("link") or "").strip()
        pub_date = _format_pub_date(node.findtext("pubDate") or "")
        snippet = _strip_snippet_html(node.findtext("description") or "")
        if title:
            items.append(
                {
                    "source": "Google News",
                    "title": title,
                    "snippet": snippet or title,
                    "url": link,
                    "published_at": pub_date,
                    "engagement": 25,
                }
            )
    return items


def _search_hn_algolia(query: str, limit: int = 10) -> list[dict[str, Any]]:
    """Query Hacker News Algolia Search API for recent stories matching query."""
    url = f"https://hn.algolia.com/api/v1/search_by_date?query={quote_plus(query)}&tags=story&hitsPerPage={limit}"
    headers = {"User-Agent": settings.sec_user_agent or "MacroPulseStudio/1.0"}
    with httpx.Client(timeout=8.0, follow_redirects=True, headers=headers) as client:
        resp = client.get(url)
        resp.raise_for_status()
        hits = resp.json().get("hits", [])

    items: list[dict[str, Any]] = []
    for hit in hits[:limit]:
        title = (hit.get("title") or "").strip()
        if not title:
            continue
        object_id = str(hit.get("objectID") or "").strip()
        story_url = (hit.get("url") or "").strip() or (
            f"https://news.ycombinator.com/item?id={object_id}" if object_id else ""
        )
        points = int(hit.get("points") or 0)
        comments = int(hit.get("num_comments") or 0)
        snippet = _strip_snippet_html(hit.get("story_text") or "") or (
            f"Hacker News discussion ({points} pts, {comments} comments): {title}"
        )
        items.append(
            {
                "source": "Hacker News",
                "title": title,
                "snippet": snippet,
                "url": story_url,
                "published_at": _format_pub_date(str(hit.get("created_at") or "")),
                "engagement": points + comments * 2,
            }
        )
    return items


def _search_arxiv_query(query: str, limit: int = 5) -> list[dict[str, Any]]:
    """Query ArXiv Atom search API for papers matching query."""
    url = f"http://export.arxiv.org/api/query?search_query=all:{quote_plus(query)}&max_results={limit}&sortBy=submittedDate"
    headers = {"User-Agent": settings.sec_user_agent or "MacroPulseStudio/1.0"}
    with httpx.Client(timeout=8.0, follow_redirects=True, headers=headers) as client:
        resp = client.get(url)
        resp.raise_for_status()
    root = ET.fromstring(resp.text)
    ns = "{http://www.w3.org/2005/Atom}"
    items: list[dict[str, Any]] = []
    for entry in root.findall(f"./{ns}entry")[:limit]:
        title_el = entry.find(f"{ns}title")
        summary_el = entry.find(f"{ns}summary")
        id_el = entry.find(f"{ns}id")
        pub_el = entry.find(f"{ns}published")
        title = " ".join((title_el.text or "").split()) if title_el is not None else ""
        if not title:
            continue
        link = (id_el.text or "").strip() if id_el is not None else ""
        for link_el in entry.findall(f"{ns}link"):
            if link_el.attrib.get("rel") == "alternate" and link_el.attrib.get("href"):
                link = link_el.attrib["href"]
                break
        summary = " ".join((summary_el.text or "").split())[:260] if summary_el is not None else ""
        items.append(
            {
                "source": "ArXiv",
                "title": title,
                "snippet": summary or title,
                "url": link,
                "published_at": _format_pub_date((pub_el.text or "") if pub_el is not None else ""),
                "engagement": 18,
            }
        )
    return items


def _heuristic_guided_angles(
    query: str,
    genre: Genre,
    raw_items: list[dict[str, Any]],
    excluded_keys: set[str],
    limit: int,
) -> list[dict[str, Any]]:
    """Group and rank fetched search items into distinct video angles without an LLM call."""
    # Sort by engagement descending while keeping diverse sources mixed
    ordered = sorted(
        raw_items,
        key=lambda x: (int(x.get("engagement") or 0), 1 if x.get("source") == "Google News" else 0),
        reverse=True,
    )
    angles: list[dict[str, Any]] = []
    seen_titles: set[str] = set()
    all_urls = [it["url"] for it in ordered if it.get("url")]

    for idx, item in enumerate(ordered):
        raw_title = (item.get("title") or "").strip()
        if not raw_title:
            continue
        clean_title = re.sub(r"\s+-\s+[^-]+$", "", raw_title).strip() or raw_title
        key = _normalize_title_key(clean_title)
        if not key or key in excluded_keys or key in seen_titles:
            continue
        seen_titles.add(key)

        # Pair the primary article URL with up to 2 related secondary URLs for richer context
        urls: list[str] = []
        if item.get("url"):
            urls.append(item["url"])
        for extra_url in all_urls:
            if extra_url not in urls and len(urls) < 3:
                urls.append(extra_url)

        score = round(min(96.0, max(68.0, 88.0 - idx * 3.5 + min(8.0, float(item.get("engagement") or 0) * 0.05))), 1)
        snippet = (item.get("snippet") or "").strip()
        hook_subtitle = (
            f"[{item.get('source', 'News')}] {snippet}"
            if snippet and snippet.lower() != clean_title.lower()
            else _rewrite_curiosity_hook(clean_title, genre)
        )
        angles.append(
            {
                "title": clean_title,
                "hook_subtitle": hook_subtitle[:220],
                "viral_score": score,
                "source_urls": urls,
                "published_at": item.get("published_at") or datetime.now(timezone.utc).strftime("%Y-%m-%d"),
                "search_query": query,
                "genre": genre,
            }
        )
        if len(angles) >= limit:
            break

    return angles


def search_guided_topics(
    query: str,
    genre: str = "ai_tech",
    exclude_titles: list[str] | None = None,
    limit: int = 5,
) -> list[dict[str, Any]]:
    """Search Google News RSS, HN Algolia, and ArXiv for `query` and synthesize distinct video angles."""
    clean_query = " ".join((query or "").split())
    if not clean_query:
        return []

    resolved_genre: Genre = normalize_genre(genre) or "ai_tech"
    excluded_keys = {_normalize_title_key(t) for t in (exclude_titles or []) if _normalize_title_key(t)}

    raw_items: list[dict[str, Any]] = []
    with ThreadPoolExecutor(max_workers=3) as pool:
        futures = {
            "gnews": pool.submit(_search_google_news_rss, clean_query, 8),
            "hn": pool.submit(_search_hn_algolia, clean_query, 10),
            "arxiv": pool.submit(_search_arxiv_query, clean_query, 5),
        }
        for name, fut in futures.items():
            try:
                raw_items.extend(fut.result(timeout=10.0))
            except Exception as exc:
                logger.warning("Guided search source '%s' failed for '%s': %s", name, clean_query, exc)

    if not raw_items:
        return []

    valid_urls = {it["url"] for it in raw_items if it.get("url")}
    fallback_urls = [it["url"] for it in raw_items if it.get("url")][:3]
    latest_date = next((it["published_at"] for it in raw_items if it.get("published_at")), "")

    # Try Gemini synthesis when API key is available, falling back smoothly to heuristic grouping
    if settings.gemini_api_key:
        try:
            client = genai.Client(api_key=settings.gemini_api_key)
            compact_evidence = [
                {
                    "source": it["source"],
                    "title": it["title"],
                    "snippet": it["snippet"][:200],
                    "published_at": it["published_at"],
                    "url": it["url"],
                }
                for it in raw_items[:18]
            ]
            prompt = (
                f"Keyword Query: {clean_query}\n"
                f"Target Editorial Pillar: {resolved_genre}\n"
                f"Excluded Titles (DO NOT repeat): {json.dumps(list(exclude_titles or []))}\n"
                f"Live Multi-Source Search Results:\n{json.dumps(compact_evidence, indent=2)}\n\n"
                f"Synthesize {limit} distinct, concrete, high-retention video story angles specifically about '{clean_query}'. "
                "Each angle MUST:\n"
                "- Have a sharp, curiosity-driven title anchored in a concrete event, tension, or number from the sources.\n"
                "- Include `hook_subtitle` explaining the surprising contrarian angle or concrete stakes (1-2 sentences).\n"
                "- Provide `viral_score` (0-100).\n"
                "- Copy 1-3 real matching URLs directly from the provided search results into `source_urls` (NEVER invent URLs).\n"
                "- Include the most relevant `published_at` date from those sources.\n"
                "Ensure every angle explores a DIFFERENT facet (e.g., supply chain bottleneck, regulation, competitive moat, unit economics, technical breakthrough)."
            )
            resp = generate_with_fallback(
                client,
                model=settings.gemini_scout_model or settings.gemini_model,
                contents=prompt,
                config=types.GenerateContentConfig(
                    response_mime_type="application/json",
                    response_json_schema=_GuidedAngleResponse.model_json_schema(),
                    temperature=0.35,
                ),
            )
            if resp.text:
                parsed = _GuidedAngleResponse.model_validate_json(resp.text)
                synthesized: list[dict[str, Any]] = []
                seen_keys: set[str] = set()
                for item in parsed.angles:
                    key = _normalize_title_key(item.title)
                    if not key or key in excluded_keys or key in seen_keys:
                        continue
                    seen_keys.add(key)
                    verified_urls = [u for u in item.source_urls if u in valid_urls][:3]
                    if not verified_urls:
                        verified_urls = fallback_urls
                    synthesized.append(
                        {
                            "title": item.title.strip(),
                            "hook_subtitle": item.hook_subtitle.strip(),
                            "viral_score": round(float(item.viral_score), 1),
                            "source_urls": verified_urls,
                            "published_at": (item.published_at or latest_date).strip(),
                            "search_query": clean_query,
                            "genre": resolved_genre,
                        }
                    )
                    if len(synthesized) >= limit:
                        break
                if synthesized:
                    synthesized.sort(key=lambda a: a["viral_score"], reverse=True)
                    return synthesized
        except Exception as exc:
            logger.warning("Gemini guided-topic synthesis failed, using heuristic fallback: %s", exc)

    return _heuristic_guided_angles(clean_query, resolved_genre, raw_items, excluded_keys, limit=limit)
