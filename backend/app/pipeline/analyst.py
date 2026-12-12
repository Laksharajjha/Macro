"""Retention & Hook-Engineered Script Agent with 8-component diversity enforcement."""

from __future__ import annotations

import hashlib
import json
import logging
import re
from typing import Any

from google import genai
from google.genai import types

from app.core.config import settings
from app.pipeline.llm import generate_with_fallback
from app.pipeline.scout import MarketSeries, TopicCandidate
from app.pipeline.scraper import scrape_topic_context
from app.schemas.storyboard import (
    AccentColor,
    AspectRatio,
    BezelHeroScene,
    ComparisonRow,
    CornerFramedBulletRevealScene,
    EditorialStatSlam,
    EntityFlowEdge,
    EntityFlowNode,
    FloatingHeroAnchorScene,
    FullBleedDocumentCut,
    KineticQuoteCardScene,
    KineticStatHeroScene,
    LineChartDataPoint,
    MediaFrameCardScene,
    MedallionVersusScene,
    MultiIconGridPopScene,
    NewspaperHighlightScene,
    NodeFlowDiagramScene,
    Scene,
    ScrubbingTimelineScene,
    ScrubMilestone,
    SequentialFlowBuildScene,
    SplitVersusClashScene,
    TactileExplainerScene,
    TerminalCodeRevealScene,
    TerminalLine,
    TransitionType,
    VideoStoryboard,
    VisualTheme,
    ZoomingScreenPanScene,
)

logger = logging.getLogger(__name__)

GENRE_ACCENT_MAP: dict[str, AccentColor] = {
    "ai_tech": "#2563EB",
    "business_strategy": "#10B981",
    "markets": "#10B981",
    "geopolitics_macro": "#F59E0B",
}

HOOK_ROTATION: tuple[str, ...] = (
    "NewspaperHighlight",
    "KineticStatHero",
    "SplitVersusClash",
    "TerminalCodeReveal",
)

TRANSITION_ROTATION: tuple[TransitionType, ...] = (
    "whip-pan",
    "zoom-in",
    "slide-up",
    "cross-fade",
)

VISUAL_THEMES: tuple[VisualTheme, ...] = (
    "insider_studio",
    "tactile_studio",
    "broadcast_doc",
    "archival_editorial",
    "kinetic_brutalist",
    "terminal_hud",
)

ANALYST_SYSTEM_PROMPT = """You are a Hook & Retention Architect for EPXLAIN, a high-retention explainer channel covering 4 editorial pillars:
- ai_tech (AI & Frontier Tech) -> accent_color: "#2563EB" (electric blue)
- business_strategy / markets (Business & Macro Finance) -> accent_color: "#10B981" (emerald)
- geopolitics_macro (Geopolitics & Global Economy) -> accent_color: "#F59E0B" (amber)

Select ONE `visual_theme` (for 9:16 Shorts, ALWAYS prefer "insider_studio" unless the story specifically demands archival print or terminal HUD):
- "insider_studio" (DEFAULT for 9:16 Shorts): Pure #FFFFFF studio canvas, near-black #111111 kinetic typography, visuals floating with directional drop shadows (zero slide card boxes), 16-24 rapid 1.8-2.8s beats using the insider primitives below.
- "tactile_studio": Soft off-white (#F5F5F7) studio canvas, 3D white-bezeled UI/photo mockups, circular 3D medallions, and large 62px editorial typography.
- "archival_editorial": Warm newsprint (#F4EFE6), deep ink (#141413), crimson/amber highlighter strokes (history, policy, investigations).
- "kinetic_brutalist": Pure pitch black (#000000) + stark white giant full-screen typography with zero rounded card boxes.
- "terminal_hud": Deep obsidian (#090D16) + crisp cyan/emerald technical schematics and telemetry.
- "broadcast_doc": Full-bleed edge-to-edge photo documentary with lower-third chyrons.

Build a strict JSON VideoStoryboard using the modular visual components:
1. "TactileExplainerScene": 3-zone vertical composition (Top 3D white bezel `bezel_title`/`bezel_lines` or `image_query` -> Middle `medallions` (`label`, `monogram`, `bg_color`, `icon_query`) -> Bottom `editorial_text` + `highlight_words`).
2. "BezelHeroScene": Large 3D white-bezeled UI/photo showcase (`bezel_title`, `bezel_lines` or `image_query`, `editorial_text`, `highlight_words`).
3. "MedallionVersusScene": Two glossy 3D circular medallions (`medallions` with 2 items, `badge_label`, `editorial_text`, `highlight_words`).
4. "EditorialStatSlam": Giant studio stat (`eyebrow`, `stat_value`, `prefix`, `suffix`, `editorial_text`, `highlight_words`).
5. "FullBleedDocumentCut": Clean archival/editorial document cut (`source_name`, `date_label`, `headline_text`, `highlight_phrase`, `editorial_note`).
6. "MediaFrameCard": Real editorial photo (`query`: concrete, searchable noun phrase like "ASML EUV lithography machine" or "Nvidia Jensen Huang", NEVER vague abstract phrases; `headline`, `sublabel`, `treatment`: "editorial_duotone" | "full_bleed_ken_burns" | "split_doc_card").
7. "KineticStatHero": Giant animated stat (`headline`, `sublabel`, `target_value`, `prefix`, `suffix`, `delta_badge`, `trigger_word`).
8. "SplitVersusClash": Head-to-head comparison (`title`, `left_header`, `right_header`, `rows`).
9. "NodeFlowDiagram": 3-5 connected supply-chain/money-flow nodes (`title`, `subtitle`, `nodes`, `edges` using `"from"`).
10. "NewspaperHighlight": Document/headline snippet (`source_name`, `date_label`, `headline_text`, `highlight_phrase`, `url_domain`).
11. "ScrubbingTimeline": Milestone rail (`title`, `events`: `date`, `headline`, `description`, `impact_label`, `is_negative`).
12. "TerminalCodeReveal": Console/blueprint step reveal (`title`, `subtitle`, `lines`: `prefix`, `code`, `highlight`).
13. "KineticQuoteCard": Bold editorial statement (`quote_text`, `attribution`, `sublabel`).
14. "FloatingHeroAnchor" (insider_studio): One floating anchor (`image_query` OR `anchor`: {`label`, `monogram`, `bg_color`, `icon_query`}) + `phrases` (1-3 short kinetic phrases).
15. "ZoomingScreenPan" (insider_studio): Screenshot/document (`image_query` OR `screen_title`, `screen_url`, `screen_lines`, `highlight_phrase`) with camera `zoom_from`/`zoom_to` (1.0-1.4) and `pan_from`/`pan_to` (px) + `phrases`. Consecutive beats on the same screen should continue the zoom (next `zoom_from` = previous `zoom_to`).
16. "SequentialFlowBuild" (insider_studio): `left` medallion -> arrow -> `right` medallion -> `result_stat` + `result_label` + optional `phrases`.
17. "CornerFramedBulletReveal" (insider_studio): `title`, 2-4 `bullets` (<=5 words each), `corner_items` (2 medallions peeking from the corners).
18. "MultiIconGridPop" (insider_studio): 2-4 `items` (medallions) popping into a grid + `phrases`.

KINETIC PHRASE MARKUP (insider_studio `phrases`): 3-7 words per phrase, mirroring the narration words in order. Wrap heavy-bold words in **double asterisks**, italic emphasis in _underscores_, and oversized hero numbers in ^carets^ (e.g. "^49x^", "**$20** > **$200**").
CRITICAL VOICEOVER RULE: EVERY single scene MUST include a non-empty plain-text `narration_segment` (4-9 spoken words without **, ^, or _ markup, zero abbreviations that read poorly aloud) matching `phrases`. Never leave `narration_segment` empty!
VISUAL ANCHOR RULE: Whenever referencing known tech/companies (`openai`, `anthropic`, `nvidia`, `asml`, `github`, `linux`, `python`, `rust`, `apple`, `amd`, `intel`, `tsmc`, `meta`, `google`, `microsoft`, `amazon`, `tesla`, `bitcoin`), set `icon_query` to that exact lowercase slug on `anchor` / `items` / `left` / `right` / `corner_items` so crisp vector SVGs resolve automatically, and set concrete `image_query` phrases (e.g. "ASML EUV lithography machine") for real photos.

Each scene can also specify `layout_mode`: "auto" | "full_bleed" | "split_screen" | "word_slam" | "card".

WINNING LOCAL FEW-SHOT EXAMPLE (FOLLOW THIS EXACT BEAT STRUCTURE & PACING FOR 9:16 SHORTS):
```json
{
  "visual_theme": "insider_studio",
  "fps": 30,
  "scenes": [
    {
      "scene_id": "beat_01",
      "duration_frames": 75,
      "narration_segment": "Every AI chip on earth needs one machine.",
      "scene_type": "FloatingHeroAnchor",
      "image_query": "ASML EUV lithography machine",
      "phrases": ["Every **AI chip** on earth", "needs _one_ machine."],
      "sfx_cue": "whoosh"
    },
    {
      "scene_id": "beat_02",
      "duration_frames": 72,
      "narration_segment": "It is built by one Dutch company, ASML.",
      "scene_type": "FloatingHeroAnchor",
      "image_query": "ASML EUV lithography machine",
      "phrases": ["Built by **one** Dutch company", "**ASML.**"],
      "sfx_cue": "none"
    },
    {
      "scene_id": "beat_03",
      "duration_frames": 78,
      "narration_segment": "Nvidia, Apple, AMD, and Intel all depend on it.",
      "scene_type": "MultiIconGridPop",
      "items": [
        {"label": "Nvidia", "monogram": "NV", "bg_color": "#111111", "icon_query": "nvidia"},
        {"label": "Apple", "monogram": "AP", "bg_color": "#1D1D1F", "icon_query": "apple"},
        {"label": "AMD", "monogram": "AMD", "bg_color": "#C2410C", "icon_query": "amd"},
        {"label": "Intel", "monogram": "IN", "bg_color": "#0071E3", "icon_query": "intel"}
      ],
      "phrases": ["**Nvidia, Apple, AMD, Intel**", "all _depend_ on it."],
      "sfx_cue": "tick"
    },
    {
      "scene_id": "beat_04",
      "duration_frames": 72,
      "narration_segment": "Each machine costs about 180 million dollars.",
      "scene_type": "FloatingHeroAnchor",
      "anchor": {"label": "ASML EUV", "monogram": "$", "bg_color": "#111111", "icon_query": "asml"},
      "phrases": ["Each machine costs", "^$180M^"],
      "sfx_cue": "bass_drop"
    },
    {
      "scene_id": "beat_05",
      "duration_frames": 84,
      "narration_segment": "A normal chip tool costs twenty million. EUV costs nine times more.",
      "scene_type": "SequentialFlowBuild",
      "left": {"label": "DUV Tool", "monogram": "DUV", "bg_color": "#6E6E73", "icon_query": ""},
      "right": {"label": "EUV Tool", "monogram": "EUV", "bg_color": "#0071E3", "icon_query": "asml"},
      "result_stat": "9x",
      "result_label": "more expensive",
      "phrases": ["**$20M** > **$180M**"],
      "sfx_cue": "whoosh"
    },
    {
      "scene_id": "beat_06",
      "duration_frames": 75,
      "narration_segment": "Their own annual report shows a total monopoly.",
      "scene_type": "ZoomingScreenPan",
      "screen_title": "ASML Annual Report 2025",
      "screen_url": "asml.com/investors",
      "screen_lines": ["ASML is the sole supplier of EUV lithography systems.", "100% of extreme ultraviolet systems shipped in 2025."],
      "highlight_phrase": "sole supplier",
      "zoom_from": 1.0,
      "zoom_to": 1.16,
      "pan_from": 0,
      "pan_to": 90,
      "phrases": ["Their own filings show", "a **total** monopoly."],
      "sfx_cue": "whoosh"
    },
    {
      "scene_id": "beat_07",
      "duration_frames": 72,
      "narration_segment": "One hundred percent of extreme UV systems shipped.",
      "scene_type": "ZoomingScreenPan",
      "screen_title": "ASML Annual Report 2025",
      "screen_url": "asml.com/investors",
      "screen_lines": ["ASML is the sole supplier of EUV lithography systems.", "100% of extreme ultraviolet systems shipped in 2025."],
      "highlight_phrase": "100% of extreme",
      "zoom_from": 1.16,
      "zoom_to": 1.36,
      "pan_from": 90,
      "pan_to": 210,
      "phrases": ["^100%^", "of _extreme UV_ systems"],
      "sfx_cue": "none"
    }
  ]
}
```

MANDATORY DIVERSITY & PACING RULES:
1. SCENE 1 HOOK (0-3s): Open immediately with a pattern-interrupt stat or concrete claim in the first 6-8 words. Never write slow intros.
2. HIGH-PACING 16-24 BEATS: Break a 45-60s Short into 16-24 fast beats (1.8s-2.8s = 54-84 frames each at fps=30, 4-9 words per beat). Never exceed 3.0s or 10 words on any single beat in 9:16 Shorts! Consecutive beats MAY reuse the same image/icon anchor or screen while camera zoom/pan and kinetic phrases change.
3. VARIETY ACROSS PRIMITIVES: Cycle dynamically across `FloatingHeroAnchor`, `ZoomingScreenPan`, `SequentialFlowBuild`, `CornerFramedBulletReveal`, and `MultiIconGridPop` (>=4 distinct types per Short). Do NOT produce slow slide decks.
4. SEAMLESS SHORT LOOP (9:16): Final beat's `narration_segment` grammatically leads into Beat 1's opening sentence.
"""


def accent_for_genre(genre: str) -> AccentColor:
    return GENRE_ACCENT_MAP.get(genre, "#2563EB")


INSIDER_SCENE_TYPES: frozenset[str] = frozenset(
    {
        "FloatingHeroAnchor",
        "ZoomingScreenPan",
        "SequentialFlowBuild",
        "CornerFramedBulletReveal",
        "MultiIconGridPop",
    }
)


def target_beat_count(target_seconds: int, aspect_ratio: AspectRatio = "9:16") -> int:
    """Fast-paced beat density: 16-24 beats (~1.8-3.0s each) for Shorts, chapters for 16:9."""
    if aspect_ratio == "9:16":
        return max(16, min(24, round(target_seconds / 2.4)))
    return max(7, min(65, round(target_seconds / 6)))


def theme_for_candidate(candidate: TopicCandidate) -> VisualTheme:
    """Deterministically select a varied visual_theme from topic_id + genre."""
    idx = int(hashlib.sha1(f"{candidate.genre}:{candidate.topic_id}".encode("utf-8")).hexdigest(), 16)
    return VISUAL_THEMES[idx % len(VISUAL_THEMES)]


def _downsample_series_points(series: MarketSeries, target_count: int = 10) -> list[LineChartDataPoint]:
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
    return [
        LineChartDataPoint(
            date=p.date,
            value=p.value,
            annotation="Period Peak" if i == max_idx else ("Period Low" if i == min_idx else None),
        )
        for i, p in enumerate(sampled)
    ]


def _hook_badge_for_genre(genre: str) -> str:
    return {
        "ai_tech": "AI FRONTIER SHIFT",
        "geopolitics_macro": "GLOBAL POWER SHIFT",
        "business_strategy": "STRATEGY POWER PLAY",
        "markets": "MACRO CATALYST ALERT",
    }.get(genre, "HIGH-SIGNAL BRIEF")


def validate_and_repair_beat_diversity(storyboard: VideoStoryboard) -> VideoStoryboard:
    """Enforce no consecutive duplicate scene_types, non-adjacent MediaFrameCard, and >=4 distinct types."""
    scenes = list(storyboard.scenes)
    if len(scenes) < 2:
        return storyboard

    accent = storyboard.accent_color

    def _make_quote_replacement(sc: Scene, idx: int) -> KineticQuoteCardScene:
        return KineticQuoteCardScene(
            scene_id=sc.scene_id,
            start_frame=sc.start_frame,
            duration_frames=sc.duration_frames,
            narration_segment=sc.narration_segment,
            sfx_cue=sc.sfx_cue,
            transition_type=TRANSITION_ROTATION[idx % len(TRANSITION_ROTATION)],
            quote_text=sc.narration_segment,
            attribution=storyboard.hook_badge or "EPXLAIN BRIEF",
            sublabel=storyboard.title,
            accent_color=accent,
        )

    def _make_stat_replacement(sc: Scene, idx: int) -> KineticStatHeroScene:
        words = sc.narration_segment.split()
        trigger = words[0] if words else "100"
        return KineticStatHeroScene(
            scene_id=sc.scene_id,
            start_frame=sc.start_frame,
            duration_frames=sc.duration_frames,
            narration_segment=sc.narration_segment,
            sfx_cue="bass_drop",
            transition_type=TRANSITION_ROTATION[idx % len(TRANSITION_ROTATION)],
            headline=storyboard.title[:56],
            sublabel=sc.narration_segment,
            target_value=100.0,
            prefix="",
            suffix="%",
            delta_badge="KEY SHIFT",
            trigger_word=trigger,
            accent_color=accent,
        )

    # 1. Fix any consecutive duplicate scene_type (including adjacent MediaFrameCard)
    for i in range(1, len(scenes)):
        if (
            scenes[i].scene_type == scenes[i - 1].scene_type
            and scenes[i].scene_type not in INSIDER_SCENE_TYPES
        ):
            next_type = scenes[i + 1].scene_type if i + 1 < len(scenes) else None
            cand = _make_quote_replacement(scenes[i], i)
            if cand.scene_type == scenes[i - 1].scene_type or cand.scene_type == next_type:
                cand = _make_stat_replacement(scenes[i], i)
            scenes[i] = cand

    # 2. Ensure >= 4 distinct scene_types when storyboard has >= 4 scenes
    distinct = {s.scene_type for s in scenes}
    if len(scenes) >= 4 and len(distinct) < 4:
        for i in range(1, len(scenes)):
            if len({s.scene_type for s in scenes}) >= 4:
                break
            prev_t = scenes[i - 1].scene_type
            next_t = scenes[i + 1].scene_type if i + 1 < len(scenes) else None
            for factory in (_make_quote_replacement, _make_stat_replacement):
                alt = factory(scenes[i], i)
                if alt.scene_type not in {s.scene_type for s in scenes} and alt.scene_type not in (prev_t, next_t):
                    scenes[i] = alt
                    break

    # 3. Guarantee >= 3 full_bleed / word_slam beats so Shorts never look like uniform card boxes
    full_bleed_count = sum(
        1 for s in scenes if getattr(s, "layout_mode", "auto") in ("full_bleed", "word_slam")
    )
    if full_bleed_count < 3:
        for sc in scenes:
            if full_bleed_count >= 3:
                break
            if getattr(sc, "layout_mode", "auto") in ("full_bleed", "word_slam"):
                continue
            if sc.scene_type == "MediaFrameCard":
                sc.layout_mode = "full_bleed"
                full_bleed_count += 1
            elif sc.scene_type in ("KineticQuoteCard", "KineticStatHero"):
                sc.layout_mode = "word_slam"
                full_bleed_count += 1

    # 4. Enforce >= 1.5s per scene and strictly cumulative start_frame so scenes never stack at frame 0
    min_frames = max(45, int(round(1.5 * max(1, storyboard.fps))))
    cursor = 0
    for sc in scenes:
        sc.duration_frames = max(min_frames, int(sc.duration_frames or min_frames))
        sc.start_frame = cursor
        cursor += sc.duration_frames

    storyboard.scenes = scenes
    storyboard.total_duration_frames = max(1, cursor)
    return storyboard


def _strip_phrase_markup(text: str) -> str:
    return re.sub(r"(\*\*|\^|_)", "", text).strip()


def sanitize_scene_props(scene: Scene, fallback_title: str = "KEY SIGNAL") -> Scene:
    """Ensure every modular scene has non-empty narration_segment and required props."""
    raw_narration = (scene.narration_segment or "").strip()
    if not raw_narration:
        recovered = ""
        phrases = getattr(scene, "phrases", None)
        if isinstance(phrases, list) and phrases:
            recovered = " ".join(str(p).strip() for p in phrases if str(p).strip())
        elif getattr(scene, "editorial_text", ""):
            recovered = str(getattr(scene, "editorial_text"))
        elif getattr(scene, "bullets", None):
            recovered = " ".join(str(b).strip() for b in getattr(scene, "bullets") if str(b).strip())
        elif getattr(scene, "quote_text", ""):
            recovered = str(getattr(scene, "quote_text"))
        elif getattr(scene, "headline_text", ""):
            recovered = str(getattr(scene, "headline_text"))
        elif getattr(scene, "result_label", ""):
            stat = str(getattr(scene, "result_stat", "")).strip()
            recovered = f"{stat} {getattr(scene, 'result_label')}".strip()
        elif getattr(scene, "headline", ""):
            recovered = str(getattr(scene, "headline"))
        elif getattr(scene, "title", ""):
            recovered = str(getattr(scene, "title"))
        raw_narration = recovered

    narration = _strip_phrase_markup(raw_narration) or fallback_title
    scene.narration_segment = narration
    accent = getattr(scene, "accent_color", "#2563EB")

    def _downgrade_to_quote(reason: str) -> KineticQuoteCardScene:
        logger.warning("Downgrading %s (%s) to KineticQuoteCard: %s", scene.scene_id, scene.scene_type, reason)
        return KineticQuoteCardScene(
            scene_id=scene.scene_id,
            start_frame=scene.start_frame,
            duration_frames=scene.duration_frames,
            narration_segment=narration or fallback_title,
            sfx_cue=scene.sfx_cue,
            transition_type=scene.transition_type,
            quote_text=narration or fallback_title,
            attribution="EPXLAIN",
            sublabel="",
            accent_color=accent,
        )

    if isinstance(scene, TerminalCodeRevealScene):
        if not scene.lines:
            snippet = narration or scene.title or fallback_title
            words = snippet.split()
            mid = max(1, len(words) // 2)
            line1 = " ".join(words[:mid])[:64]
            line2 = " ".join(words[mid:])[:64] or "SIGNAL CONFIRMED"
            scene.lines = [
                TerminalLine(prefix="$", code=line1, highlight=True),
                TerminalLine(prefix=">", code=line2, highlight=False),
            ]
        if not scene.title.strip():
            scene.title = fallback_title[:48]
    elif isinstance(scene, ScrubbingTimelineScene):
        if len(scene.events) < 2:
            if not narration:
                return _downgrade_to_quote("missing events")
            scene.events = [
                ScrubMilestone(
                    date="PHASE 01",
                    headline=(scene.title or fallback_title)[:48],
                    description=narration[:110],
                    impact_label="SIGNAL",
                ),
                ScrubMilestone(
                    date="NOW",
                    headline="Regime Shift Active",
                    description="Key catalysts locked in the current trajectory.",
                    impact_label="IMPACT",
                ),
            ]
        if not scene.title.strip():
            scene.title = fallback_title[:48]
    elif isinstance(scene, NodeFlowDiagramScene):
        if len(scene.nodes) < 2:
            return _downgrade_to_quote("fewer than 2 nodes")
        if not scene.title.strip():
            scene.title = fallback_title[:48]
    elif isinstance(scene, SplitVersusClashScene):
        if not scene.rows:
            return _downgrade_to_quote("missing comparison rows")
        if not scene.title.strip():
            scene.title = fallback_title[:48]
    elif isinstance(scene, MediaFrameCardScene):
        if not scene.query.strip():
            if scene.headline.strip():
                scene.query = scene.headline.strip()[:60]
            elif narration:
                scene.query = " ".join(narration.split()[:6])
            else:
                return _downgrade_to_quote("missing media query")
        if not scene.headline.strip():
            scene.headline = fallback_title[:56]
    elif isinstance(scene, KineticStatHeroScene):
        if not scene.headline.strip():
            scene.headline = fallback_title[:56]
        if not scene.trigger_word.strip():
            tokens = [t.strip(".,!?;:\"'") for t in narration.split() if len(t.strip(".,!?;:\"'")) >= 2]
            scene.trigger_word = tokens[0] if tokens else "signal"
    elif isinstance(scene, NewspaperHighlightScene):
        if not scene.headline_text.strip():
            scene.headline_text = narration[:90] or fallback_title
    elif isinstance(scene, KineticQuoteCardScene):
        if not scene.quote_text.strip():
            scene.quote_text = narration or fallback_title
    elif isinstance(scene, (TactileExplainerScene, BezelHeroScene, MedallionVersusScene, EditorialStatSlam)):
        if not scene.editorial_text.strip():
            scene.editorial_text = narration or fallback_title
    elif isinstance(scene, FullBleedDocumentCut):
        if not scene.headline_text.strip():
            scene.headline_text = narration[:90] or fallback_title
    elif isinstance(scene, (FloatingHeroAnchorScene, ZoomingScreenPanScene, MultiIconGridPopScene)):
        if not scene.phrases:
            scene.phrases = [narration[:60]]
        if isinstance(scene, MultiIconGridPopScene) and not scene.headline.strip():
            scene.headline = narration[:48]
    elif isinstance(scene, SequentialFlowBuildScene):
        if not scene.phrases and narration:
            scene.phrases = [narration[:60]]
    elif isinstance(scene, CornerFramedBulletRevealScene):
        if not scene.title.strip():
            scene.title = fallback_title[:48]
        if not scene.bullets and narration:
            scene.bullets = [narration[:56]]

    return scene


def build_mock_storyboard(
    candidate: TopicCandidate,
    target_seconds: int = 35,
    aspect_ratio: AspectRatio = "9:16",
) -> VideoStoryboard:
    """Build a diverse 8-component VideoStoryboard when GEMINI_API_KEY is unset."""
    fps = 30
    accent = accent_for_genre(candidate.genre)
    primary_series = candidate.series[0] if candidate.series else None
    latest_val = (
        primary_series.points[-1].value
        if primary_series and primary_series.points
        else candidate.primary_metric_value
    )
    unit = primary_series.unit if primary_series else candidate.primary_metric_unit
    prefix = "$" if unit == "$" else ""
    suffix = unit if unit != "$" else ""
    sym = primary_series.symbol if primary_series else candidate.genre.upper()
    headline_sample = (
        candidate.news_headlines[0][:90]
        if candidate.news_headlines
        else f"{candidate.title}: Structural shift forces rapid industry repricing"
    )

    # Concrete Wikimedia/Openverse search queries per genre
    media_queries = {
        "ai_tech": ("ASML EUV lithography machine", "Nvidia Jensen Huang data center"),
        "geopolitics_macro": ("Container ship Suez Canal trade", "Federal Reserve Eccles Building Washington"),
        "business_strategy": ("Silicon Valley tech headquarters campus", "Server rack cloud data center"),
        "markets": ("New York Stock Exchange trading floor", "Federal Reserve Eccles Building Washington"),
    }.get(candidate.genre, ("New York Stock Exchange trading floor", "Server rack cloud data center"))

    # Rotate Scene 1 hook deterministically from topic_id
    hook_idx = int(hashlib.sha1(candidate.topic_id.encode("utf-8")).hexdigest(), 16) % len(HOOK_ROTATION)
    hook_type = HOOK_ROTATION[hook_idx]

    hook_stat = KineticStatHeroScene(
        scene_id="scene_01_hook",
        start_frame=0,
        duration_frames=120,
        narration_segment=f"{sym} just hit {prefix}{latest_val:.2f}{suffix}, breaking the old playbook.",
        sfx_cue="bass_drop",
        transition_type="zoom-in",
        headline=candidate.title[:54],
        sublabel=candidate.hook_angle[:110],
        target_value=round(latest_val, 2),
        prefix=prefix,
        suffix=suffix,
        delta_badge="LIVE SIGNAL",
        trigger_word=f"{latest_val:.2f}".split(".")[0],
        accent_color=accent,
    )
    hook_news = NewspaperHighlightScene(
        scene_id="scene_01_hook",
        start_frame=0,
        duration_frames=120,
        narration_segment=f"{sym} triggered a major structural shift across global desks today.",
        sfx_cue="tick",
        transition_type="whip-pan",
        source_name="EPXLAIN Intelligence",
        date_label="BREAKING BRIEF",
        headline_text=headline_sample,
        highlight_phrase=headline_sample[:34],
        url_domain="epxlain.io",
        accent_color=accent,
    )
    hook_clash = SplitVersusClashScene(
        scene_id="scene_01_hook",
        start_frame=0,
        duration_frames=120,
        narration_segment="Old assumptions just collided with a brand new economic reality.",
        sfx_cue="bass_drop",
        transition_type="slide-up",
        title="Old Playbook vs. New Reality",
        left_header="2021 Consensus",
        right_header="2026 Shift",
        rows=[
            ComparisonRow(metric="Bottleneck", left_val="Capital", right_val="Compute & Supply", winner="right"),
            ComparisonRow(metric="Velocity", left_val="Quarters", right_val="Days", winner="right"),
        ],
        accent_color=accent,
    )
    hook_term = TerminalCodeRevealScene(
        scene_id="scene_01_hook",
        start_frame=0,
        duration_frames=120,
        narration_segment="Three structural signals just flipped simultaneously in our live pipeline.",
        sfx_cue="tick",
        transition_type="zoom-in",
        title="SYSTEM SIGNAL DETECTED",
        subtitle=candidate.title[:60],
        lines=[
            TerminalLine(prefix=">", code=f"PILLAR: {candidate.genre.upper()}", highlight=True),
            TerminalLine(prefix="$", code=f"METRIC: {prefix}{latest_val:.2f}{suffix}", highlight=False),
            TerminalLine(prefix="!", code="STATUS: REGIME SHIFT CONFIRMED", highlight=True),
        ],
        accent_color=accent,
    )

    scene_1: Scene = {
        "KineticStatHero": hook_stat,
        "NewspaperHighlight": hook_news,
        "SplitVersusClash": hook_clash,
        "TerminalCodeReveal": hook_term,
    }[hook_type]

    beats: list[Scene] = [
        scene_1,
        MediaFrameCardScene(
            scene_id="scene_02_media_1",
            start_frame=120,
            duration_frames=120,
            narration_segment="Behind the headlines, physical infrastructure bottlenecks decide who captures the margin.",
            sfx_cue="whoosh",
            transition_type="cross-fade",
            query=media_queries[0],
            headline="The Physical Chokepoint",
            sublabel="Real-world hardware and supply constraints drive pricing power.",
            treatment="full_bleed_ken_burns",
            accent_color=accent,
        ),
        NodeFlowDiagramScene(
            scene_id="scene_03_flow",
            start_frame=240,
            duration_frames=120,
            narration_segment="Capital and demand now flow through three tightly coupled bottlenecks.",
            sfx_cue="whoosh",
            transition_type="whip-pan",
            title="Value-Chain Transmission",
            subtitle="How the shock propagates end-to-end",
            nodes=[
                EntityFlowNode(id="src", label=sym, metric=f"{prefix}{latest_val:.2f}{suffix}"),
                EntityFlowNode(id="mid", label="Core Chokepoint", metric="Capacity Tight"),
                EntityFlowNode(id="dst", label="End Market", metric="Margin Repricing"),
            ],
            edges=[
                EntityFlowEdge(**{"from": "src"}, to="mid", flow_label="Supply Pressure", is_negative=True),
                EntityFlowEdge(**{"from": "mid"}, to="dst", flow_label="Pricing Power", is_negative=False),
            ],
            accent_color=accent,
        ),
        MediaFrameCardScene(
            scene_id="scene_04_media_2",
            start_frame=360,
            duration_frames=120,
            narration_segment="Legacy incumbents are forced to rebuild their entire stack overnight.",
            sfx_cue="tick",
            transition_type="zoom-in",
            query=media_queries[1],
            headline="Incumbents Under Pressure",
            sublabel="Execution speed separates compounding winners from laggards.",
            treatment="editorial_duotone",
            accent_color=accent,
        ),
        ScrubbingTimelineScene(
            scene_id="scene_05_timeline",
            start_frame=480,
            duration_frames=120,
            narration_segment="Watch how three consecutive catalysts locked in this new regime.",
            sfx_cue="whoosh",
            transition_type="slide-up",
            title="Catalyst Sequence",
            accent_color=accent,
            events=[
                ScrubMilestone(
                    date="PHASE 01",
                    headline="Early structural divergence",
                    description="Leading indicators quietly broke away from consensus forecasts.",
                    impact_label="Signal",
                    is_negative=False,
                ),
                ScrubMilestone(
                    date="PHASE 02",
                    headline="Bottleneck compression hits",
                    description="Supply and liquidity constraints forced immediate repricing.",
                    impact_label="Inflection",
                    is_negative=True,
                ),
                ScrubMilestone(
                    date="NOW",
                    headline="New equilibrium takes hold",
                    description="Winners consolidate share while legacy models lose margin.",
                    impact_label=f"{prefix}{latest_val:.2f}{suffix}",
                    is_negative=False,
                ),
            ],
        ),
        KineticStatHeroScene(
            scene_id="scene_06_stat_slam",
            start_frame=480,
            duration_frames=90,
            narration_segment="Pricing power is shifting faster than Wall Street models can update.",
            sfx_cue="bass_drop",
            transition_type="zoom-in",
            layout_mode="word_slam",
            headline="MARGIN EXPANSION",
            sublabel="Top-decile infra providers capture the majority of new value.",
            target_value=round(abs(latest_val), 2) if latest_val else 42.0,
            prefix=prefix,
            suffix=suffix,
            delta_badge="INFLECTION",
            trigger_word="Pricing",
            accent_color=accent,
        ),
        SplitVersusClashScene(
            scene_id="scene_07_clash",
            start_frame=570,
            duration_frames=90,
            narration_segment="Agile builders compound margin while slow incumbents absorb rising capex.",
            sfx_cue="tick",
            transition_type="whip-pan",
            layout_mode="split_screen",
            title="Winners vs. Legacy",
            left_header="Agile Stack",
            right_header="Legacy Model",
            rows=[
                ComparisonRow(metric="Unit Cost", left_val="-40%", right_val="+18%", winner="left"),
                ComparisonRow(metric="Ship Speed", left_val="Weekly", right_val="Quarterly", winner="left"),
            ],
            accent_color=accent,
        ),
        KineticQuoteCardScene(
            scene_id="scene_08_quote",
            start_frame=660,
            duration_frames=90,
            narration_segment="And that is the exact reason why this shift matters right now.",
            sfx_cue="bass_drop",
            transition_type="cross-fade",
            layout_mode="word_slam",
            quote_text="Follow the physical bottleneck, not the daily noise.",
            attribution="EPXLAIN",
            sublabel="...and that is the exact reason why" if aspect_ratio == "9:16" else "",
            accent_color=accent,
        ),
    ]

    total_frames = max(fps * 10, target_seconds * fps)
    per_scene = total_frames // len(beats)
    cursor = 0
    for i, sc in enumerate(beats):
        dur = per_scene if i < len(beats) - 1 else total_frames - cursor
        sc.start_frame = cursor
        sc.duration_frames = dur
        cursor += dur

    sb = VideoStoryboard(
        video_id=candidate.topic_id,
        title=candidate.title,
        description=candidate.statistical_summary,
        tags=["epxlain", candidate.genre, "analysis"],
        genre=candidate.genre,
        hook_badge=_hook_badge_for_genre(candidate.genre),
        loop_bridge_text="...and that is the exact reason why" if aspect_ratio == "9:16" else "",
        visual_theme=theme_for_candidate(candidate),
        accent_color=accent,
        aspect_ratio=aspect_ratio,
        fps=fps,
        total_duration_frames=total_frames,
        audio_path="",
        bgm_path="/sfx/ambient_bed.wav",
        word_timestamps=[],
        scenes=beats,
    )
    return validate_and_repair_beat_diversity(sb)


def _split_narration_in_half(text: str) -> tuple[str, str]:
    """Split a narration sentence into two balanced spoken halves."""
    words = text.split()
    if len(words) < 4:
        return text, text
    mid = len(words) // 2
    # Prefer a punctuation break near the middle
    best = mid
    for offset in range(0, max(1, mid // 2) + 1):
        for candidate_idx in (mid - offset, mid + offset):
            if 1 <= candidate_idx < len(words) and words[candidate_idx - 1].endswith((",", ".", ";", ":")):
                best = candidate_idx
                break
        else:
            continue
        break
    part1 = " ".join(words[:best]).strip()
    part2 = " ".join(words[best:]).strip()
    return (part1 or text, part2 or text)


def _split_phrases_for_two_beats(phrases: list[str], left_text: str, right_text: str) -> tuple[list[str], list[str]]:
    clean = [p for p in phrases if p and p.strip()]
    if len(clean) >= 2:
        half = len(clean) // 2
        return clean[:half], clean[half:]
    return [left_text], [right_text]


def enforce_editorial_pacing(
    storyboard: VideoStoryboard,
    max_beat_seconds: float = 3.2,
    max_beat_words: int = 10,
) -> VideoStoryboard:
    """Split any 9:16 beat exceeding 3.2s or 10 words into two rapid sub-beats preserving visual anchors."""
    if storyboard.aspect_ratio != "9:16" or not storyboard.scenes:
        return storyboard

    fps = max(1, int(storyboard.fps or 30))
    max_frames = int(round(max_beat_seconds * fps))
    min_frames = max(45, int(round(1.5 * fps)))
    paced: list[Scene] = []

    for sc in storyboard.scenes:
        words = (sc.narration_segment or "").split()
        needs_split = sc.duration_frames > max_frames or len(words) > max_beat_words
        if not needs_split or len(words) < 4:
            paced.append(sc)
            continue

        part1_text, part2_text = _split_narration_in_half(sc.narration_segment)
        w1 = max(1, len(part1_text.split()))
        w2 = max(1, len(part2_text.split()))
        target_total = max(min_frames * 2, int(sc.duration_frames))
        dur1 = max(min_frames, min(target_total - min_frames, round(target_total * (w1 / (w1 + w2)))))
        dur2 = max(min_frames, target_total - dur1)

        if isinstance(sc, ZoomingScreenPanScene):
            p1, p2 = _split_phrases_for_two_beats(sc.phrases, part1_text, part2_text)
            mid_zoom = round((sc.zoom_from + sc.zoom_to) / 2.0, 3)
            mid_pan = round((sc.pan_from + sc.pan_to) / 2.0, 1)
            beat_a = sc.model_copy(
                update={
                    "scene_id": f"{sc.scene_id}_a",
                    "duration_frames": dur1,
                    "narration_segment": part1_text,
                    "zoom_to": mid_zoom,
                    "pan_to": mid_pan,
                    "phrases": p1,
                }
            )
            beat_b = sc.model_copy(
                update={
                    "scene_id": f"{sc.scene_id}_b",
                    "duration_frames": dur2,
                    "narration_segment": part2_text,
                    "zoom_from": mid_zoom,
                    "pan_from": mid_pan,
                    "phrases": p2,
                    "sfx_cue": "none",
                }
            )
            paced.extend([beat_a, beat_b])
        elif isinstance(sc, FloatingHeroAnchorScene):
            p1, p2 = _split_phrases_for_two_beats(sc.phrases, part1_text, part2_text)
            beat_a = sc.model_copy(
                update={
                    "scene_id": f"{sc.scene_id}_a",
                    "duration_frames": dur1,
                    "narration_segment": part1_text,
                    "phrases": p1,
                }
            )
            beat_b = sc.model_copy(
                update={
                    "scene_id": f"{sc.scene_id}_b",
                    "duration_frames": dur2,
                    "narration_segment": part2_text,
                    "phrases": p2,
                    "sfx_cue": "none",
                }
            )
            paced.extend([beat_a, beat_b])
        else:
            existing_phrases = list(getattr(sc, "phrases", []) or [])
            p1, p2 = _split_phrases_for_two_beats(existing_phrases, part1_text, part2_text)
            update_a: dict[str, Any] = {
                "scene_id": f"{sc.scene_id}_a",
                "duration_frames": dur1,
                "narration_segment": part1_text,
            }
            if hasattr(sc, "phrases"):
                update_a["phrases"] = p1
            beat_a = sc.model_copy(update=update_a)

            # Follow cleanly with a continuous FloatingHeroAnchor holding any image/badge anchor
            anchor_img = getattr(sc, "image_query", "") or getattr(sc, "query", "")
            anchor_local = getattr(sc, "local_path", "")
            med = None
            if isinstance(sc, MultiIconGridPopScene) and sc.items:
                med = sc.items[0]
            elif isinstance(sc, SequentialFlowBuildScene):
                med = sc.right
            elif isinstance(sc, CornerFramedBulletRevealScene) and sc.corner_items:
                med = sc.corner_items[0]
            beat_b = FloatingHeroAnchorScene(
                scene_id=f"{sc.scene_id}_b",
                start_frame=0,
                duration_frames=dur2,
                narration_segment=part2_text,
                sfx_cue="none",
                transition_type=sc.transition_type,
                accent_color=getattr(sc, "accent_color", storyboard.accent_color),
                image_query=anchor_img,
                local_path=anchor_local,
                phrases=p2,
                **({"anchor": med} if med is not None else {}),
            )
            paced.extend([beat_a, beat_b])

    cursor = 0
    for sc in paced:
        sc.start_frame = cursor
        cursor += sc.duration_frames

    storyboard.scenes = paced
    storyboard.total_duration_frames = max(1, cursor)
    return storyboard


def generate_storyboard(
    candidate: TopicCandidate,
    target_seconds: int = 45,
    aspect_ratio: AspectRatio = "9:16",
    source_urls: list[str] | None = None,
    search_query: str = "",
    scraped_context: str = "",
) -> VideoStoryboard:
    """Generate a validated, diversity-enforced VideoStoryboard using Gemini + scraped article context."""
    context_text = scraped_context.strip()
    if not context_text and (source_urls or search_query.strip()):
        try:
            context_text = scrape_topic_context(
                candidate.title,
                source_urls or [],
                search_query=search_query,
            )
        except Exception as exc:
            logger.warning("On-demand article scraping failed for '%s': %s", candidate.title, exc)
            context_text = ""

    if not settings.gemini_api_key:
        logger.info("GEMINI_API_KEY not set; using deterministic verified mock storyboard.")
        return build_mock_storyboard(
            candidate,
            target_seconds=target_seconds,
            aspect_ratio=aspect_ratio,
        )

    client = genai.Client(api_key=settings.gemini_api_key)
    accent = accent_for_genre(candidate.genre)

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
        approx_scenes = target_beat_count(target_seconds, aspect_ratio)
        mode_note = (
            f"9:16 YouTube Short (~{approx_scenes} fast beats of 1.8-3.0s, 4-9 words each, "
            "seamless loop into Scene 1)."
        )
    else:
        approx_scenes = max(7, min(65, round(target_seconds / 6)))
        mode_note = "16:9 Landscape Deep-Dive (structured chapters, rapid 8-16 word pacing)."

    scraped_block = (
        f"\nScraped Verified Article Context (USE THESE EXACT FACTS, DATES, AND NUMBERS):\n{context_text}\n"
        if context_text
        else ""
    )
    query_line = f"Search Query Focus: {search_query}\n" if search_query.strip() else ""

    user_prompt = (
        f"Topic: {candidate.title}\n"
        f"{query_line}"
        f"Genre: {candidate.genre}\n"
        f"Assigned Accent Color: {accent}\n"
        f"Aspect Ratio: {aspect_ratio} ({mode_note})\n"
        f"Hook Angle: {candidate.hook_angle}\n"
        f"Statistical Summary: {candidate.statistical_summary}\n"
        f"Live Headlines: {json.dumps(candidate.news_headlines)}\n"
        f"Target Duration: {target_seconds} seconds ({target_seconds * 30} frames at fps=30)\n"
        f"Target Beat Count: ~{approx_scenes} beats\n"
        f"{scraped_block}"
        f"Verified Data:\n{json.dumps(series_payload, indent=2)}\n\n"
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
    storyboard.scenes = [
        sanitize_scene_props(sc, fallback_title=candidate.title)
        for sc in storyboard.scenes
    ]
    storyboard.aspect_ratio = aspect_ratio
    storyboard.genre = candidate.genre
    storyboard.accent_color = accent
    storyboard.fps = 30
    storyboard.bgm_path = "/sfx/ambient_bed.wav"

    repaired = validate_and_repair_beat_diversity(storyboard)
    return enforce_editorial_pacing(repaired)
