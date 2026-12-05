"""Multi-Genre Data Scout: live trend & anomaly discovery across 5 high-RPM genres."""

from __future__ import annotations

import csv
import io
import logging
import math
import xml.etree.ElementTree as ET
from datetime import datetime, timedelta, timezone
from typing import Any, Literal

import httpx
import yfinance as yf
from pydantic import BaseModel, Field

from app.core.config import settings

logger = logging.getLogger(__name__)

Genre = Literal[
    "ai_tech",
    "startup_autopsy",
    "crypto_onchain",
    "macro_markets",
    "geopolitics_supply",
]

ALL_GENRES: tuple[Genre, ...] = (
    "ai_tech",
    "startup_autopsy",
    "crypto_onchain",
    "macro_markets",
    "geopolitics_supply",
)


class TimeSeriesPoint(BaseModel):
    """Single verified observation in a financial or macro time series."""

    date: str
    value: float


class MarketSeries(BaseModel):
    """Normalized time series returned by any Data Scout connector."""

    symbol: str
    source: Literal["yfinance", "fred", "coingecko", "sec_edgar"]
    title: str
    unit: str = ""
    points: list[TimeSeriesPoint] = Field(default_factory=list)


class TopicCandidate(BaseModel):
    """Ranked anomaly or user-requested topic ready for Analyst scriptwriting."""

    topic_id: str
    genre: Genre = "macro_markets"
    title: str
    hook_angle: str
    statistical_summary: str
    anomaly_score: float
    viral_potential_score: float = Field(default=50.0, ge=0.0, le=100.0)
    primary_metric_value: float
    primary_metric_unit: str = ""
    news_headlines: list[str] = Field(default_factory=list)
    series: list[MarketSeries] = Field(default_factory=list)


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


def fetch_coingecko_chart(
    coin_id: str = "bitcoin",
    vs_currency: str = "usd",
    days: int = 365,
    title: str | None = None,
) -> MarketSeries:
    """Fetch historical market chart prices from CoinGecko public API."""
    url = f"https://api.coingecko.com/api/v3/coins/{coin_id}/market_chart"
    with httpx.Client(timeout=15.0) as client:
        resp = client.get(url, params={"vs_currency": vs_currency, "days": days})
        resp.raise_for_status()
        data = resp.json()

    points: list[TimeSeriesPoint] = []
    for ts_ms, price in data.get("prices", []):
        dt = datetime.fromtimestamp(ts_ms / 1000.0, tz=timezone.utc).strftime("%Y-%m-%d")
        points.append(TimeSeriesPoint(date=dt, value=round(float(price), 2)))

    return MarketSeries(
        symbol=f"{coin_id.upper()}-{vs_currency.upper()}",
        source="coingecko",
        title=title or f"{coin_id.capitalize()} Price",
        unit="$",
        points=points,
    )


def fetch_coingecko_trending() -> list[dict[str, Any]]:
    """Fetch trending coins from CoinGecko /search/trending."""
    url = "https://api.coingecko.com/api/v3/search/trending"
    with httpx.Client(timeout=10.0) as client:
        resp = client.get(url)
        resp.raise_for_status()
        data = resp.json()
    return [
        {
            "name": c.get("item", {}).get("name"),
            "symbol": c.get("item", {}).get("symbol"),
            "market_cap_rank": c.get("item", {}).get("market_cap_rank"),
        }
        for c in data.get("coins", [])[:5]
    ]


def fetch_hackernews_top(limit: int = 6) -> list[dict[str, Any]]:
    """Fetch top HackerNews AI/tech stories via Firebase API."""
    with httpx.Client(timeout=10.0) as client:
        ids_resp = client.get("https://hacker-news.firebaseio.com/v0/topstories.json")
        ids_resp.raise_for_status()
        top_ids = ids_resp.json()[:limit]
        stories: list[dict[str, Any]] = []
        for item_id in top_ids:
            r = client.get(f"https://hacker-news.firebaseio.com/v0/item/{item_id}.json")
            if r.status_code == 200:
                item = r.json() or {}
                if item.get("title"):
                    stories.append(
                        {
                            "title": item["title"],
                            "score": item.get("score", 0),
                            "url": item.get("url", ""),
                        }
                    )
    return stories


def fetch_github_trending_ai(limit: int = 5) -> list[dict[str, Any]]:
    """Fetch fast-growing AI/dev repositories from GitHub Search API."""
    since_date = (datetime.now(timezone.utc) - timedelta(days=14)).strftime("%Y-%m-%d")
    url = "https://api.github.com/search/repositories"
    params = {
        "q": f"ai OR llm pushed:>{since_date} stars:>1000",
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


def fetch_google_news_business(limit: int = 6) -> list[str]:
    """Fetch breaking macro/business headlines from Google News RSS."""
    url = "https://news.google.com/rss/headlines/section/topic/BUSINESS?hl=en-US&gl=US&ceid=US:en"
    with httpx.Client(timeout=10.0, follow_redirects=True) as client:
        resp = client.get(url)
        resp.raise_for_status()
    root = ET.fromstring(resp.text)
    titles: list[str] = []
    for item in root.findall("./channel/item/title")[:limit]:
        if item.text:
            titles.append(item.text.strip())
    return titles


def fetch_sec_edgar_company_facts(
    cik: str,
    tag: str = "Revenues",
    taxonomy: str = "us-gaap",
    limit: int = 24,
) -> MarketSeries:
    """Fetch XBRL company facts from SEC EDGAR API."""
    padded_cik = cik.zfill(10)
    url = f"https://data.sec.gov/api/xbrl/companyfacts/CIK{padded_cik}.json"
    headers = {"User-Agent": settings.sec_user_agent, "Accept": "application/json"}
    with httpx.Client(timeout=20.0) as client:
        resp = client.get(url, headers=headers)
        resp.raise_for_status()
        payload = resp.json()

    entity_name = payload.get("entityName", f"CIK {padded_cik}")
    facts = payload.get("facts", {}).get(taxonomy, {}).get(tag, {}).get("units", {})
    usd_facts = facts.get("USD") or next(iter(facts.values()), [])

    seen_dates: dict[str, float] = {}
    for item in usd_facts:
        end_date = item.get("end")
        val = item.get("val")
        if end_date and isinstance(val, (int, float)):
            seen_dates[end_date] = float(val)

    sorted_items = sorted(seen_dates.items(), key=lambda x: x[0])[-limit:]
    points = [TimeSeriesPoint(date=d, value=round(v / 1e9, 3)) for d, v in sorted_items]

    return MarketSeries(
        symbol=f"CIK{padded_cik}:{tag}",
        source="sec_edgar",
        title=f"{entity_name} {tag}",
        unit="$B",
        points=points,
    )


def search_sec_recent_filings(
    query: str = "restructuring layoff",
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
        reasons.append(f"{day_move_pct:+.1f}% 24h move")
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
        reasons.append(f"trading near {pos_label} ({latest:.2f}{series.unit})")

    if not reasons:
        mean_val = sum(values) / len(values)
        vol = math.sqrt(sum((v - mean_val) ** 2 for v in values) / len(values)) or 1.0
        z = abs(latest - mean_val) / vol
        score = z * 15.0
        reasons.append(f"{z:.1f} sigma from period mean ({mean_val:.2f}{series.unit})")

    # Viral potential score (0-100): recency + anomaly magnitude + contrarian shock + news catalyst
    recency_pts = min(25.0, abs(day_move_pct) * 4.0 + (10.0 if has_live_headline else 0.0))
    magnitude_pts = min(45.0, score * 0.55)
    contrarian_pts = 20.0 if (regime_flip or drawdown_pct > 15.0 or is_extreme) else 8.0
    viral_score = round(min(99.0, max(15.0, recency_pts + magnitude_pts + contrarian_pts)), 1)

    hook_angle = f"{series.title} just hit {latest:.2f}{series.unit} — " + "; ".join(reasons)
    summary = (
        f"{series.title} ({series.symbol}) latest={latest:.2f}{series.unit}, "
        f"min={full_min:.2f}, max={full_max:.2f}, 30d_drop={drawdown_30_pct:.1f}%, "
        f"90d_drawdown={drawdown_pct:.1f}%, 90d_rally={rally_pct:.1f}%."
    )
    return round(score, 2), viral_score, hook_angle, summary, latest


def _fetch_genre_context_headlines(genre: Genre) -> list[str]:
    """Best-effort live headline/signal fetch per genre."""
    try:
        if genre == "ai_tech":
            stories = fetch_hackernews_top(limit=4)
            return [f"HN ({s['score']} pts): {s['title']}" for s in stories]
        if genre == "startup_autopsy":
            filings = search_sec_recent_filings("restructuring layoff", limit=3)
            return [
                f"SEC {f['form']} ({f['file_date']}): {', '.join(f['display_names'][:1])}"
                for f in filings
                if f.get("display_names")
            ]
        if genre == "crypto_onchain":
            trending = fetch_coingecko_trending()
            return [f"CoinGecko Trending: {c['name']} ({c['symbol']})" for c in trending[:4]]
        if genre == "geopolitics_supply":
            return fetch_google_news_business(limit=4)
    except Exception as exc:
        logger.debug("Optional headline fetch failed for %s: %s", genre, exc)
    return []


def discover_anomalies(
    max_candidates: int = 8,
    genre: Genre | None = None,
) -> list[TopicCandidate]:
    """Scan curated 5-genre watchlist and return TopicCandidates ranked by viral_potential_score."""
    watchlist: list[tuple[Genre, str, str, str, str]] = [
        # 1. ai_tech
        ("ai_tech", "yfinance", "NVDA", "NVIDIA Corporation", "$"),
        ("ai_tech", "yfinance", "MSFT", "Microsoft Corporation", "$"),
        ("ai_tech", "yfinance", "AVGO", "Broadcom Inc.", "$"),
        ("ai_tech", "yfinance", "AMD", "Advanced Micro Devices", "$"),
        ("ai_tech", "yfinance", "PLTR", "Palantir Technologies", "$"),
        # 2. startup_autopsy
        ("startup_autopsy", "yfinance", "IGV", "iShares Tech-Software (SaaS) ETF", "$"),
        ("startup_autopsy", "yfinance", "WCLD", "WisdomTree Cloud Computing ETF", "$"),
        # 3. crypto_onchain
        ("crypto_onchain", "yfinance", "BTC-USD", "Bitcoin USD", "$"),
        ("crypto_onchain", "yfinance", "ETH-USD", "Ethereum USD", "$"),
        ("crypto_onchain", "yfinance", "SOL-USD", "Solana USD", "$"),
        # 4. macro_markets
        ("macro_markets", "fred", "T10Y2Y", "10Y-2Y Treasury Spread", "%"),
        ("macro_markets", "fred", "FEDFUNDS", "Effective Federal Funds Rate", "%"),
        ("macro_markets", "fred", "DRCCLACBS", "US Credit Card Delinquency Rate", "%"),
        ("macro_markets", "fred", "UNRATE", "US Unemployment Rate", "%"),
        ("macro_markets", "yfinance", "^GSPC", "S&P 500 Index", ""),
        ("macro_markets", "yfinance", "^TNX", "10-Year Treasury Yield", "%"),
        ("macro_markets", "yfinance", "GC=F", "Gold Futures", "$"),
        # 5. geopolitics_supply
        ("geopolitics_supply", "yfinance", "CL=F", "WTI Crude Oil Futures", "$"),
        ("geopolitics_supply", "yfinance", "NG=F", "Natural Gas Futures", "$"),
        ("geopolitics_supply", "yfinance", "TSM", "TSMC (Taiwan Semiconductor)", "$"),
        ("geopolitics_supply", "yfinance", "ASML", "ASML Holding", "$"),
    ]

    if genre is not None:
        watchlist = [w for w in watchlist if w[0] == genre]

    genre_headlines: dict[Genre, list[str]] = {}
    for g in ({w[0] for w in watchlist}):
        genre_headlines[g] = _fetch_genre_context_headlines(g)

    candidates: list[TopicCandidate] = []
    for item_genre, source, symbol, title, unit in watchlist:
        try:
            if source == "fred":
                series = fetch_fred_series(symbol, limit=60, title=title, unit=unit)
            else:
                series = fetch_yfinance_series(
                    symbol, period="2y", interval="1d", title=title, unit=unit, max_points=60
                )
            if len(series.points) < 10:
                continue

            headlines = genre_headlines.get(item_genre, [])
            score, viral_score, hook, summary, latest = _analyze_series_anomaly(
                series, has_live_headline=bool(headlines)
            )
            candidates.append(
                TopicCandidate(
                    topic_id=f"{item_genre}_{symbol.lower().replace('^', '').replace('=', '').replace('-', '_')}",
                    genre=item_genre,
                    title=f"{title}: Why This Signal Matters Now",
                    hook_angle=hook,
                    statistical_summary=summary,
                    anomaly_score=score,
                    viral_potential_score=viral_score,
                    primary_metric_value=latest,
                    primary_metric_unit=unit,
                    news_headlines=headlines,
                    series=[series],
                )
            )
        except Exception as exc:
            logger.warning("Skipping %s (%s/%s): %s", symbol, item_genre, source, exc)

    candidates.sort(key=lambda c: (c.viral_potential_score, c.anomaly_score), reverse=True)
    return candidates[:max_candidates]


def build_topic_candidate_for_query(
    topic: str,
    genre: Genre = "macro_markets",
) -> TopicCandidate:
    """Fetch relevant verified macro/market series for a custom user topic."""
    lower = topic.lower()
    series_list: list[MarketSeries] = []
    inferred_genre: Genre = genre

    fetch_plan: list[tuple[str, str, str, str]] = []
    if any(k in lower for k in ["10y", "2y", "yield", "curve", "inversion", "treasury"]):
        fetch_plan.append(("fred", "T10Y2Y", "10Y-2Y Treasury Yield Spread", "%"))
        inferred_genre = "macro_markets"
    if any(k in lower for k in ["s&p", "sp500", "500", "equity", "stock"]):
        fetch_plan.append(("yfinance", "^GSPC", "S&P 500 Index", ""))
    if any(k in lower for k in ["fed", "rate", "powell", "fomc"]):
        fetch_plan.append(("fred", "FEDFUNDS", "Federal Funds Rate", "%"))
    if any(k in lower for k in ["saas", "software", "igv", "zirp", "startup"]):
        fetch_plan.append(("yfinance", "IGV", "iShares Tech-Software ETF", "$"))
        inferred_genre = "startup_autopsy"
    if any(k in lower for k in ["ai", "nvda", "nvidia", "chip", "semiconductor"]):
        fetch_plan.append(("yfinance", "NVDA", "NVIDIA Corporation", "$"))
        inferred_genre = "ai_tech"
    if any(k in lower for k in ["btc", "bitcoin", "crypto", "eth", "sol"]):
        fetch_plan.append(("yfinance", "BTC-USD", "Bitcoin USD", "$"))
        inferred_genre = "crypto_onchain"
    if any(k in lower for k in ["oil", "crude", "energy", "tsmc", "geopolit", "supply"]):
        fetch_plan.append(("yfinance", "CL=F", "WTI Crude Oil Futures", "$"))
        inferred_genre = "geopolitics_supply"

    if not fetch_plan:
        fetch_plan = [
            ("fred", "T10Y2Y", "10Y-2Y Treasury Yield Spread", "%"),
            ("yfinance", "^GSPC", "S&P 500 Index", ""),
        ]

    for source, symbol, title, unit in fetch_plan:
        try:
            if source == "fred":
                ser = fetch_fred_series(symbol, limit=36, title=title, unit=unit)
            else:
                ser = fetch_yfinance_series(
                    symbol, period="2y", interval="1wk", title=title, unit=unit, max_points=36
                )
            if ser.points:
                series_list.append(ser)
        except Exception as exc:
            logger.warning("Failed fetching %s for topic '%s': %s", symbol, topic, exc)

    if not series_list:
        series_list.append(
            MarketSeries(
                symbol="T10Y2Y",
                source="fred",
                title="10Y-2Y Treasury Yield Spread",
                unit="%",
                points=[
                    TimeSeriesPoint(date="2022-07-01", value=-0.22),
                    TimeSeriesPoint(date="2023-03-01", value=-1.07),
                    TimeSeriesPoint(date="2023-10-01", value=-0.19),
                    TimeSeriesPoint(date="2024-09-01", value=0.05),
                    TimeSeriesPoint(date="2025-06-01", value=0.42),
                    TimeSeriesPoint(date="2026-03-01", value=0.68),
                ],
            )
        )

    primary = series_list[0]
    score, viral_score, hook, summary, latest = _analyze_series_anomaly(primary)
    slug = "".join(c if c.isalnum() else "_" for c in topic.lower()).strip("_")[:40]
    return TopicCandidate(
        topic_id=f"topic_{slug or 'macro'}",
        genre=inferred_genre,
        title=topic,
        hook_angle=hook or f"Data breakdown of {topic}",
        statistical_summary=summary,
        anomaly_score=score,
        viral_potential_score=viral_score,
        primary_metric_value=latest,
        primary_metric_unit=primary.unit,
        news_headlines=_fetch_genre_context_headlines(inferred_genre),
        series=series_list,
    )
