"""Pydantic v2 storyboard validation models matching /shared/schema_spec.md."""

from __future__ import annotations

import re
from typing import Annotated, Literal, Union

from pydantic import BaseModel, ConfigDict, Field, model_validator

AccentColor = Literal[
    "#00F5D4",
    "#FF4D6D",
    "#FFB703",
    "#2563EB",
    "#10B981",
    "#F59E0B",
]
SfxCue = Literal["whoosh", "tick", "bass_drop", "none"]
ComparisonWinner = Literal["left", "right", "neutral"]
AspectRatio = Literal["16:9", "9:16"]
TransitionType = Literal["zoom-in", "slide-up", "whip-pan", "cross-fade"]
MediaTreatment = Literal["editorial_duotone", "full_bleed_ken_burns", "split_doc_card"]
VisualTheme = Literal[
    "insider_studio",
    "tactile_studio",
    "archival_editorial",
    "kinetic_brutalist",
    "terminal_hud",
    "broadcast_doc",
]
LayoutMode = Literal["auto", "full_bleed", "split_screen", "word_slam", "card"]


class WordTimestamp(BaseModel):
    """Word-level audio alignment timestamp in milliseconds."""

    word: str = Field(..., min_length=1)
    start_ms: int = Field(..., ge=0)
    end_ms: int = Field(..., ge=0)

    @model_validator(mode="after")
    def validate_time_range(self) -> WordTimestamp:
        if self.end_ms < self.start_ms:
            raise ValueError(f"end_ms ({self.end_ms}) must be >= start_ms ({self.start_ms})")
        return self


class BaseScene(BaseModel):
    """Common fields required on every scene in the storyboard."""

    scene_id: str = Field(..., min_length=1)
    start_frame: int = Field(default=0, ge=0)
    duration_frames: int = Field(default=90, ge=1)
    narration_segment: str = ""
    sfx_cue: SfxCue = "whoosh"
    transition_type: TransitionType = "whip-pan"
    layout_mode: LayoutMode = "auto"

    @model_validator(mode="before")
    @classmethod
    def normalize_gemini_aliases(cls, data: object) -> object:
        """Normalize common Gemini Structured Output field aliases before validation."""
        if not isinstance(data, dict):
            return data
        out = dict(data)
        if "scene_type" not in out and "visual_type" in out:
            out["scene_type"] = out["visual_type"]
        if not str(out.get("narration_segment") or "").strip():
            for alias in ("narration", "voiceover", "spoken_text", "script", "text"):
                if str(out.get(alias) or "").strip():
                    out["narration_segment"] = str(out[alias]).strip()
                    break
        if not str(out.get("narration_segment") or "").strip():
            recovered = ""
            if isinstance(out.get("phrases"), list) and out["phrases"]:
                recovered = " ".join(str(p).strip() for p in out["phrases"] if str(p).strip())
            elif str(out.get("editorial_text") or "").strip():
                recovered = str(out["editorial_text"]).strip()
            elif isinstance(out.get("bullets"), list) and out["bullets"]:
                recovered = " ".join(str(b).strip() for b in out["bullets"] if str(b).strip())
            elif str(out.get("quote_text") or "").strip():
                recovered = str(out["quote_text"]).strip()
            elif str(out.get("headline_text") or "").strip():
                recovered = str(out["headline_text"]).strip()
            elif str(out.get("result_label") or "").strip():
                stat = str(out.get("result_stat") or "").strip()
                recovered = f"{stat} {out['result_label']}".strip()
            elif str(out.get("headline") or "").strip():
                recovered = str(out["headline"]).strip()
            if recovered:
                out["narration_segment"] = re.sub(r"(\*\*|\^|_)", "", recovered).strip()
        if "duration_frames" not in out and "duration_seconds" in out:
            try:
                sec = float(out["duration_seconds"])
                out["duration_frames"] = max(45, int(round(sec * 30)))
            except (TypeError, ValueError):
                pass
        if "target_value" not in out and "end_value" in out:
            out["target_value"] = out["end_value"]
        if "events" not in out and "milestones" in out:
            out["events"] = out["milestones"]
        if isinstance(out.get("lines"), list):
            normalized_lines = []
            for idx, item in enumerate(out["lines"]):
                if isinstance(item, str):
                    normalized_lines.append(
                        {"prefix": "$", "code": item, "highlight": idx == 0}
                    )
                else:
                    normalized_lines.append(item)
            out["lines"] = normalized_lines
        return out


class StatHeroScene(BaseScene):
    """Big animated hero metric with counter and trigger-word synchronization."""

    scene_type: Literal["stat_hero"] = "stat_hero"
    headline: str = Field(..., min_length=1)
    sublabel: str
    target_value: float
    prefix: str = ""
    suffix: str = ""
    accent_color: AccentColor
    trigger_word: str = Field(..., min_length=1)


class LineChartDataPoint(BaseModel):
    """Single data point in a time-series line chart."""

    date: str = Field(..., min_length=1)
    value: float
    annotation: str | None = None


class LineChartScene(BaseScene):
    """Animated dark-mode time-series chart with optional camera zoom."""

    scene_type: Literal["line_chart"] = "line_chart"
    title: str = Field(..., min_length=1)
    subtitle: str
    y_unit: str
    data_points: list[LineChartDataPoint] = Field(..., min_length=1)
    highlight_index: int = Field(..., ge=0)
    camera_zoom_target_index: int | None = Field(default=None, ge=0)
    threshold_value: float | None = None
    threshold_label: str | None = None
    accent_color: AccentColor

    @model_validator(mode="after")
    def validate_indices(self) -> LineChartScene:
        n = len(self.data_points)
        if self.highlight_index >= n:
            raise ValueError(
                f"highlight_index ({self.highlight_index}) out of bounds for {n} data_points"
            )
        if self.camera_zoom_target_index is not None and self.camera_zoom_target_index >= n:
            raise ValueError(
                f"camera_zoom_target_index ({self.camera_zoom_target_index}) out of bounds for {n} data_points"
            )
        return self


class HeadlineCalloutScene(BaseScene):
    """Editorial or news headline card with highlighted phrase."""

    scene_type: Literal["headline_callout"] = "headline_callout"
    source_name: str = Field(..., min_length=1)
    date_label: str = Field(..., min_length=1)
    headline_text: str = Field(..., min_length=1)
    highlight_phrase: str
    url_domain: str = Field(..., min_length=1)


class EntityFlowNode(BaseModel):
    """Node in a directed entity flow diagram."""

    id: str = Field(..., min_length=1)
    label: str = Field(..., min_length=1)
    metric: str


class EntityFlowEdge(BaseModel):
    """Directed edge between two nodes in an entity flow diagram."""

    model_config = ConfigDict(populate_by_name=True)

    from_node: str = Field(..., alias="from", min_length=1)
    to: str = Field(..., min_length=1)
    flow_label: str
    is_negative: bool


class EntityFlowScene(BaseScene):
    """Directed capital or macro flow graph between entities."""

    scene_type: Literal["entity_flow"] = "entity_flow"
    title: str = Field(..., min_length=1)
    nodes: list[EntityFlowNode] = Field(..., min_length=1)
    edges: list[EntityFlowEdge] = Field(default_factory=list)


class ComparisonRow(BaseModel):
    """Single row in a split comparison table."""

    metric: str = Field(..., min_length=1)
    left_val: str
    right_val: str
    winner: ComparisonWinner


class SplitComparisonScene(BaseScene):
    """Side-by-side tabular comparison of two regimes, assets, or periods."""

    scene_type: Literal["split_comparison"] = "split_comparison"
    title: str = Field(..., min_length=1)
    left_header: str = Field(..., min_length=1)
    right_header: str = Field(..., min_length=1)
    rows: list[ComparisonRow] = Field(..., min_length=1)


class RacingBarItem(BaseModel):
    """Single competitor bar in a racing_bars scene."""

    ticker: str = Field(..., min_length=1)
    label: str = Field(..., min_length=1)
    start_value: float
    end_value: float
    color: AccentColor | None = None


class RacingBarsScene(BaseScene):
    """Animated horizontal bar race / leaderboard with overtaking counters."""

    scene_type: Literal["racing_bars"] = "racing_bars"
    title: str = Field(..., min_length=1)
    subtitle: str = ""
    unit: str = ""
    accent_color: AccentColor
    items: list[RacingBarItem] = Field(..., min_length=2)


class TimelineEvent(BaseModel):
    """Single dated milestone in an event_timeline scene."""

    date: str = Field(..., min_length=1)
    headline: str = Field(..., min_length=1)
    impact_label: str = Field(..., min_length=1)
    is_negative: bool = False
    trigger_word: str | None = None


class EventTimelineScene(BaseScene):
    """Scrolling timeline of dated shock events synced to narration."""

    scene_type: Literal["event_timeline"] = "event_timeline"
    title: str = Field(..., min_length=1)
    accent_color: AccentColor
    events: list[TimelineEvent] = Field(..., min_length=2)


# --- 8 Modular Fast-Rendering Beat Components ---


class MediaFrameCardScene(BaseScene):
    """Editorial photo card with Ken Burns motion, vignette, and source attribution."""

    scene_type: Literal["MediaFrameCard"] = "MediaFrameCard"
    query: str = ""
    local_path: str = ""
    headline: str = ""
    sublabel: str = ""
    credit: str = ""
    treatment: MediaTreatment = "full_bleed_ken_burns"
    accent_color: AccentColor = "#2563EB"


class KineticStatHeroScene(BaseScene):
    """Giant spring-animated stat counter with delta badge and 2-line context."""

    scene_type: Literal["KineticStatHero"] = "KineticStatHero"
    headline: str = ""
    sublabel: str = ""
    target_value: float = 0.0
    prefix: str = ""
    suffix: str = ""
    delta_badge: str = ""
    trigger_word: str = ""
    accent_color: AccentColor = "#2563EB"


class SplitVersusClashScene(BaseScene):
    """Full-height comparison clash card with animated dominance bars."""

    scene_type: Literal["SplitVersusClash"] = "SplitVersusClash"
    title: str = ""
    left_header: str = "BEFORE"
    right_header: str = "AFTER"
    rows: list[ComparisonRow] = Field(default_factory=list)
    accent_color: AccentColor = "#2563EB"


class NodeFlowDiagramScene(BaseScene):
    """3-5 connected architecture/supply-chain/money-flow nodes with SVG pulses."""

    scene_type: Literal["NodeFlowDiagram"] = "NodeFlowDiagram"
    title: str = ""
    subtitle: str = ""
    nodes: list[EntityFlowNode] = Field(default_factory=list)
    edges: list[EntityFlowEdge] = Field(default_factory=list)
    accent_color: AccentColor = "#2563EB"


class NewspaperHighlightScene(BaseScene):
    """Dark-mode document/headline snippet with animated highlighter sweep."""

    scene_type: Literal["NewspaperHighlight"] = "NewspaperHighlight"
    source_name: str = "EPXLAIN"
    date_label: str = "LIVE BRIEF"
    headline_text: str = ""
    highlight_phrase: str = ""
    url_domain: str = "epxlain.com"
    accent_color: AccentColor = "#2563EB"


class ScrubMilestone(BaseModel):
    """Rich milestone item for ScrubbingTimeline."""

    date: str = Field(..., min_length=1)
    headline: str = Field(..., min_length=1)
    description: str = ""
    impact_label: str = Field(default="SIGNAL")
    is_negative: bool = False
    trigger_word: str | None = None


class ScrubbingTimelineScene(BaseScene):
    """Vertically centered milestone rail with active spotlight zoom."""

    scene_type: Literal["ScrubbingTimeline"] = "ScrubbingTimeline"
    title: str = ""
    accent_color: AccentColor = "#2563EB"
    events: list[ScrubMilestone] = Field(default_factory=list)


class TerminalLine(BaseModel):
    """Single console/blueprint line in TerminalCodeReveal."""

    prefix: str = "$"
    code: str = Field(..., min_length=1)
    highlight: bool = False


class TerminalCodeRevealScene(BaseScene):
    """Dark-mode console/blueprint step reveal."""

    scene_type: Literal["TerminalCodeReveal"] = "TerminalCodeReveal"
    title: str = "SYSTEM_TRACE"
    subtitle: str = ""
    lines: list[TerminalLine] = Field(default_factory=list)
    accent_color: AccentColor = "#2563EB"


class KineticQuoteCardScene(BaseScene):
    """Bold editorial statement with synchronized word-by-word emphasis."""

    scene_type: Literal["KineticQuoteCard"] = "KineticQuoteCard"
    quote_text: str = ""
    attribution: str = "EPXLAIN"
    sublabel: str = ""
    accent_color: AccentColor = "#2563EB"


# --- Tactile Studio (@InsiderForce Aesthetic) Beat Components ---


class MedallionItem(BaseModel):
    """Circular 3D glossy brand/entity medallion badge."""

    label: str = ""
    monogram: str = ""
    bg_color: str = "#141416"
    icon_query: str = ""
    local_path: str = ""


class TactileExplainerScene(BaseScene):
    """3-zone vertical composition: Top Bezel Frame -> Middle Medallions -> Bottom Editorial Text."""

    scene_type: Literal["TactileExplainerScene"] = "TactileExplainerScene"
    bezel_title: str = ""
    bezel_subtitle: str = ""
    bezel_lines: list[str] = Field(default_factory=list)
    image_query: str = ""
    local_path: str = ""
    medallions: list[MedallionItem] = Field(default_factory=list)
    editorial_text: str = ""
    highlight_words: list[str] = Field(default_factory=list)
    accent_color: AccentColor = "#2563EB"


class BezelHeroScene(BaseScene):
    """Large 3D white-bezeled UI or photo showcase with editorial kinetic typography."""

    scene_type: Literal["BezelHeroScene"] = "BezelHeroScene"
    bezel_title: str = ""
    bezel_lines: list[str] = Field(default_factory=list)
    image_query: str = ""
    local_path: str = ""
    editorial_text: str = ""
    highlight_words: list[str] = Field(default_factory=list)
    accent_color: AccentColor = "#2563EB"


class MedallionVersusScene(BaseScene):
    """Two glossy 3D circular medallions with spring bounce and editorial comparison."""

    scene_type: Literal["MedallionVersusScene"] = "MedallionVersusScene"
    medallions: list[MedallionItem] = Field(default_factory=list)
    editorial_text: str = ""
    highlight_words: list[str] = Field(default_factory=list)
    badge_label: str = "VS"
    accent_color: AccentColor = "#2563EB"


class EditorialStatSlam(BaseScene):
    """Giant tactile kinetic stat on studio canvas with editorial sentence."""

    scene_type: Literal["EditorialStatSlam"] = "EditorialStatSlam"
    eyebrow: str = ""
    stat_value: float = 0.0
    prefix: str = ""
    suffix: str = ""
    editorial_text: str = ""
    highlight_words: list[str] = Field(default_factory=list)
    accent_color: AccentColor = "#2563EB"


class FullBleedDocumentCut(BaseScene):
    """Clean archival/editorial document cut on off-white studio canvas with highlighter sweep."""

    scene_type: Literal["FullBleedDocumentCut"] = "FullBleedDocumentCut"
    source_name: str = "EPXLAIN"
    date_label: str = "BRIEF"
    headline_text: str = ""
    highlight_phrase: str = ""
    editorial_note: str = ""
    accent_color: AccentColor = "#2563EB"


# --- InsiderForce-Style Fast-Paced Edited Primitives (insider_studio) ---


class FloatingHeroAnchorScene(BaseScene):
    """One floating image/badge anchor held steady while short kinetic phrases cut beneath it."""

    scene_type: Literal["FloatingHeroAnchor"] = "FloatingHeroAnchor"
    phrases: list[str] = Field(default_factory=list)
    image_query: str = ""
    local_path: str = ""
    anchor: MedallionItem = Field(default_factory=MedallionItem)
    accent_color: AccentColor = "#2563EB"


class ZoomingScreenPanScene(BaseScene):
    """Screenshot/document with continuous camera zoom & pan across consecutive phrases."""

    scene_type: Literal["ZoomingScreenPan"] = "ZoomingScreenPan"
    phrases: list[str] = Field(default_factory=list)
    image_query: str = ""
    local_path: str = ""
    screen_title: str = ""
    screen_url: str = ""
    screen_lines: list[str] = Field(default_factory=list)
    highlight_phrase: str = ""
    zoom_from: float = 1.0
    zoom_to: float = 1.25
    pan_from: float = 0.0
    pan_to: float = 160.0
    accent_color: AccentColor = "#2563EB"


class SequentialFlowBuildScene(BaseScene):
    """Asset A -> self-drawing arrow -> Asset B -> resulting stat, revealed sequentially."""

    scene_type: Literal["SequentialFlowBuild"] = "SequentialFlowBuild"
    phrases: list[str] = Field(default_factory=list)
    left: MedallionItem = Field(default_factory=MedallionItem)
    right: MedallionItem = Field(default_factory=MedallionItem)
    result_stat: str = ""
    result_label: str = ""
    accent_color: AccentColor = "#2563EB"


class CornerFramedBulletRevealScene(BaseScene):
    """Corner-peeking anchors on a + grid while bullet lines snap in one-by-one."""

    scene_type: Literal["CornerFramedBulletReveal"] = "CornerFramedBulletReveal"
    title: str = ""
    bullets: list[str] = Field(default_factory=list)
    corner_items: list[MedallionItem] = Field(default_factory=list)
    image_query: str = ""
    local_path: str = ""
    accent_color: AccentColor = "#2563EB"


class MultiIconGridPopScene(BaseScene):
    """2-4 entity badges popping into a symmetric grid beneath a short headline phrase."""

    scene_type: Literal["MultiIconGridPop"] = "MultiIconGridPop"
    phrases: list[str] = Field(default_factory=list)
    headline: str = ""
    items: list[MedallionItem] = Field(default_factory=list)
    accent_color: AccentColor = "#2563EB"


Scene = Annotated[
    Union[
        StatHeroScene,
        LineChartScene,
        HeadlineCalloutScene,
        EntityFlowScene,
        SplitComparisonScene,
        RacingBarsScene,
        EventTimelineScene,
        MediaFrameCardScene,
        KineticStatHeroScene,
        SplitVersusClashScene,
        NodeFlowDiagramScene,
        NewspaperHighlightScene,
        ScrubbingTimelineScene,
        TerminalCodeRevealScene,
        KineticQuoteCardScene,
        TactileExplainerScene,
        BezelHeroScene,
        MedallionVersusScene,
        EditorialStatSlam,
        FullBleedDocumentCut,
        FloatingHeroAnchorScene,
        ZoomingScreenPanScene,
        SequentialFlowBuildScene,
        CornerFramedBulletRevealScene,
        MultiIconGridPopScene,
    ],
    Field(discriminator="scene_type"),
]


class VideoStoryboard(BaseModel):
    """Root storyboard contract consumed by the Remotion renderer."""

    video_id: str = Field(..., min_length=1)
    title: str = Field(..., min_length=1)
    description: str = ""
    tags: list[str] = Field(default_factory=list)
    genre: str = "markets"
    hook_badge: str = ""
    loop_bridge_text: str = ""
    thumbnail_frame_at: int | None = None
    visual_theme: VisualTheme = "broadcast_doc"
    accent_color: AccentColor = "#2563EB"
    aspect_ratio: AspectRatio = "16:9"
    fps: int = Field(default=30, ge=1)
    total_duration_frames: int = Field(..., ge=1)
    audio_path: str = ""
    bgm_path: str = "/sfx/ambient_bed.wav"
    word_timestamps: list[WordTimestamp] = Field(default_factory=list)
    scenes: list[Scene] = Field(..., min_length=1)

    @model_validator(mode="before")
    @classmethod
    def normalize_scene_discriminators(cls, data: object) -> object:
        """Normalize visual_type -> scene_type on raw scenes before Union dispatch."""
        if not isinstance(data, dict):
            return data
        scenes = data.get("scenes")
        if not isinstance(scenes, list):
            return data
        out = dict(data)
        normalized_scenes = []
        for item in scenes:
            if isinstance(item, dict) and "scene_type" not in item and "visual_type" in item:
                copy = dict(item)
                copy["scene_type"] = copy["visual_type"]
                normalized_scenes.append(copy)
            else:
                normalized_scenes.append(item)
        out["scenes"] = normalized_scenes
        return out
