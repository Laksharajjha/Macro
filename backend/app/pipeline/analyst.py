"""Retention & Hook-Engineered Script Agent powered by Google GenAI."""

from __future__ import annotations

import json
import logging
from typing import Any

from google import genai
from google.genai import types

from app.core.config import settings
from app.pipeline.llm import generate_with_fallback
from app.pipeline.scout import MarketSeries, TopicCandidate
from app.schemas.storyboard import (
    AspectRatio,
    ComparisonRow,
    EntityFlowEdge,
    EntityFlowNode,
    EntityFlowScene,
    EventTimelineScene,
    HeadlineCalloutScene,
    LineChartDataPoint,
    LineChartScene,
    RacingBarItem,
    RacingBarsScene,
    Scene,
    SplitComparisonScene,
    StatHeroScene,
    TimelineEvent,
    VideoStoryboard,
)

logger = logging.getLogger(__name__)

ANALYST_SYSTEM_PROMPT = """You are a Hook & Retention Architect for a high-RPM dark-mode explainer channel covering 4 editorial pillars:
- ai_tech (AI & Frontier Tech: model releases, compute/chips, robotics, developer infra)
- geopolitics_macro (Geopolitics & Global Economy: supply chains, energy, central banks, trade policy, India/global growth)
- business_strategy (Business Strategy & Tech Power Plays: corporate pivots, unit economics, startup vs. incumbent battles)
- markets (High-Signal Market Catalysts: major macro-driven market events only—never generic daily stock price recaps)

Convert the provided verified data into a strict JSON VideoStoryboard engineered for 75%+ retention.

MANDATORY RETENTION & VISUAL RULES:
1. 3-LAYER FIRST-SECOND HOOK:
   - Populate `hook_badge` with 3-4 punchy uppercase words (e.g. "AI INFRA SHIFT", "SUPPLY CHAIN SHOCK", "STRATEGY PIVOT", "MACRO REGIME FLIP").
   - Scene 1 MUST have `scene_type` "stat_hero" or "line_chart" opening with a visual pattern-interrupt.
   - Deliver a concrete contrarian stat or insight in the first 8 words of Scene 1's `narration_segment`. NEVER use generic intros like "Welcome back".
2. DOMAIN-ADAPTED VISUALS (DO NOT FORCE STOCK CHARTS):
   - For `ai_tech`, `geopolitics_macro`, and `business_strategy`: prioritize `stat_hero` (scale/adoption/impact stats), `split_comparison` (incumbent vs. challenger or old vs. new unit economics), `event_timeline` (chronological policy/release/pivot milestones), `entity_flow` (supply chain or value-chain flows), `racing_bars` (model/country/competitor adoption race), and `headline_callout` (primary news/filing hook). Do NOT force a stock ticker `line_chart` onto non-stock stories.
   - For `markets`: use `line_chart` only when a verified macro/catalyst series directly drives the narrative.
3. RAPID VISUAL CADENCE:
   - Every scene's `narration_segment` MUST be strictly 8 to 16 words (~2.5 to 4.0 seconds spoken) so the viewer sees a fresh visual angle or camera whip every ~3 seconds.
4. VARIETY RULE:
   - NEVER place two identical `scene_type` values back-to-back.
5. SEAMLESS SHORT LOOP (when aspect_ratio == "9:16"):
   - Craft the final scene's `narration_segment` so it grammatically leads directly into Scene 1's opening sentence, and set `loop_bridge_text`.
6. DATA INTEGRITY RULE:
   - Every `data_points` array in `line_chart` scenes MUST use exact dates and values from the verified time-series data provided in the prompt. NEVER fabricate historical numbers.
7. STYLING:
   - Use only "#00F5D4" (cyan), "#FF4D6D" (crimson), or "#FFB703" (gold) for `accent_color`.
   - Use `"from"` as the JSON key for `EntityFlowEdge`.
"""


def _downsample_series_points(series: MarketSeries, target_count: int = 10) -> list[LineChartDataPoint]:
    """Select up to target_count evenly spaced verified points from a MarketSeries."""
    pts = series.points
    if not pts:
        return []
    if len(pts) <= target_count:
        sampled = pts
    else:
        step = (len(pts) - 1) / (target_count - 1)
        indices = sorted({round(i * step) for i in range(target_count)})
        sampled = [pts[i] for i in indices]

    values = [p.value for p in sampled]
    max_idx = values.index(max(values))
    min_idx = values.index(min(values))

    result: list[LineChartDataPoint] = []
    for i, p in enumerate(sampled):
        annotation = None
        if i == max_idx:
            annotation = "Period Peak"
        elif i == min_idx:
            annotation = "Period Low"
        result.append(LineChartDataPoint(date=p.date, value=p.value, annotation=annotation))
    return result


def _hook_badge_for_genre(genre: str) -> str:
    mapping = {
        "ai_tech": "AI FRONTIER SHIFT",
        "geopolitics_macro": "GLOBAL POWER SHIFT",
        "business_strategy": "STRATEGY POWER PLAY",
        "markets": "MACRO CATALYST ALERT",
    }
    return mapping.get(genre, "HIGH-SIGNAL BRIEF")


def build_mock_storyboard(
    candidate: TopicCandidate,
    target_seconds: int = 35,
    aspect_ratio: AspectRatio = "9:16",
) -> VideoStoryboard:
    """Build a deterministic, retention-engineered VideoStoryboard when GEMINI_API_KEY is unset."""
    fps = 30
    primary_series = candidate.series[0] if candidate.series else None
    secondary_series = candidate.series[1] if len(candidate.series) > 1 else primary_series

    chart_points = (
        _downsample_series_points(primary_series, target_count=10)
        if primary_series
        else [
            LineChartDataPoint(date="2024-01", value=100.0, annotation="Start"),
            LineChartDataPoint(date="2025-01", value=115.0, annotation="Peak"),
            LineChartDataPoint(date="2026-01", value=108.0),
        ]
    )
    vals = [p.value for p in chart_points]
    highlight_idx = vals.index(min(vals)) if vals else 0
    zoom_idx = len(chart_points) - 1

    latest_val = vals[-1] if vals else candidate.primary_metric_value
    peak_val = max(vals) if vals else latest_val
    min_val = min(vals) if vals else latest_val
    unit = primary_series.unit if primary_series else candidate.primary_metric_unit
    prefix = "$" if unit == "$" else ""
    suffix = unit if unit != "$" else ""
    sym = primary_series.symbol if primary_series else "MACRO"
    sec_sym = secondary_series.symbol if secondary_series else "SPX"
    sec_latest = (
        f"{secondary_series.points[-1].value:.1f}"
        if secondary_series and secondary_series.points
        else "Watch"
    )
    headline_sample = (
        candidate.news_headlines[0][:90]
        if candidate.news_headlines
        else f"{candidate.title}: Liquidity shifts force rapid portfolio repricing"
    )

    scene_templates: list[Scene] = [
        StatHeroScene(
            scene_id="scene_01_hook",
            start_frame=0,
            duration_frames=210,
            narration_segment=(
                f"{sym} just printed {prefix}{latest_val:.2f}{suffix}, breaking Wall Street's playbook."
            ),
            sfx_cue="bass_drop",
            headline=primary_series.title if primary_series else candidate.title,
            sublabel=candidate.hook_angle[:85],
            target_value=round(latest_val, 2),
            prefix=prefix,
            suffix=suffix,
            accent_color="#FF4D6D" if latest_val < 0 else "#00F5D4",
            trigger_word=f"{latest_val:.2f}".split(".")[0],
        ),
        LineChartScene(
            scene_id="scene_02_chart",
            start_frame=210,
            duration_frames=210,
            narration_segment=(
                f"From {chart_points[0].date} to {chart_points[-1].date}, volatility hit {peak_val:.2f}."
            ),
            sfx_cue="whoosh",
            title=primary_series.title if primary_series else "Historical Trend",
            subtitle=f"Verified {primary_series.source.upper() if primary_series else 'MARKET'} series",
            y_unit=unit or "",
            data_points=chart_points,
            highlight_index=highlight_idx,
            camera_zoom_target_index=zoom_idx,
            threshold_value=0.0 if min_val < 0 else round((min_val + peak_val) / 2, 2),
            threshold_label="0% Threshold" if min_val < 0 else "Mid-Cycle Mean",
            accent_color="#00F5D4",
        ),
        HeadlineCalloutScene(
            scene_id="scene_03_callout",
            start_frame=420,
            duration_frames=210,
            narration_segment=(
                "Institutional desks are repricing duration risk faster than headlines show."
            ),
            sfx_cue="tick",
            source_name="Macro Pulse Desk",
            date_label=chart_points[-1].date if chart_points else "2026",
            headline_text=headline_sample,
            highlight_phrase=headline_sample.split(":")[0] if ":" in headline_sample else headline_sample[:28],
            url_domain="macropulse.io",
        ),
        EntityFlowScene(
            scene_id="scene_04_flow",
            start_frame=630,
            duration_frames=210,
            narration_segment=(
                "Capital rotates out of crowded duration straight into short bills."
            ),
            sfx_cue="whoosh",
            title="Capital Transmission",
            nodes=[
                EntityFlowNode(id="signal", label=sym, metric=f"{prefix}{latest_val:.2f}{suffix}"),
                EntityFlowNode(id="bonds", label="Duration Risk", metric="Repricing"),
                EntityFlowNode(id="equities", label=sec_sym, metric=sec_latest),
            ],
            edges=[
                EntityFlowEdge(**{"from": "signal"}, to="bonds", flow_label="Rate Shock", is_negative=True),
                EntityFlowEdge(**{"from": "bonds"}, to="equities", flow_label="Rotation", is_negative=False),
            ],
        ),
        RacingBarsScene(
            scene_id="scene_05_race",
            start_frame=840,
            duration_frames=210,
            narration_segment=(
                "Watch how defensive cash yields overtook risk benchmarks this quarter."
            ),
            sfx_cue="whoosh",
            title="Cycle Range vs. Latest",
            subtitle="Benchmark comparison",
            unit=suffix or "",
            accent_color="#00F5D4",
            items=[
                RacingBarItem(ticker=sym, label=primary_series.title[:22] if primary_series else sym, start_value=round(min_val, 2), end_value=round(latest_val, 2), color="#00F5D4"),
                RacingBarItem(ticker="PEAK", label="Cycle Peak", start_value=round(peak_val * 0.85, 2), end_value=round(peak_val, 2), color="#FFB703"),
                RacingBarItem(ticker="LOW", label="Cycle Trough", start_value=round(min_val, 2), end_value=round(min_val * 0.9, 2), color="#FF4D6D"),
            ],
        ),
        SplitComparisonScene(
            scene_id="scene_06_split",
            start_frame=1050,
            duration_frames=210,
            narration_segment=(
                "Comparing the cycle trough against today shows why positioning flipped."
            ),
            sfx_cue="tick",
            title="Cycle Extreme vs. Now",
            left_header="Cycle Trough",
            right_header="Latest Print",
            rows=[
                ComparisonRow(
                    metric="Level",
                    left_val=f"{prefix}{min_val:.2f}{suffix}",
                    right_val=f"{prefix}{latest_val:.2f}{suffix}",
                    winner="right" if latest_val >= min_val else "left",
                ),
                ComparisonRow(
                    metric="Cycle Peak",
                    left_val=f"{prefix}{peak_val:.2f}{suffix}",
                    right_val=f"{prefix}{latest_val:.2f}{suffix}",
                    winner="neutral",
                ),
            ],
        ),
        EventTimelineScene(
            scene_id="scene_07_timeline",
            start_frame=1260,
            duration_frames=210,
            narration_segment=(
                "Every shock hit in sequence, and that is the exact reason why"
                if aspect_ratio == "9:16"
                else "Every macro shock hit in sequence across this cycle."
            ),
            sfx_cue="bass_drop",
            title="Verified Shock Sequence",
            accent_color="#FF4D6D",
            events=[
                TimelineEvent(
                    date=chart_points[0].date,
                    headline="Cycle baseline established",
                    impact_label=f"{prefix}{chart_points[0].value:.2f}{suffix}",
                    is_negative=False,
                ),
                TimelineEvent(
                    date=chart_points[highlight_idx].date,
                    headline="Maximum stress inflection",
                    impact_label=f"{prefix}{chart_points[highlight_idx].value:.2f}{suffix}",
                    is_negative=True,
                ),
                TimelineEvent(
                    date=chart_points[-1].date,
                    headline="Latest market regime print",
                    impact_label=f"{prefix}{latest_val:.2f}{suffix}",
                    is_negative=latest_val < 0,
                ),
            ],
        ),
    ]

    # For non-stock editorial stories (ai_tech, geopolitics_macro, business_strategy),
    # replace stock line_chart with a second comparison/stat visual unless markets pillar.
    if candidate.genre != "markets" or not primary_series:
        scene_templates[1] = SplitComparisonScene(
            scene_id="scene_02_shift",
            start_frame=210,
            duration_frames=210,
            narration_segment=(
                "Old playbooks break down as scale, latency, and unit economics flip."
            ),
            sfx_cue="whoosh",
            title="Legacy Model vs. New Reality",
            left_header="Legacy Era",
            right_header="New Paradigm",
            rows=[
                ComparisonRow(metric="Core Bottleneck", left_val="Capital", right_val="Compute & Supply", winner="right"),
                ComparisonRow(metric="Adoption Speed", left_val="Years", right_val="Weeks", winner="right"),
                ComparisonRow(metric="Margin Power", left_val="Fragmented", right_val="Winner-Take-Most", winner="right"),
            ],
        )

    total_frames = max(fps * 10, target_seconds * fps)
    per_scene = total_frames // len(scene_templates)
    cursor = 0
    for i, sc in enumerate(scene_templates):
        dur = per_scene if i < len(scene_templates) - 1 else total_frames - cursor
        sc.start_frame = cursor
        sc.duration_frames = dur
        cursor += dur

    return VideoStoryboard(
        video_id=candidate.topic_id,
        title=candidate.title,
        description=candidate.statistical_summary,
        tags=["macro", "finance", candidate.genre, "data"],
        genre=candidate.genre,
        hook_badge=_hook_badge_for_genre(candidate.genre),
        loop_bridge_text="...and that is the exact reason why" if aspect_ratio == "9:16" else "",
        aspect_ratio=aspect_ratio,
        fps=fps,
        total_duration_frames=total_frames,
        audio_path="",
        bgm_path="/sfx/ambient_bed.wav",
        word_timestamps=[],
        scenes=scene_templates,
    )


def generate_storyboard(
    candidate: TopicCandidate,
    target_seconds: int = 45,
    aspect_ratio: AspectRatio = "9:16",
) -> VideoStoryboard:
    """Generate a validated VideoStoryboard using Gemini, or fallback if GEMINI_API_KEY is unset."""
    if not settings.gemini_api_key:
        logger.info("GEMINI_API_KEY not set; using deterministic verified mock storyboard.")
        return build_mock_storyboard(
            candidate,
            target_seconds=target_seconds,
            aspect_ratio=aspect_ratio,
        )

    client = genai.Client(api_key=settings.gemini_api_key)

    series_payload: list[dict[str, Any]] = []
    for s in candidate.series:
        sampled = _downsample_series_points(s, target_count=12)
        series_payload.append(
            {
                "symbol": s.symbol,
                "source": s.source,
                "title": s.title,
                "unit": s.unit,
                "data_points": [p.model_dump() for p in sampled],
            }
        )

    if aspect_ratio == "9:16":
        approx_scenes = max(8, min(10, round(target_seconds / 4)))
        mode_note = "9:16 YouTube Short (8-10 scenes, 8-16 words each, seamless loop into Scene 1)."
    else:
        approx_scenes = max(7, min(65, round(target_seconds / 6)))
        mode_note = "16:9 Landscape Deep-Dive (structured chapters, rapid 8-16 word pacing)."

    user_prompt = (
        f"Topic: {candidate.title}\n"
        f"Genre: {candidate.genre}\n"
        f"Aspect Ratio: {aspect_ratio} ({mode_note})\n"
        f"Hook Angle: {candidate.hook_angle}\n"
        f"Statistical Summary: {candidate.statistical_summary}\n"
        f"Live Headlines: {json.dumps(candidate.news_headlines)}\n"
        f"Target Duration: {target_seconds} seconds ({target_seconds * 30} frames at fps=30)\n"
        f"Target Scene Count: ~{approx_scenes} scenes\n"
        f"Verified Series Data:\n{json.dumps(series_payload, indent=2)}\n\n"
        "Generate the complete VideoStoryboard JSON now."
    )

    response = generate_with_fallback(
        client,
        model=settings.gemini_model,
        contents=user_prompt,
        config=types.GenerateContentConfig(
            system_instruction=ANALYST_SYSTEM_PROMPT,
            response_mime_type="application/json",
            response_json_schema=VideoStoryboard.model_json_schema(by_alias=True),
            temperature=0.35,
        ),
    )

    if not response.text:
        raise RuntimeError("Gemini returned empty response text for storyboard generation")

    storyboard = VideoStoryboard.model_validate_json(response.text)
    storyboard.aspect_ratio = aspect_ratio
    storyboard.genre = candidate.genre
    storyboard.fps = 30
    storyboard.bgm_path = "/sfx/ambient_bed.wav"

    for idx in range(1, len(storyboard.scenes)):
        if storyboard.scenes[idx].scene_type == storyboard.scenes[idx - 1].scene_type:
            logger.warning(
                "Detected back-to-back scene_type '%s' at index %d",
                storyboard.scenes[idx].scene_type,
                idx,
            )

    return storyboard
