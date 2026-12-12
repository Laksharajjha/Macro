"""Unit tests for multi-genre scout, analyst, audio alignment, and VideoJob SQLite state."""

from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.jobs import get_db
from app.db.session import Base
from app.main import app
from app.models.video import VideoJob
from app.pipeline.analyst import build_mock_storyboard
from app.pipeline.audio import _align_scenes_to_timestamps, _char_alignment_to_words
from app.pipeline.scout import (
    ALL_GENRES,
    MarketSeries,
    TimeSeriesPoint,
    TopicCandidate,
    _analyze_series_anomaly,
)
from app.schemas.storyboard import WordTimestamp


def test_char_alignment_to_words() -> None:
    chars = list("Yield curve flipped")
    starts = [i * 0.05 for i in range(len(chars))]
    ends = [s + 0.04 for s in starts]
    words = _char_alignment_to_words(chars, starts, ends)

    assert [w.word for w in words] == ["Yield", "curve", "flipped"]
    assert words[0].start_ms == 0
    assert words[1].start_ms > words[0].end_ms
    assert all(w.end_ms >= w.start_ms for w in words)


def test_multi_genre_anomaly_scoring() -> None:
    assert len(ALL_GENRES) == 4
    pts = [TimeSeriesPoint(date=f"2026-01-{i+1:02d}", value=100.0 - i * 2.5) for i in range(20)]
    ser = MarketSeries(symbol="IGV", source="yfinance", title="SaaS ETF", unit="$", points=pts)
    anomaly_score, viral_score, hook, summary, latest = _analyze_series_anomaly(ser, has_live_headline=True)

    assert anomaly_score > 0
    assert 0.0 <= viral_score <= 100.0
    assert "IGV" in summary
    assert latest == pts[-1].value
    assert "SaaS ETF" in hook


def test_mock_storyboard_7_scenes_and_frame_alignment() -> None:
    candidate = TopicCandidate(
        topic_id="test_t10y2y",
        genre="markets",
        title="10Y-2Y Yield Curve Inversion",
        hook_angle="Spread flipped positive",
        statistical_summary="T10Y2Y moved from -1.07% to +0.42%.",
        anomaly_score=65.0,
        viral_potential_score=84.5,
        primary_metric_value=0.42,
        primary_metric_unit="%",
        series=[
            MarketSeries(
                symbol="T10Y2Y",
                source="fred",
                title="10Y-2Y Spread",
                unit="%",
                points=[
                    TimeSeriesPoint(date="2023-03-01", value=-1.07),
                    TimeSeriesPoint(date="2024-01-01", value=-0.35),
                    TimeSeriesPoint(date="2025-01-01", value=0.25),
                    TimeSeriesPoint(date="2026-01-01", value=0.42),
                ],
            )
        ],
    )
    sb = build_mock_storyboard(candidate, target_seconds=35, aspect_ratio="9:16")
    assert sb.aspect_ratio == "9:16"
    assert sb.fps == 30
    assert sb.hook_badge != ""
    assert sb.loop_bridge_text != ""
    assert len(sb.scenes) >= 6
    assert len({s.scene_type for s in sb.scenes}) >= 4
    assert sb.scenes[0].scene_type in (
        "NewspaperHighlight",
        "KineticStatHero",
        "SplitVersusClash",
        "TerminalCodeReveal",
    )
    for i in range(1, len(sb.scenes)):
        assert sb.scenes[i].scene_type != sb.scenes[i - 1].scene_type

    words: list[WordTimestamp] = []
    t_ms = 0
    for sc in sb.scenes:
        for tok in sc.narration_segment.split():
            words.append(WordTimestamp(word=tok, start_ms=t_ms, end_ms=t_ms + 220))
            t_ms += 250

    _align_scenes_to_timestamps(sb, words)
    assert sb.scenes[0].start_frame == 0
    assert sum(s.duration_frames for s in sb.scenes) == sb.total_duration_frames
    assert len(sb.word_timestamps) == len(words)


def test_video_job_state_transitions_and_api(tmp_path) -> None:
    db_file = tmp_path / "test_jobs.db"
    test_engine = create_engine(
        f"sqlite:///{db_file}", connect_args={"check_same_thread": False}
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        db = TestingSessionLocal()
        try:
            yield db
        finally:
            db.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        db = TestingSessionLocal()
        job = VideoJob(
            video_id="macro_test_01",
            topic="Fed Liquidity Shock",
            genre="markets",
            aspect_ratio="9:16",
            status="SCOUTING",
        )
        db.add(job)
        db.commit()
        db.refresh(job)
        job_id = job.id

        for next_state in ("SCRIPTING", "AUDIO_SYNC", "RENDERING", "READY"):
            job.status = next_state
            db.commit()
        db.close()

        client = TestClient(app)
        assert client.get("/").status_code == 200
        assert client.get("/health").json() == {"status": "ok"}

        jobs_resp = client.get("/api/jobs")
        assert jobs_resp.status_code == 200
        assert jobs_resp.json()[0]["status"] == "READY"

        approve_resp = client.post(f"/api/jobs/{job_id}/approve")
        assert approve_resp.status_code == 200
        assert approve_resp.json()["status"] == "APPROVED"
    finally:
        app.dependency_overrides.clear()


def test_generate_with_fallback_retries_and_switches_models(monkeypatch) -> None:
    from types import SimpleNamespace

    from google.genai import errors as genai_errors

    from app.pipeline.llm import generate_with_fallback

    monkeypatch.setattr("app.pipeline.llm.time.sleep", lambda _s: None)
    called_models: list[str] = []

    class FakeModels:
        def generate_content(self, *, model: str, contents, config=None):
            called_models.append(model)
            if model == "gemini-3.8-flash":
                raise genai_errors.ServerError(503, {"error": {"message": "overloaded"}})
            if model == "gemini-3.5-flash-lite":
                raise genai_errors.ClientError(429, {"error": {"message": "rate limited"}})
            return SimpleNamespace(text='{"ok": true}')

    fake_client = SimpleNamespace(models=FakeModels())
    resp = generate_with_fallback(
        fake_client,  # type: ignore[arg-type]
        model="gemini-3.8-flash",
        contents="test",
        max_retries_per_model=2,
        base_delay_seconds=0.01,
    )
    assert resp.text == '{"ok": true}'
    # Should not duplicate gemini-3.8-flash, should retry each twice and succeed on gemini-3.1-flash-lite
    assert called_models == [
        "gemini-3.8-flash",
        "gemini-3.8-flash",
        "gemini-3.5-flash-lite",
        "gemini-3.5-flash-lite",
        "gemini-3.1-flash-lite",
    ]


def test_edge_tts_retries_empty_stream_and_rotates_voices(monkeypatch, tmp_path) -> None:
    """Attempt 1 writes a 0-byte raw_edge.mp3; attempt 2 rotates voice and writes >1KB."""
    from pathlib import Path

    from app.pipeline import audio as audio_mod

    monkeypatch.setattr(audio_mod.time, "sleep", lambda _s: None)
    attempted_voices: list[str] = []

    class FakeCommunicate:
        def __init__(self, text: str, voice: str, rate: str = "+0%") -> None:
            self.voice = voice

        async def save(self, out_path: str) -> None:
            attempted_voices.append(self.voice)
            target = Path(out_path)
            if len(attempted_voices) == 1:
                target.write_bytes(b"")  # 0-byte empty stream on attempt 1
            else:
                target.write_bytes(b"ID3" + b"\x00" * 2048)  # valid >1KB MP3 on attempt 2

    monkeypatch.setattr(audio_mod.edge_tts, "Communicate", FakeCommunicate)
    raw_mp3 = tmp_path / "raw_edge.mp3"
    ok = audio_mod._synthesize_edge_tts("Hello world narration.", raw_mp3)

    assert ok is True
    assert len(attempted_voices) == 2
    assert attempted_voices[0] != attempted_voices[1]
    assert raw_mp3.exists() and raw_mp3.stat().st_size > 1024


def test_normalize_text_for_tts_expands_numbers_and_strips_markup() -> None:
    from app.pipeline.audio import normalize_text_for_tts

    assert normalize_text_for_tts("100 million") == "one hundred million"
    assert "O O" not in normalize_text_for_tts("100 million")
    assert normalize_text_for_tts("100M users") == "one hundred million users"
    assert normalize_text_for_tts("100B valuation") == "one hundred billion valuation"
    assert normalize_text_for_tts("Over **100 billion** chips") == "Over one hundred billion chips"
    assert normalize_text_for_tts("Pricing went from $200 to 49x and 71.5x in 9:16 video") == (
        "Pricing went from 200 dollars to 49 times and 71.5 times in 9 by 16 video"
    )
    assert normalize_text_for_tts("<b>Total</b> is ^100^ right now.") == "Total is one hundred right now."


def test_enforce_editorial_pacing_splits_slow_beats() -> None:
    from app.pipeline.analyst import enforce_editorial_pacing
    from app.schemas.storyboard import VideoStoryboard, ZoomingScreenPanScene

    sb = VideoStoryboard(
        video_id="pacing_test_01",
        title="ASML EUV Monopoly",
        visual_theme="insider_studio",
        aspect_ratio="9:16",
        fps=30,
        total_duration_frames=144,
        scenes=[
            ZoomingScreenPanScene(
                scene_id="beat_slow",
                start_frame=0,
                duration_frames=144,  # 4.8s -> should split into 2 rapid beats
                narration_segment=(
                    "Their annual filings confirm ASML ships one hundred percent of EUV machines today."
                ),
                screen_title="ASML Filing",
                screen_lines=["Sole supplier of EUV lithography."],
                zoom_from=1.0,
                zoom_to=1.3,
                pan_from=0.0,
                pan_to=120.0,
                phrases=["Their filings confirm **ASML**", "ships ^100%^ of EUV"],
            )
        ],
    )
    paced = enforce_editorial_pacing(sb)
    assert len(paced.scenes) == 2
    assert paced.scenes[0].duration_frames <= 96
    assert paced.scenes[1].duration_frames <= 96
    assert paced.scenes[0].start_frame == 0
    assert paced.scenes[1].start_frame == paced.scenes[0].duration_frames
    assert paced.scenes[0].zoom_to == paced.scenes[1].zoom_from


def test_simpleicons_fetch_and_aspect_ratio_guard(monkeypatch, tmp_path) -> None:
    from app.services import media_fetcher

    assert media_fetcher.resolve_simpleicon_slug("OpenAI") == "openai"
    assert media_fetcher.resolve_simpleicon_slug("NVIDIA H100") == "nvidia"
    assert media_fetcher._has_clean_aspect_ratio(1600, 1000) is True
    assert media_fetcher._has_clean_aspect_ratio(3000, 120) is False  # ultrathin banner rejected

    class _FakeResp:
        status_code = 200
        text = '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 24 24"><path d="M0 0h24v24H0z"/></svg>'

    class _FakeClient:
        def __init__(self, *args, **kwargs):
            pass

        def __enter__(self):
            return self

        def __exit__(self, *args):
            return False

        def get(self, url: str):
            return _FakeResp()

    monkeypatch.setattr(media_fetcher.httpx, "Client", _FakeClient)
    hit = media_fetcher.fetch_brand_icon("nvidia", tmp_path)
    assert hit is not None
    assert hit["credit"] == "SimpleIcons"
    assert hit["local_path"].endswith("icon_nvidia.svg")

