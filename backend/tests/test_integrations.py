"""Tests for Telegram callbacks, YouTube payload builder, render.yaml, and workflow YAML."""

from dataclasses import replace
from datetime import datetime, timedelta, timezone
from pathlib import Path

import yaml
from fastapi.testclient import TestClient
from sqlalchemy import create_engine
from sqlalchemy.orm import sessionmaker

from app.api.jobs import get_db
from app.core.config import settings
from app.db.session import Base
from app.integrations.telegram_bot import (
    build_approval_keyboard,
    process_callback_query,
)
from app.integrations.youtube import build_youtube_insert_body
from app.main import app
from app.models.video import VideoJob

_REPO_ROOT = Path(__file__).resolve().parents[2]


def test_youtube_payload_builder_9x16_and_16x9() -> None:
    job_short = VideoJob(
        video_id="amd_9x16",
        topic="AMD Volatility Shock",
        genre="ai_tech",
        aspect_ratio="9:16",
        description="AMD dropped 28.8% from peak.",
    )
    body_short = build_youtube_insert_body(job_short)
    assert body_short["snippet"]["categoryId"] == "27"
    assert "#Shorts" in body_short["snippet"]["title"]
    assert "Shorts" in body_short["snippet"]["tags"]
    assert body_short["status"]["privacyStatus"] == "private"
    assert body_short["status"]["selfDeclaredMadeForKids"] is False
    assert body_short["status"]["containsSyntheticMedia"] is True

    job_long = VideoJob(
        video_id="fed_16x9",
        topic="Fed Liquidity Deep Dive",
        genre="markets",
        aspect_ratio="16:9",
        description="Full macro liquidity breakdown.",
    )
    body_long = build_youtube_insert_body(job_long, privacy_status="unlisted")
    assert "#Shorts" not in body_long["snippet"]["title"]
    assert body_long["status"]["privacyStatus"] == "unlisted"


def test_telegram_callback_handlers_and_webhook_secret(tmp_path, monkeypatch) -> None:
    db_file = tmp_path / "tg_test.db"
    test_engine = create_engine(
        f"sqlite:///{db_file}", connect_args={"check_same_thread": False}
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    db = TestingSessionLocal()
    job = VideoJob(
        video_id="tg_job_01",
        topic="Treasury Curve Flip",
        genre="markets",
        aspect_ratio="9:16",
        status="AWAITING_APPROVAL",
        hook_badge="MACRO REGIME FLIP",
        selected_thumbnail_index=0,
    )
    db.add(job)
    db.commit()
    db.refresh(job)
    job_id = job.id

    kb = build_approval_keyboard(job_id)
    assert len(kb.inline_keyboard) == 2
    assert kb.inline_keyboard[0][0].callback_data == f"approve:{job_id}"
    assert kb.inline_keyboard[0][1].callback_data == f"swap_thumb:{job_id}"

    # Swap thumb 0 -> 1 -> 0
    msg1, cap1 = process_callback_query(f"swap_thumb:{job_id}", db)
    assert "Thumbnail #1" in msg1
    assert cap1 is not None and "Selected Thumb: #1" in cap1

    msg2, _ = process_callback_query(f"swap_thumb:{job_id}", db)
    assert "Thumbnail #0" in msg2

    # Reject
    msg_rej, _ = process_callback_query(f"reject:{job_id}", db)
    assert "rejected" in msg_rej.lower()
    assert db.get(VideoJob, job_id).status == "REJECTED"

    # Approve with cloud dispatch mocked
    monkeypatch.setattr(
        "app.integrations.telegram_bot.is_github_cloud_configured", lambda: True
    )
    dispatched = []
    monkeypatch.setattr(
        "app.integrations.telegram_bot.dispatch_render_workflow",
        lambda **kwargs: dispatched.append(kwargs) or True,
    )
    msg_app, _ = process_callback_query(f"approve:{job_id}", db)
    assert "Approved" in msg_app
    assert db.get(VideoJob, job_id).status == "APPROVED"
    assert dispatched and dispatched[0]["mode"] == "publish"
    db.close()

    # Test webhook secret verification
    def override_get_db():
        s = TestingSessionLocal()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override_get_db
    monkeypatch.setattr(
        "app.api.jobs.settings",
        replace(settings, telegram_webhook_secret="super-secret-token"),
    )
    try:
        client = TestClient(app)
        resp_bad = client.post(
            "/api/telegram/webhook",
            json={"update_id": 1},
            headers={"X-Telegram-Bot-Api-Secret-Token": "wrong"},
        )
        assert resp_bad.status_code == 403

        resp_ok = client.post(
            "/api/telegram/webhook",
            json={"update_id": 1},
            headers={"X-Telegram-Bot-Api-Secret-Token": "super-secret-token"},
        )
        assert resp_ok.status_code == 200
    finally:
        app.dependency_overrides.clear()


def test_render_yaml_and_github_workflow_syntax() -> None:
    render_cfg = yaml.safe_load((_REPO_ROOT / "render.yaml").read_text(encoding="utf-8"))
    assert "services" in render_cfg
    svc = render_cfg["services"][0]
    assert svc["name"] == "macro-pulse-api"
    assert svc["rootDir"] == "backend"
    assert "uvicorn app.main:app" in svc["startCommand"]

    wf_cfg = yaml.safe_load(
        (_REPO_ROOT / ".github" / "workflows" / "render_video.yml").read_text(
            encoding="utf-8"
        )
    )
    assert "jobs" in wf_cfg
    assert "cloud-video-worker" in wf_cfg["jobs"]


def test_queue_cancel_schedule_delete_and_youtube_publish_at(tmp_path, monkeypatch) -> None:
    db_file = tmp_path / "queue_test.db"
    test_engine = create_engine(
        f"sqlite:///{db_file}", connect_args={"check_same_thread": False}
    )
    TestingSessionLocal = sessionmaker(autocommit=False, autoflush=False, bind=test_engine)
    Base.metadata.create_all(bind=test_engine)

    def override_get_db():
        s = TestingSessionLocal()
        try:
            yield s
        finally:
            s.close()

    app.dependency_overrides[get_db] = override_get_db
    try:
        db = TestingSessionLocal()
        j_active = VideoJob(
            video_id="active_01",
            topic="AI Infra Shift",
            genre="ai_tech",
            aspect_ratio="9:16",
            status="RENDERING",
            github_run_id="998877",
        )
        j_done = VideoJob(
            video_id="done_01",
            topic="Oil Shock",
            genre="geopolitics_macro",
            aspect_ratio="9:16",
            status="PUBLISHED",
        )
        db.add_all([j_active, j_done])
        db.commit()
        db.refresh(j_active)
        db.refresh(j_done)
        active_id, done_id = j_active.id, j_done.id
        db.close()

        client = TestClient(app)

        # Schedule future publishAt
        future_dt = (datetime.now(timezone.utc) + timedelta(days=2)).replace(microsecond=0)
        sched_resp = client.patch(
            f"/api/jobs/{active_id}/schedule",
            json={"scheduled_publish_at": future_dt.isoformat()},
        )
        assert sched_resp.status_code == 200
        assert sched_resp.json()["scheduled_publish_at"] is not None

        # Verify YouTube insert body includes publishAt & forces private
        db2 = TestingSessionLocal()
        updated_job = db2.get(VideoJob, active_id)
        yt_body = build_youtube_insert_body(updated_job, privacy_status="public")
        assert yt_body["status"]["privacyStatus"] == "private"
        assert yt_body["status"]["publishAt"] == future_dt.strftime("%Y-%m-%dT%H:%M:%SZ")
        db2.close()

        # Cancel active job
        cancelled_runs = []
        monkeypatch.setattr("app.api.jobs.is_github_cloud_configured", lambda: True)
        monkeypatch.setattr(
            "app.api.jobs.cancel_github_workflow_run",
            lambda rid=None: cancelled_runs.append(rid) or True,
        )
        cancel_resp = client.post(f"/api/jobs/{active_id}/cancel")
        assert cancel_resp.status_code == 200
        assert cancel_resp.json()["status"] == "CANCELLED"
        assert cancelled_runs == ["998877"]

        # Delete single job
        del_resp = client.delete(f"/api/jobs/{done_id}")
        assert del_resp.status_code == 200
        assert del_resp.json()["deleted"] == 1

        # Clear inactive queue
        clear_resp = client.delete("/api/jobs?scope=inactive")
        assert clear_resp.status_code == 200
        assert clear_resp.json()["deleted"] == 1
        assert client.get("/api/jobs").json() == []
    finally:
        app.dependency_overrides.clear()
