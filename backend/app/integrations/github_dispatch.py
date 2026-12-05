"""GitHub Actions workflow_dispatch & temporary private Release asset storage."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import Any

import httpx

from app.core.config import settings

logger = logging.getLogger(__name__)


def is_github_cloud_configured() -> bool:
    return bool(settings.github_token and settings.github_repo)


def dispatch_render_workflow(
    *,
    job_id: str = "",
    aspect_ratio: str = "9:16",
    genre: str = "macro_markets",
    topic: str = "",
    mode: str = "render",
    ref: str = "main",
) -> bool:
    """Trigger /.github/workflows/render_video.yml via GitHub workflow_dispatch."""
    if not is_github_cloud_configured():
        return False

    url = (
        f"https://api.github.com/repos/{settings.github_repo}"
        "/actions/workflows/render_video.yml/dispatches"
    )
    headers = {
        "Authorization": f"Bearer {settings.github_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    payload: dict[str, Any] = {
        "ref": ref,
        "inputs": {
            "job_id": job_id,
            "aspect_ratio": aspect_ratio,
            "genre": genre,
            "topic": topic,
            "mode": mode,
        },
    }
    with httpx.Client(timeout=20.0) as client:
        resp = client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
    logger.info(
        "Dispatched render_video.yml (mode=%s, job_id=%s, aspect=%s)",
        mode,
        job_id,
        aspect_ratio,
    )
    return True


def cancel_github_workflow_run(run_id: str | None = None) -> bool:
    """Cancel a specific or active GitHub Actions render_video.yml workflow run."""
    if not is_github_cloud_configured():
        return False

    headers = {
        "Authorization": f"Bearer {settings.github_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    base_url = f"https://api.github.com/repos/{settings.github_repo}"
    cancelled = False

    with httpx.Client(timeout=20.0) as client:
        if run_id:
            resp = client.post(f"{base_url}/actions/runs/{run_id}/cancel", headers=headers)
            if resp.status_code in (202, 204):
                logger.info("Cancelled GitHub Actions run %s", run_id)
                return True

        for status in ("in_progress", "queued"):
            runs_resp = client.get(
                f"{base_url}/actions/runs",
                params={"status": status, "per_page": 10},
                headers=headers,
            )
            if runs_resp.status_code != 200:
                continue
            for run in runs_resp.json().get("workflow_runs", []):
                if "render_video.yml" in (run.get("path") or "") or run.get("name") == "Cloud Video Render & Publish Worker":
                    rid = run.get("id")
                    if rid:
                        c_resp = client.post(f"{base_url}/actions/runs/{rid}/cancel", headers=headers)
                        if c_resp.status_code in (202, 204):
                            logger.info("Cancelled active GitHub Actions run %s (%s)", rid, status)
                            cancelled = True

    return cancelled


def upload_release_artifacts(tag: str, files: list[Path]) -> str:
    """Create a temporary draft/prerelease GitHub Release and upload MP4 + thumbnails."""
    if not is_github_cloud_configured():
        raise RuntimeError("GITHUB_TOKEN and GITHUB_REPO are required for release artifact upload.")

    headers = {
        "Authorization": f"Bearer {settings.github_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    base_url = f"https://api.github.com/repos/{settings.github_repo}"

    with httpx.Client(timeout=120.0) as client:
        # Delete existing release if re-running same tag
        existing = client.get(f"{base_url}/releases/tags/{tag}", headers=headers)
        if existing.status_code == 200:
            rel_id = existing.json()["id"]
            client.delete(f"{base_url}/releases/{rel_id}", headers=headers)

        create_resp = client.post(
            f"{base_url}/releases",
            headers=headers,
            json={
                "tag_name": tag,
                "name": f"Cloud Render Artifact {tag}",
                "body": "Temporary render artifact awaiting Telegram approval.",
                "draft": False,
                "prerelease": True,
            },
        )
        create_resp.raise_for_status()
        upload_url = create_resp.json()["upload_url"].split("{")[0]

        for fp in files:
            if not fp.exists():
                continue
            content_type = "video/mp4" if fp.suffix == ".mp4" else "image/png"
            up_headers = {**headers, "Content-Type": content_type}
            up_resp = client.post(
                f"{upload_url}?name={fp.name}",
                headers=up_headers,
                content=fp.read_bytes(),
            )
            up_resp.raise_for_status()

    return tag


def download_release_artifacts(tag: str, dest_dir: Path) -> dict[str, Path]:
    """Download all assets from a GitHub Release tag into dest_dir."""
    if not is_github_cloud_configured():
        raise RuntimeError("GITHUB_TOKEN and GITHUB_REPO are required for release artifact download.")

    dest_dir.mkdir(parents=True, exist_ok=True)
    headers = {
        "Authorization": f"Bearer {settings.github_token}",
        "Accept": "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
    }
    base_url = f"https://api.github.com/repos/{settings.github_repo}"
    downloaded: dict[str, Path] = {}

    with httpx.Client(timeout=180.0, follow_redirects=True) as client:
        rel_resp = client.get(f"{base_url}/releases/tags/{tag}", headers=headers)
        rel_resp.raise_for_status()
        assets = rel_resp.json().get("assets", [])

        dl_headers = {
            "Authorization": f"Bearer {settings.github_token}",
            "Accept": "application/octet-stream",
        }
        for asset in assets:
            name = asset["name"]
            asset_url = asset["url"]
            r = client.get(asset_url, headers=dl_headers)
            r.raise_for_status()
            out_path = dest_dir / name
            out_path.write_bytes(r.content)
            downloaded[name] = out_path

    return downloaded
