"""High-CTR 1280x720 thumbnail generator using headless Chrome."""

from __future__ import annotations

import html
import logging
import os
import shutil
import subprocess
import tempfile
from pathlib import Path

from app.schemas.storyboard import LineChartScene, StatHeroScene, VideoStoryboard

logger = logging.getLogger(__name__)

_REPO_ROOT = Path(__file__).resolve().parents[3]
_THUMBS_ROOT = _REPO_ROOT / "renderer" / "public" / "thumbs"


def _find_chrome() -> str:
    env_bin = os.getenv("REMOTION_BROWSER_EXECUTABLE")
    if env_bin and Path(env_bin).exists():
        return env_bin
    mac_chrome = "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome"
    if Path(mac_chrome).exists():
        return mac_chrome
    for name in ("google-chrome", "chromium", "chromium-browser"):
        found = shutil.which(name)
        if found:
            return found
    raise FileNotFoundError("Chrome/Chromium executable not found for thumbnail generation.")


def _extract_hero_stat_and_sparkline(storyboard: VideoStoryboard) -> tuple[str, list[float]]:
    stat_text = "SIGNAL"
    spark_vals = [12.0, 19.0, 15.0, 28.0, 22.0, 35.0]
    for sc in storyboard.scenes:
        if isinstance(sc, StatHeroScene):
            val_str = f"{sc.target_value:g}"
            stat_text = f"{sc.prefix}{val_str}{sc.suffix}"
            break
    for sc in storyboard.scenes:
        if isinstance(sc, LineChartScene) and len(sc.data_points) >= 2:
            spark_vals = [p.value for p in sc.data_points]
            break
    return stat_text, spark_vals


def _sparkline_svg(values: list[float], color: str) -> str:
    w, h = 520, 220
    mn, mx = min(values), max(values)
    span = (mx - mn) or 1.0
    pts: list[tuple[float, float]] = []
    for i, v in enumerate(values):
        x = 20 + (i / max(1, len(values) - 1)) * (w - 40)
        y = h - 24 - ((v - mn) / span) * (h - 48)
        pts.append((x, y))
    d = " ".join(f"{'M' if i == 0 else 'L'} {x:.1f} {y:.1f}" for i, (x, y) in enumerate(pts))
    area = f"{d} L {pts[-1][0]:.1f} {h} L {pts[0][0]:.1f} {h} Z"
    last_x, last_y = pts[-1]
    return f"""
    <svg width="{w}" height="{h}" viewBox="0 0 {w} {h}" style="overflow:visible;">
      <defs>
        <linearGradient id="sg" x1="0" y1="0" x2="0" y2="1">
          <stop offset="0%" stop-color="{color}" stop-opacity="0.45"/>
          <stop offset="100%" stop-color="{color}" stop-opacity="0.0"/>
        </linearGradient>
      </defs>
      <path d="{area}" fill="url(#sg)"/>
      <path d="{d}" fill="none" stroke="{color}" stroke-width="7" stroke-linecap="round" stroke-linejoin="round"/>
      <circle cx="{last_x:.1f}" cy="{last_y:.1f}" r="12" fill="#FFFFFF" stroke="{color}" stroke-width="5"/>
    </svg>
    """


def _build_thumbnail_html(
    storyboard: VideoStoryboard,
    variant: int,
    stat_text: str,
    spark_vals: list[float],
) -> str:
    is_cyan = variant == 0
    accent = "#00F5D4" if is_cyan else "#FF4D6D"
    badge = storyboard.hook_badge or ("DATA BREAKDOWN" if is_cyan else "MARKET SHOCK")
    title = html.escape(storyboard.title[:68])
    stat_esc = html.escape(stat_text)
    badge_esc = html.escape(badge)
    spark_html = _sparkline_svg(spark_vals, accent)

    return f"""<!DOCTYPE html>
<html>
<head>
<meta charset="utf-8" />
<style>
  * {{ box-sizing: border-box; margin: 0; padding: 0; }}
  body {{
    width: 1280px;
    height: 720px;
    background: #07090E;
    color: #F8FAFC;
    font-family: -apple-system, BlinkMacSystemFont, "Inter", "Segoe UI", sans-serif;
    overflow: hidden;
    position: relative;
    display: flex;
    align-items: center;
    padding: 64px 72px;
  }}
  .glow {{
    position: absolute;
    right: -80px;
    top: -80px;
    width: 720px;
    height: 720px;
    border-radius: 50%;
    background: radial-gradient(circle, {accent}38 0%, transparent 68%);
    filter: blur(40px);
  }}
  .grid {{
    position: absolute;
    inset: 0;
    background-image: radial-gradient(rgba(148,163,184,0.18) 1.5px, transparent 1.5px);
    background-size: 34px 34px;
  }}
  .content {{
    position: relative;
    z-index: 2;
    display: flex;
    width: 100%;
    justify-content: space-between;
    align-items: center;
    gap: 44px;
  }}
  .left {{ flex: 1.25; display: flex; flex-direction: column; gap: 26px; }}
  .pill {{
    display: inline-flex;
    align-items: center;
    gap: 10px;
    align-self: flex-start;
    padding: 10px 22px;
    border-radius: 999px;
    background: {accent}22;
    border: 2px solid {accent};
    color: {accent};
    font-weight: 800;
    font-size: 22px;
    letter-spacing: 0.08em;
    text-transform: uppercase;
  }}
  .title {{
    font-size: 62px;
    font-weight: 900;
    line-height: 1.08;
    letter-spacing: -0.03em;
    text-shadow: 0 8px 32px rgba(0,0,0,0.7);
  }}
  .right {{
    flex: 0.9;
    background: rgba(17, 22, 34, 0.92);
    border: 2px solid {accent}88;
    border-radius: 28px;
    padding: 36px 34px;
    box-shadow: 0 28px 64px rgba(0,0,0,0.75), 0 0 48px {accent}28;
    display: flex;
    flex-direction: column;
    align-items: center;
    gap: 16px;
  }}
  .stat {{
    font-family: ui-monospace, SFMono-Regular, Menlo, monospace;
    font-size: 96px;
    font-weight: 900;
    color: {accent};
    letter-spacing: -0.04em;
    text-shadow: 0 0 36px {accent}70;
  }}
</style>
</head>
<body>
  <div class="grid"></div>
  <div class="glow"></div>
  <div class="content">
    <div class="left">
      <div class="pill">{badge_esc}</div>
      <div class="title">{title}</div>
    </div>
    <div class="right">
      <div class="stat">{stat_esc}</div>
      {spark_html}
    </div>
  </div>
</body>
</html>
"""


def generate_thumbnails(storyboard: VideoStoryboard) -> tuple[str, str]:
    """Generate 2 high-CTR 1280x720 PNG thumbnails and return their public relative paths."""
    chrome_bin = _find_chrome()
    out_dir = _THUMBS_ROOT / storyboard.video_id
    out_dir.mkdir(parents=True, exist_ok=True)

    stat_text, spark_vals = _extract_hero_stat_and_sparkline(storyboard)
    rel_paths: list[str] = []

    with tempfile.TemporaryDirectory() as tmpdir:
        for variant in (0, 1):
            html_path = Path(tmpdir) / f"thumb_{variant}.html"
            png_path = out_dir / f"thumb_{variant}.png"
            html_path.write_text(
                _build_thumbnail_html(storyboard, variant, stat_text, spark_vals),
                encoding="utf-8",
            )
            cmd = [
                chrome_bin,
                "--headless=new",
                "--disable-gpu",
                "--no-sandbox",
                "--hide-scrollbars",
                "--window-size=1280,720",
                f"--screenshot={png_path}",
                f"file://{html_path}",
            ]
            subprocess.run(cmd, check=True, capture_output=True, timeout=30)
            rel_paths.append(f"thumbs/{storyboard.video_id}/thumb_{variant}.png")
            logger.info("Generated thumbnail %s", png_path)

    return rel_paths[0], rel_paths[1]
