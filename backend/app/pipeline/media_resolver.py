"""Resolve MediaFrameCard queries into local Remotion assets with automatic fallback."""

from __future__ import annotations

import logging
from pathlib import Path

from app.schemas.storyboard import (
    BezelHeroScene,
    KineticQuoteCardScene,
    MediaFrameCardScene,
    MedallionVersusScene,
    Scene,
    TactileExplainerScene,
    VideoStoryboard,
)
from app.services.media_fetcher import fetch_beat_image

logger = logging.getLogger(__name__)

_REPO_ROOT = Path(__file__).resolve().parents[3]
_RENDERER_PUBLIC = _REPO_ROOT / "renderer" / "public"


def resolve_storyboard_media(storyboard: VideoStoryboard, job_id: str) -> VideoStoryboard:
    """Download MediaFrameCard images into renderer/public/assets/<job_id>/ or fall back cleanly."""
    clean_job_id = "".join(c if (c.isalnum() or c in "-_") else "_" for c in job_id).strip("_") or "default"
    dest_dir = _RENDERER_PUBLIC / "assets" / clean_job_id

    updated_scenes: list[Scene] = []
    for scene in storyboard.scenes:
        if isinstance(scene, MediaFrameCardScene):
            result = fetch_beat_image(scene.query, dest_dir)
            if result and Path(result["local_path"]).exists():
                filename = Path(result["local_path"]).name
                scene.local_path = f"assets/{clean_job_id}/{filename}"
                if not scene.credit:
                    scene.credit = result["credit"]
                if not scene.sublabel and result["caption"]:
                    scene.sublabel = result["caption"]
                updated_scenes.append(scene)
            else:
                logger.warning(
                    "No image found for query %r in scene %s; falling back to KineticQuoteCard",
                    scene.query,
                    scene.scene_id,
                )
                updated_scenes.append(
                    KineticQuoteCardScene(
                        scene_id=scene.scene_id,
                        start_frame=scene.start_frame,
                        duration_frames=scene.duration_frames,
                        narration_segment=scene.narration_segment,
                        sfx_cue=scene.sfx_cue,
                        transition_type=scene.transition_type,
                        quote_text=scene.headline,
                        attribution=scene.sublabel or "MacroPulse Research",
                        sublabel=scene.narration_segment,
                        accent_color=scene.accent_color,
                    )
                )
        elif isinstance(scene, (TactileExplainerScene, BezelHeroScene)):
            if scene.image_query.strip():
                result = fetch_beat_image(scene.image_query, dest_dir)
                if result and Path(result["local_path"]).exists():
                    filename = Path(result["local_path"]).name
                    scene.local_path = f"assets/{clean_job_id}/{filename}"
            if isinstance(scene, TactileExplainerScene):
                for med in scene.medallions:
                    if med.icon_query.strip():
                        m_res = fetch_beat_image(med.icon_query, dest_dir)
                        if m_res and Path(m_res["local_path"]).exists():
                            med.local_path = f"assets/{clean_job_id}/{Path(m_res['local_path']).name}"
            updated_scenes.append(scene)
        elif isinstance(scene, MedallionVersusScene):
            for med in scene.medallions:
                if med.icon_query.strip():
                    m_res = fetch_beat_image(med.icon_query, dest_dir)
                    if m_res and Path(m_res["local_path"]).exists():
                        med.local_path = f"assets/{clean_job_id}/{Path(m_res['local_path']).name}"
            updated_scenes.append(scene)
        else:
            updated_scenes.append(scene)

    storyboard.scenes = updated_scenes
    return storyboard
