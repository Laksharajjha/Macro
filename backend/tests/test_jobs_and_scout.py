"""Tests for multi-genre scout scoring, SQLite VideoJob persistence, and approval transitions."""

from fastapi.testclient import TestClient

from app.db.session import SessionLocal
from app.main import app
from app.models.video import VideoJob
from app.pipeline.scout import ALL_GENRES, MarketSeries, TimeSeriesPoint, _analyze_series_anomaly


def test_all_five_genres_defined() -> None:
    assert len(ALL_GENRES) == 5
    assert set(ALL_GENRES) == {
        "ai_tech",
        "startup_autopsy",
        "crypto_onchain",
        "macro_markets",
        "geopolitics_supply",
    }


def test_viral_potential_score_range() -> None:
    series = MarketSeries(
        symbol="NVDA",
        source="yfinance",
        title="NVIDIA",
        unit="$",
        points=[
            TimeSeriesPoint(date=f"2026-01-{i:02d}", value=100.0 + (i * 2.0 if i < 20 else -i * 1.5))
            for i in range(1, 31)
        ],
    )
    anomaly_score, viral_score, hook, summary, latest = _analyze_series_anomaly(
        series, has_live_headline=True
    )
    assert anomaly_score > 0
    assert 0.0 <= viral_score <= 100.0
    assert "NVIDIA" in hook
    assert "latest=" in summary
    assert latest == series.points[-1].value


def test_video_job_sqlite_state_transitions() -> None:
    db = SessionLocal()
    try:
        job = VideoJob(
            video_id="test_job_001",
            topic="Test Yield Curve",
            genre="macro_markets",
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
            db.refresh(job)
            assert job.status == next_state
    finally:
        db.close()

    client = TestClient(app)
    res_get = client.get(f"/api/jobs/{job_id}")
    assert res_get.status_code == 200
    assert res_get.json()["status"] == "READY"

    res_approve = client.post(f"/api/jobs/{job_id}/approve")
    assert res_approve.status_code == 200
    assert res_approve.json()["status"] == "APPROVED"

    res_reject = client.post(f"/api/jobs/{job_id}/reject")
    assert res_reject.status_code == 200
    assert res_reject.json()["status"] == "REJECTED"

    # Cleanup test row
    db = SessionLocal()
    try:
        row = db.get(VideoJob, job_id)
        if row:
            db.delete(row)
            db.commit()
    finally:
        db.close()
