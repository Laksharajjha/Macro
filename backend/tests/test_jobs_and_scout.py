"""Tests for 4-pillar Data Scout rotation and VideoJob SQLite state transitions."""

from app.db.session import SessionLocal
from app.models.video import VideoJob
from app.pipeline.scout import (
    ALL_GENRES,
    MarketSeries,
    TimeSeriesPoint,
    _analyze_series_anomaly,
    discover_anomalies,
)


def test_all_four_editorial_pillars_defined() -> None:
    assert ALL_GENRES == (
        "ai_tech",
        "geopolitics_macro",
        "business_strategy",
        "markets",
    )


def test_viral_potential_score_range() -> None:
    pts = [TimeSeriesPoint(date=f"2026-01-{i+1:02d}", value=100.0 + i * 3.0) for i in range(15)]
    ser = MarketSeries(symbol="TEST", source="fred", title="Test Series", unit="%", points=pts)
    anomaly, viral, hook, _summary, _latest = _analyze_series_anomaly(ser, has_live_headline=True)
    assert anomaly >= 0.0
    assert 0.0 <= viral <= 100.0
    assert "Test Series" in hook


def test_discover_anomalies_rotates_across_four_pillars(monkeypatch) -> None:
    from app.pipeline.scout import TopicCandidate

    def _fake(genre: str):
        return [
            TopicCandidate(
                topic_id=f"{genre}_1",
                genre=genre,  # type: ignore[arg-type]
                title=f"Story {genre}",
                hook_angle="Hook",
                statistical_summary="Summary",
                anomaly_score=50.0,
                viral_potential_score=80.0,
                primary_metric_value=10.0,
            )
        ]

    monkeypatch.setattr("app.pipeline.scout._scout_ai_tech_stories", lambda: _fake("ai_tech"))
    monkeypatch.setattr("app.pipeline.scout._scout_geopolitics_macro_stories", lambda: _fake("geopolitics_macro"))
    monkeypatch.setattr("app.pipeline.scout._scout_business_strategy_stories", lambda: _fake("business_strategy"))
    monkeypatch.setattr("app.pipeline.scout._scout_high_signal_market_catalysts", lambda: _fake("markets"))

    results = discover_anomalies(max_candidates=4)
    assert [r.genre for r in results] == [
        "ai_tech",
        "geopolitics_macro",
        "business_strategy",
        "markets",
    ]


def test_video_job_sqlite_state_transitions() -> None:
    db = SessionLocal()
    try:
        job = VideoJob(
            video_id="test_job_001",
            topic="Test Yield Curve",
            genre="markets",
            aspect_ratio="9:16",
            status="SCOUTING",
        )
        db.add(job)
        db.commit()
        db.refresh(job)

        for status in ("SCRIPTING", "AUDIO_SYNC", "RENDERING", "AWAITING_APPROVAL", "APPROVED"):
            job.status = status
            db.commit()

        fetched = db.get(VideoJob, job.id)
        assert fetched is not None
        assert fetched.status == "APPROVED"

        db.delete(fetched)
        db.commit()
    finally:
        db.close()
