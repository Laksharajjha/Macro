"""End-to-end CLI test runner: Scout -> Analyst -> Audio -> Thumbnails -> Remotion MP4 render."""

from __future__ import annotations

import argparse
import logging
import subprocess
import sys
from pathlib import Path

_BACKEND_DIR = Path(__file__).resolve().parents[1]
_REPO_ROOT = _BACKEND_DIR.parent
_RENDERER_DIR = _REPO_ROOT / "renderer"

if str(_BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(_BACKEND_DIR))

from app.pipeline.analyst import generate_storyboard  # noqa: E402
from app.pipeline.audio import synthesize_and_align  # noqa: E402
from app.pipeline.media_resolver import resolve_storyboard_media  # noqa: E402
from app.pipeline.scout import (  # noqa: E402
    ALL_GENRES,
    build_topic_candidate_for_query,
    discover_anomalies,
)
from app.pipeline.thumbnail import generate_thumbnails  # noqa: E402

logging.basicConfig(
    level=logging.INFO,
    format="%(asctime)s [%(levelname)s] %(name)s: %(message)s",
)
logger = logging.getLogger("test_generate")


def main() -> int:
    parser = argparse.ArgumentParser(
        description="Run the Macro Pulse Factory pipeline end-to-end."
    )
    group = parser.add_mutually_exclusive_group(required=True)
    group.add_argument("--topic", type=str, help="Custom macro/finance topic to generate.")
    group.add_argument(
        "--auto-discover",
        action="store_true",
        help="Automatically pick the top viral anomaly from Data Scout.",
    )
    parser.add_argument(
        "--genre",
        type=str,
        choices=list(ALL_GENRES),
        default=None,
        help="Optional genre filter for --auto-discover or topic hint.",
    )
    parser.add_argument(
        "--aspect-ratio",
        type=str,
        choices=["16:9", "9:16"],
        default="9:16",
        help="Target aspect ratio: 16:9 (landscape) or 9:16 (vertical Short).",
    )
    parser.add_argument(
        "--target-seconds",
        type=int,
        default=35,
        help="Target video duration in seconds (e.g. 30, 35, or 420).",
    )
    parser.add_argument(
        "--mock-audio",
        action="store_true",
        help="Skip TTS and use silent mock audio instead of edge-tts/ElevenLabs.",
    )
    args = parser.parse_args()

    # 1. Data Scout
    if args.auto_discover:
        logger.info("Running Multi-Genre Data Scout (genre=%s)...", args.genre or "ALL")
        candidates = discover_anomalies(max_candidates=8, genre=args.genre)
        if not candidates:
            raise RuntimeError("discover_anomalies() returned no candidates.")
        candidate = candidates[0]
        logger.info(
            "Top candidate [%s] %s (viral=%.1f, anomaly=%.2f) — %s",
            candidate.genre,
            candidate.topic_id,
            candidate.viral_potential_score,
            candidate.anomaly_score,
            candidate.hook_angle,
        )
    else:
        logger.info("Fetching verified market data for topic: %s", args.topic)
        candidate = build_topic_candidate_for_query(
            args.topic,
            genre=args.genre or "markets",
        )
        logger.info(
            "Prepared TopicCandidate %s [%s] with %d series",
            candidate.topic_id,
            candidate.genre,
            len(candidate.series),
        )

    # 2. Analyst & Storyboard Generator
    logger.info(
        "Generating %s storyboard (target_seconds=%d)...",
        args.aspect_ratio,
        args.target_seconds,
    )
    storyboard = generate_storyboard(
        candidate,
        target_seconds=args.target_seconds,
        aspect_ratio=args.aspect_ratio,
    )
    logger.info(
        "Generated %d scenes (%d frames @ %d fps, hook_badge=%r)",
        len(storyboard.scenes),
        storyboard.total_duration_frames,
        storyboard.fps,
        storyboard.hook_badge,
    )

    # 3. Voice, Alignment & Media Resolution
    logger.info("Synthesizing & aligning audio (mock_audio=%s)...", args.mock_audio)
    storyboard = synthesize_and_align(storyboard, mock_audio=args.mock_audio)
    storyboard = resolve_storyboard_media(storyboard, storyboard.video_id)
    logger.info(
        "Aligned %d words; total_duration_frames=%d; audio_path=%s",
        len(storyboard.word_timestamps),
        storyboard.total_duration_frames,
        storyboard.audio_path,
    )

    # 4. Generate 2 high-CTR 1280x720 thumbnails
    t0, t1 = generate_thumbnails(storyboard)
    logger.info("Generated thumbnails: %s, %s", t0, t1)

    # 5. Write validated storyboard.json to /renderer/public/sample_storyboard.json
    storyboard_out = _RENDERER_DIR / "public" / "sample_storyboard.json"
    storyboard_out.write_text(
        storyboard.model_dump_json(by_alias=True, indent=2),
        encoding="utf-8",
    )
    logger.info("Wrote validated storyboard to %s", storyboard_out)

    # 6. Render MP4 via Remotion CLI
    suffix = "9x16" if args.aspect_ratio == "9:16" else "16x9"
    out_rel = f"out/{storyboard.video_id}_{suffix}.mp4"
    cmd = [
        "npx",
        "remotion",
        "render",
        "src/index.ts",
        "MacroPulseVideo",
        out_rel,
        "--gl=angle",
        "--angle-backend=swiftshader",
        "--image-format=jpeg",
        "--jpeg-quality=95",
        "--crf=18",
        "--concurrency=2",
    ]
    logger.info("Running Remotion render: %s", " ".join(cmd))
    subprocess.run(cmd, cwd=str(_RENDERER_DIR), check=True)
    logger.info("Render complete: %s", _RENDERER_DIR / out_rel)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
