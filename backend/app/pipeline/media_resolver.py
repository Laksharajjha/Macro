"""Resolve scene queries & brand icons into local Remotion assets with automatic fallback."""

from __future__ import annotations

import logging
from pathlib import Path
from typing import TypedDict

from app.schemas.storyboard import (
    BezelHeroScene,
    CornerFramedBulletRevealScene,
    FloatingHeroAnchorScene,
    KineticQuoteCardScene,
    MediaFrameCardScene,
    MedallionItem,
    MedallionVersusScene,
    MultiIconGridPopScene,
    Scene,
    SequentialFlowBuildScene,
    TactileExplainerScene,
    VideoStoryboard,
    ZoomingScreenPanScene,
)
from app.services.media_fetcher import fetch_beat_image, fetch_brand_icon

logger = logging.getLogger(__name__)

_REPO_ROOT = Path(__file__).resolve().parents[3]
_RENDERER_PUBLIC = _REPO_ROOT / "renderer" / "public"


class MediaResolutionStats(TypedDict):
    resolved_icons: int
    resolved_photos: int
    fallback_count: int


_LAST_MEDIA_STATS: MediaResolutionStats = {
    "resolved_icons": 0,
    "resolved_photos": 0,
    "fallback_count": 0,
}


def get_last_media_resolution_stats() -> MediaResolutionStats:
    """Return resolution counts from the most recent resolve_storyboard_media call."""
    return dict(_LAST_MEDIA_STATS)  # type: ignore[return-value]


def resolve_storyboard_media(storyboard: VideoStoryboard, job_id: str) -> VideoStoryboard:
    """Download SimpleIcons SVGs & editorial photos into renderer/public/assets/<job_id>/."""
    clean_job_id = "".join(c if (c.isalnum() or c in "-_") else "_" for c in job_id).strip("_") or "default"
    dest_dir = _RENDERER_PUBLIC / "assets" / clean_job_id

    updated_scenes: list[Scene] = []
    photo_cache: dict[str, str] = {}
    icon_cache: dict[str, str] = {}
    stats: MediaResolutionStats = {
        "resolved_icons": 0,
        "resolved_photos": 0,
        "fallback_count": 0,
    }

    def _cached_photo(query: str) -> str:
        key = query.strip().lower()
        if not key:
            return ""
        if key in photo_cache:
            if photo_cache[key]:
                stats["resolved_photos"] += 1
            else:
                stats["fallback_count"] += 1
            return photo_cache[key]
        res = fetch_beat_image(query, dest_dir)
        rel = ""
        if res and Path(res["local_path"]).exists():
            rel = f"assets/{clean_job_id}/{Path(res['local_path']).name}"
            stats["resolved_photos"] += 1
        else:
            stats["fallback_count"] += 1
        photo_cache[key] = rel
        return rel

    def _resolve_medallion(med: MedallionItem) -> None:
        if med.local_path:
            stats["resolved_icons"] += 1
            return
        icon_key = (med.icon_query or med.label or "").strip()
        if not icon_key:
            return
        cache_k = icon_key.lower()
        if cache_k not in icon_cache:
            res = fetch_brand_icon(icon_key, dest_dir)
            if not res and med.icon_query.strip():
                res = fetch_beat_image(med.icon_query, dest_dir)
            rel = ""
            if res and Path(res["local_path"]).exists():
                rel = f"assets/{clean_job_id}/{Path(res['local_path']).name}"
            icon_cache[cache_k] = rel

        if icon_cache[cache_k]:
            med.local_path = icon_cache[cache_k]
            stats["resolved_icons"] += 1
        elif med.icon_query.strip():
            stats["fallback_count"] += 1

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
                stats["resolved_photos"] += 1
                updated_scenes.append(scene)
            else:
                stats["fallback_count"] += 1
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
            if scene.image_query.strip() and not scene.local_path:
                scene.local_path = _cached_photo(scene.image_query)
            if isinstance(scene, TactileExplainerScene):
                for med in scene.medallions:
                    _resolve_medallion(med)
            updated_scenes.append(scene)
        elif isinstance(scene, MedallionVersusScene):
            for med in scene.medallions:
                _resolve_medallion(med)
            updated_scenes.append(scene)
        elif isinstance(
            scene,
            (
                FloatingHeroAnchorScene,
                ZoomingScreenPanScene,
                SequentialFlowBuildScene,
                CornerFramedBulletRevealScene,
                MultiIconGridPopScene,
            ),
        ):
            if isinstance(scene, (FloatingHeroAnchorScene, ZoomingScreenPanScene, CornerFramedBulletRevealScene)):
                if scene.image_query.strip() and not scene.local_path:
                    scene.local_path = _cached_photo(scene.image_query)
            meds: list[MedallionItem] = []
            if isinstance(scene, FloatingHeroAnchorScene):
                meds = [scene.anchor]
            elif isinstance(scene, SequentialFlowBuildScene):
                meds = [scene.left, scene.right]
            elif isinstance(scene, CornerFramedBulletRevealScene):
                meds = list(scene.corner_items)
            elif isinstance(scene, MultiIconGridPopScene):
                meds = list(scene.items)
            for med in meds:
                _resolve_medallion(med)
            updated_scenes.append(scene)
        else:
            updated_scenes.append(scene)

    _LAST_MEDIA_STATS.update(stats)
    logger.info(
        "Visual anchors for job %s: resolved=%d (icons=%d, photos=%d), fallbacks=%d",
        clean_job_id,
        stats["resolved_icons"] + stats["resolved_photos"],
        stats["resolved_icons"],
        stats["resolved_photos"],
        stats["fallback_count"],
    )
    storyboard.scenes = updated_scenes
    return storyboard
