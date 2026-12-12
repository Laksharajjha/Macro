"""Tests for Guided Multi-Source Keyword Search, On-Demand Article Scraper, and Dashboard APIs."""

from __future__ import annotations

from dataclasses import replace
from types import SimpleNamespace

from fastapi.testclient import TestClient

from app.core.config import settings
from app.db.session import SessionLocal
from app.main import app
from app.models.video import VideoJob
from app.pipeline import analyst, audio, scout, scraper
from app.schemas.storyboard import VideoStoryboard


def test_search_guided_topics_parses_gnews_hn_and_arxiv_and_excludes(monkeypatch) -> None:
    """Verify Google News RSS, HN Algolia JSON, and ArXiv Atom feeds combine into distinct angles."""
    gnews_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel>
      <item>
        <title>ASML Ships First High-NA EUV Tool to Intel - Reuters</title>
        <link>https://example.com/asml-high-na</link>
        <pubDate>Thu, 10 Dec 2026 12:00:00 GMT</pubDate>
        <description>&lt;a href="https://example.com/asml-high-na"&gt;ASML delivers $380M lithography system&lt;/a&gt;</description>
      </item>
      <item>
        <title>Dutch Export Controls Tighten on ASML China Service Deals - Bloomberg</title>
        <link>https://example.com/asml-export</link>
        <pubDate>Wed, 09 Dec 2026 09:30:00 GMT</pubDate>
        <description>Regulators restrict maintenance contracts for older DUV systems.</description>
      </item>
    </channel></rss>"""

    hn_json = {
        "hits": [
            {
                "objectID": "42001",
                "title": "Inside ASML's 100,000-part Zeiss mirror supply chain",
                "url": "https://example.com/zeiss-mirrors",
                "points": 412,
                "num_comments": 140,
                "created_at": "2026-12-11T08:00:00Z",
            },
            {
                "objectID": "42002",
                "title": "Why ASML has zero direct EUV competitors in 2026",
                "url": "",
                "points": 215,
                "num_comments": 88,
                "created_at": "2026-12-08T15:00:00Z",
            },
        ]
    }

    arxiv_xml = """<?xml version="1.0" encoding="UTF-8"?>
    <feed xmlns="http://www.w3.org/2005/Atom">
      <entry>
        <id>http://arxiv.org/abs/2612.01234v1</id>
        <published>2026-12-07T00:00:00Z</published>
        <title>Computational Lithography Optimization for High-NA EUV Masks</title>
        <summary>Inverse lithography speeds up 2nm wafer yield convergence by 28 percent.</summary>
        <link rel="alternate" type="text/html" href="https://arxiv.org/abs/2612.01234" />
      </entry>
    </feed>"""

    class _MockResponse:
        def __init__(self, text: str = "", json_data: dict | None = None, status_code: int = 200):
            self.text = text
            self._json = json_data or {}
            self.status_code = status_code

        def raise_for_status(self) -> None:
            if self.status_code >= 400:
                raise RuntimeError(f"HTTP {self.status_code}")

        def json(self) -> dict:
            return self._json

    class _MockClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url: str, *args, **kwargs):
            if "news.google.com/rss/search" in url:
                return _MockResponse(text=gnews_xml)
            if "hn.algolia.com/api/v1/search_by_date" in url:
                return _MockResponse(json_data=hn_json)
            if "export.arxiv.org/api/query" in url:
                return _MockResponse(text=arxiv_xml)
            raise AssertionError(f"Unexpected URL: {url}")

    monkeypatch.setattr(scout.httpx, "Client", _MockClient)
    monkeypatch.setattr(scout, "settings", replace(settings, gemini_api_key=""))

    angles = scout.search_guided_topics(
        query="ASML",
        genre="ai_tech",
        exclude_titles=["Why ASML has zero direct EUV competitors in 2026"],
        limit=5,
    )

    assert len(angles) == 4
    titles = [a["title"] for a in angles]
    assert "Why ASML has zero direct EUV competitors in 2026" not in titles
    assert any("Zeiss" in t for t in titles)
    for ang in angles:
        assert ang["search_query"] == "ASML"
        assert ang["genre"] == "ai_tech"
        assert len(ang["source_urls"]) >= 1
        assert 0.0 <= ang["viral_score"] <= 100.0
        assert ang["hook_subtitle"]
        assert ang["published_at"]


def test_scrape_topic_context_extracts_clean_article_and_caps_length(monkeypatch) -> None:
    """Verify HTML noise removal, paragraph extraction, and 3,500 char cap."""
    long_fact = (
        "ASML's High-NA EUV EXE:5200 system weighs 150 metric tons and costs roughly $380 million per unit, "
        "requiring three Boeing 747 freighters for delivery to fab customers across TSMC, Intel, and Samsung. "
    )
    noisy_html = f"""<!doctype html>
    <html>
      <head>
        <title>Inside ASML's $380M Machine</title>
        <script>window.__secret_ad_tracker = true;</script>
        <style>.banner {{ display: none; }}</style>
      </head>
      <body>
        <nav>Subscribe Sign In Menu Markets Tech</nav>
        <div class="sidebar promo">Buy our newsletter today for 50% off!</div>
        <article>
          <h1>Inside ASML's $380M Machine</h1>
          <p>{long_fact * 25}</p>
        </article>
        <footer>Copyright 2026 Example News</footer>
      </body>
    </html>"""

    class _MockAsyncResp:
        def __init__(self, url: str, text: str, status_code: int = 200):
            self.url = url
            self.text = text
            self.status_code = status_code
            self.headers = {"content-type": "text/html; charset=utf-8"}

    class _MockAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url: str, *args, **kwargs):
            return _MockAsyncResp(url=url, text=noisy_html)

    monkeypatch.setattr(scraper.httpx, "AsyncClient", _MockAsyncClient)

    ctx = scraper.scrape_topic_context(
        topic_title="Inside ASML's $380M Machine",
        source_urls=["https://example.com/asml-380m"],
        search_query="ASML",
    )

    assert "150 metric tons" in ctx
    assert "$380 million per unit" in ctx
    assert "__secret_ad_tracker" not in ctx
    assert "Buy our newsletter" not in ctx
    assert "Subscribe Sign In" not in ctx
    assert len(ctx) <= 3500


def test_scrape_topic_context_falls_back_to_google_news_rss_on_block(monkeypatch) -> None:
    """When target URLs return 403, scrape_topic_context falls back to Google News RSS snippets."""
    fallback_rss = """<?xml version="1.0" encoding="UTF-8"?>
    <rss version="2.0"><channel>
      <item>
        <title>ASML Q4 Bookings Surpass 7 Billion Euros</title>
        <link>https://news.google.com/rss/articles/mock1</link>
        <pubDate>Fri, 11 Dec 2026 10:00:00 GMT</pubDate>
        <description>Net bookings surged due to 2nm AI chip demand.</description>
      </item>
    </channel></rss>"""

    class _BlockedAsyncResp:
        status_code = 403
        url = "https://blocked.example.com/article"
        text = "Access Denied"
        headers = {"content-type": "text/html"}

    class _BlockedAsyncClient:
        def __init__(self, *args, **kwargs):
            pass

        async def __aenter__(self):
            return self

        async def __aexit__(self, *args):
            return False

        async def get(self, url: str, *args, **kwargs):
            return _BlockedAsyncResp()

    class _RssResp:
        status_code = 200
        text = fallback_rss

        def raise_for_status(self) -> None:
            return None

    class _RssClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url: str, *args, **kwargs):
            return _RssResp()

    monkeypatch.setattr(scraper.httpx, "AsyncClient", _BlockedAsyncClient)
    monkeypatch.setattr(scraper.httpx, "Client", _RssClient)

    ctx = scraper.scrape_topic_context(
        topic_title="ASML Q4 Surge",
        source_urls=["https://blocked.example.com/article"],
        search_query="ASML",
    )

    assert "Google News RSS Fallback Snippets" in ctx
    assert "ASML Q4 Bookings Surpass 7 Billion Euros" in ctx
    assert "2nm AI chip demand" in ctx


def test_analyst_injects_scraped_article_context_into_gemini_prompt(monkeypatch) -> None:
    """Verify generate_storyboard runs scrape_topic_context and feeds facts to Gemini."""
    captured_prompts: list[str] = []

    monkeypatch.setattr(analyst, "settings", replace(settings, gemini_api_key="fake-test-key"))
    monkeypatch.setattr(
        analyst,
        "scrape_topic_context",
        lambda title, urls, search_query="": "SCRAPED FACT: ASML ships 5 High-NA systems costing $380M each.",
    )

    candidate = scout.TopicCandidate(
        topic_id="ai_tech_asml_test",
        genre="ai_tech",
        title="Why ASML High-NA EUV Costs $380M",
        hook_angle="One Dutch machine controls 2nm chips.",
        statistical_summary="Capex shock across leading foundries.",
        anomaly_score=80.0,
        viral_potential_score=89.0,
        primary_metric_value=380.0,
        primary_metric_unit="$M",
    )
    mock_sb = analyst.build_mock_storyboard(candidate, target_seconds=40, aspect_ratio="9:16")

    def _fake_generate(client, *, model, contents, config=None, **kwargs):
        captured_prompts.append(str(contents))
        return SimpleNamespace(text=mock_sb.model_dump_json(by_alias=True))

    monkeypatch.setattr(analyst, "generate_with_fallback", _fake_generate)

    out = analyst.generate_storyboard(
        candidate,
        target_seconds=40,
        aspect_ratio="9:16",
        source_urls=["https://example.com/asml"],
        search_query="ASML",
    )

    assert len(captured_prompts) == 1
    assert "SCRAPED FACT: ASML ships 5 High-NA systems costing $380M each." in captured_prompts[0]
    assert "Search Query Focus: ASML" in captured_prompts[0]
    assert len(out.scenes) >= 4


def test_api_guided_search_and_job_creation_with_source_urls(monkeypatch) -> None:
    """Verify POST/GET /api/scout/search and POST /api/jobs forward source_urls & search_query."""
    fake_angles = [
        {
            "title": "Why ASML Controls Every 2nm AI Chip",
            "hook_subtitle": "A $380M single point of failure in Eindhoven.",
            "viral_score": 91.5,
            "source_urls": ["https://example.com/asml-monopoly"],
            "published_at": "2026-12-10",
            "search_query": "ASML",
            "genre": "ai_tech",
        }
    ]
    monkeypatch.setattr("app.api.jobs.search_guided_topics", lambda **kwargs: fake_angles)
    monkeypatch.setattr("app.api.jobs.is_github_cloud_configured", lambda: False)

    dispatched_args: list[tuple] = []

    class _FakeThread:
        def __init__(self, target=None, args=(), daemon=True):
            dispatched_args.append(args)

        def start(self) -> None:
            return None

    monkeypatch.setattr("app.api.jobs.threading.Thread", _FakeThread)

    client = TestClient(app)

    resp_post = client.post("/api/scout/search", json={"query": "ASML", "genre": "ai_tech", "limit": 5})
    assert resp_post.status_code == 200
    assert resp_post.json()[0]["search_query"] == "ASML"

    resp_get = client.get("/api/scout/search?q=ASML&genre=ai_tech")
    assert resp_get.status_code == 200
    assert resp_get.json()[0]["source_urls"] == ["https://example.com/asml-monopoly"]

    job_resp = client.post(
        "/api/jobs",
        json={
            "topic": "Why ASML Controls Every 2nm AI Chip",
            "genre": "ai_tech",
            "aspect_ratio": "9:16",
            "target_seconds": 35,
            "source_urls": ["https://example.com/asml-monopoly"],
            "search_query": "ASML",
        },
    )
    assert job_resp.status_code == 200
    job_id = job_resp.json()["id"]

    # Clean up test DB row & verify stored fields
    db = SessionLocal()
    try:
        saved = db.get(VideoJob, job_id)
        assert saved is not None
        assert saved.search_query == "ASML"
        assert "https://example.com/asml-monopoly" in (saved.source_urls_json or "")
        assert dispatched_args and dispatched_args[0][-2:] == (["https://example.com/asml-monopoly"], "ASML")
        db.delete(saved)
        db.commit()
    finally:
        db.close()

    # Ensure dashboard template exposes guided search UI
    dash = client.get("/")
    assert dash.status_code == 200
    assert "Search Angles" in dash.text
    assert "/api/scout/search" in dash.text


def test_narration_segment_recovered_from_phrases_and_editorial_text() -> None:
    """Ensure omitted narration_segment fields never leave TTS with empty text."""
    raw = {
        "video_id": "epxlain_asml_recovery_test",
        "title": "Why ASML Controls Every 2nm Chip",
        "visual_theme": "insider_studio",
        "aspect_ratio": "9:16",
        "fps": 30,
        "total_duration_frames": 180,
        "scenes": [
            {
                "scene_id": "s1",
                "scene_type": "FloatingHeroAnchor",
                "phrases": ["**One Dutch company**", "owns ^100%^ of EUV"],
                "narration_segment": "",
            },
            {
                "scene_id": "s2",
                "scene_type": "ZoomingScreenPan",
                "phrases": ["Costs **$380M** per _machine_"],
            },
        ],
    }
    sb = VideoStoryboard.model_validate(raw)
    sb.scenes = [analyst.sanitize_scene_props(sc, fallback_title=sb.title) for sc in sb.scenes]
    assert sb.scenes[0].narration_segment == "One Dutch company owns 100% of EUV"
    assert sb.scenes[1].narration_segment == "Costs $380M per machine"
    extracted = audio._extract_full_narration(sb)
    assert "One Dutch company owns 100% of EUV" in extracted
    assert "Costs $380M per machine" in extracted
