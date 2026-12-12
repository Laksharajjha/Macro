import { z } from "zod";

export const AccentColorSchema = z.enum([
  "#00F5D4",
  "#FF4D6D",
  "#FFB703",
  "#2563EB",
  "#10B981",
  "#F59E0B",
]);
export type AccentColor = z.infer<typeof AccentColorSchema>;

export const SfxCueSchema = z.enum(["whoosh", "tick", "bass_drop", "none"]);
export type SfxCue = z.infer<typeof SfxCueSchema>;

export const ComparisonWinnerSchema = z.enum(["left", "right", "neutral"]);
export type ComparisonWinner = z.infer<typeof ComparisonWinnerSchema>;

export const AspectRatioSchema = z.enum(["16:9", "9:16"]);
export type AspectRatio = z.infer<typeof AspectRatioSchema>;

export const TransitionTypeSchema = z.enum([
  "zoom-in",
  "slide-up",
  "whip-pan",
  "cross-fade",
]);
export type TransitionType = z.infer<typeof TransitionTypeSchema>;

export const MediaTreatmentSchema = z.enum([
  "editorial_duotone",
  "full_bleed_ken_burns",
  "split_doc_card",
]);
export type MediaTreatment = z.infer<typeof MediaTreatmentSchema>;

export const VisualThemeSchema = z.enum([
  "insider_studio",
  "tactile_studio",
  "archival_editorial",
  "kinetic_brutalist",
  "terminal_hud",
  "broadcast_doc",
]);
export type VisualTheme = z.infer<typeof VisualThemeSchema>;

export const LayoutModeSchema = z.enum([
  "auto",
  "full_bleed",
  "split_screen",
  "word_slam",
  "card",
]);
export type LayoutMode = z.infer<typeof LayoutModeSchema>;

export const WordTimestampSchema = z
  .object({
    word: z.string().min(1),
    start_ms: z.number().int().nonnegative(),
    end_ms: z.number().int().nonnegative(),
  })
  .refine((val) => val.end_ms >= val.start_ms, {
    message: "end_ms must be >= start_ms",
  });
export type WordTimestamp = z.infer<typeof WordTimestampSchema>;

const baseSceneFields = {
  scene_id: z.string().min(1),
  start_frame: z.number().int().nonnegative(),
  duration_frames: z.number().int().min(1),
  narration_segment: z.string(),
  sfx_cue: SfxCueSchema,
  transition_type: TransitionTypeSchema.default("whip-pan"),
  layout_mode: LayoutModeSchema.default("auto"),
};

export const StatHeroSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("stat_hero"),
  headline: z.string().min(1),
  sublabel: z.string(),
  target_value: z.number(),
  prefix: z.string().default(""),
  suffix: z.string().default(""),
  accent_color: AccentColorSchema,
  trigger_word: z.string().min(1),
});
export type StatHeroScene = z.infer<typeof StatHeroSceneSchema>;

export const LineChartDataPointSchema = z.object({
  date: z.string().min(1),
  value: z.number(),
  annotation: z.string().nullable().optional(),
});
export type LineChartDataPoint = z.infer<typeof LineChartDataPointSchema>;

export const LineChartSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("line_chart"),
  title: z.string().min(1),
  subtitle: z.string(),
  y_unit: z.string(),
  data_points: z.array(LineChartDataPointSchema).min(1),
  highlight_index: z.number().int().nonnegative(),
  camera_zoom_target_index: z.number().int().nonnegative().nullable().optional(),
  threshold_value: z.number().nullable().optional(),
  threshold_label: z.string().nullable().optional(),
  accent_color: AccentColorSchema,
});
export type LineChartScene = z.infer<typeof LineChartSceneSchema>;

export const HeadlineCalloutSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("headline_callout"),
  source_name: z.string().min(1),
  date_label: z.string().min(1),
  headline_text: z.string().min(1),
  highlight_phrase: z.string(),
  url_domain: z.string().min(1),
});
export type HeadlineCalloutScene = z.infer<typeof HeadlineCalloutSceneSchema>;

export const EntityFlowNodeSchema = z.object({
  id: z.string().min(1),
  label: z.string().min(1),
  metric: z.string(),
});
export type EntityFlowNode = z.infer<typeof EntityFlowNodeSchema>;

export const EntityFlowEdgeSchema = z.object({
  from: z.string().min(1),
  to: z.string().min(1),
  flow_label: z.string(),
  is_negative: z.boolean(),
});
export type EntityFlowEdge = z.infer<typeof EntityFlowEdgeSchema>;

export const EntityFlowSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("entity_flow"),
  title: z.string().min(1),
  nodes: z.array(EntityFlowNodeSchema).min(1),
  edges: z.array(EntityFlowEdgeSchema).default([]),
});
export type EntityFlowScene = z.infer<typeof EntityFlowSceneSchema>;

export const ComparisonRowSchema = z.object({
  metric: z.string().min(1),
  left_val: z.string(),
  right_val: z.string(),
  winner: ComparisonWinnerSchema,
});
export type ComparisonRow = z.infer<typeof ComparisonRowSchema>;

export const SplitComparisonSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("split_comparison"),
  title: z.string().min(1),
  left_header: z.string().min(1),
  right_header: z.string().min(1),
  rows: z.array(ComparisonRowSchema).min(1),
});
export type SplitComparisonScene = z.infer<typeof SplitComparisonSceneSchema>;

export const RacingBarItemSchema = z.object({
  ticker: z.string().min(1),
  label: z.string().min(1),
  start_value: z.number(),
  end_value: z.number(),
  color: AccentColorSchema.nullable().optional(),
});
export type RacingBarItem = z.infer<typeof RacingBarItemSchema>;

export const RacingBarsSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("racing_bars"),
  title: z.string().min(1),
  subtitle: z.string().default(""),
  unit: z.string().default(""),
  accent_color: AccentColorSchema,
  items: z.array(RacingBarItemSchema).min(2),
});
export type RacingBarsScene = z.infer<typeof RacingBarsSceneSchema>;

export const TimelineEventSchema = z.object({
  date: z.string().min(1),
  headline: z.string().min(1),
  impact_label: z.string().min(1),
  is_negative: z.boolean().default(false),
  trigger_word: z.string().nullable().optional(),
});
export type TimelineEvent = z.infer<typeof TimelineEventSchema>;

export const EventTimelineSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("event_timeline"),
  title: z.string().min(1),
  accent_color: AccentColorSchema,
  events: z.array(TimelineEventSchema).min(2),
});
export type EventTimelineScene = z.infer<typeof EventTimelineSceneSchema>;

// --- 8 Modular Fast-Rendering Beat Components ---

export const MediaFrameCardSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("MediaFrameCard"),
  query: z.string().min(1),
  local_path: z.string().default(""),
  headline: z.string().min(1),
  sublabel: z.string().default(""),
  credit: z.string().default(""),
  treatment: MediaTreatmentSchema.default("full_bleed_ken_burns"),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type MediaFrameCardScene = z.infer<typeof MediaFrameCardSceneSchema>;

export const KineticStatHeroSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("KineticStatHero"),
  headline: z.string().min(1),
  sublabel: z.string(),
  target_value: z.number(),
  prefix: z.string().default(""),
  suffix: z.string().default(""),
  delta_badge: z.string().default(""),
  trigger_word: z.string().min(1),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type KineticStatHeroScene = z.infer<typeof KineticStatHeroSceneSchema>;

export const SplitVersusClashSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("SplitVersusClash"),
  title: z.string().min(1),
  left_header: z.string().min(1),
  right_header: z.string().min(1),
  rows: z.array(ComparisonRowSchema).min(1),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type SplitVersusClashScene = z.infer<typeof SplitVersusClashSceneSchema>;

export const NodeFlowDiagramSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("NodeFlowDiagram"),
  title: z.string().min(1),
  subtitle: z.string().default(""),
  nodes: z.array(EntityFlowNodeSchema).min(2),
  edges: z.array(EntityFlowEdgeSchema).default([]),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type NodeFlowDiagramScene = z.infer<typeof NodeFlowDiagramSceneSchema>;

export const NewspaperHighlightSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("NewspaperHighlight"),
  source_name: z.string().min(1),
  date_label: z.string().min(1),
  headline_text: z.string().min(1),
  highlight_phrase: z.string(),
  url_domain: z.string().min(1),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type NewspaperHighlightScene = z.infer<typeof NewspaperHighlightSceneSchema>;

export const ScrubMilestoneSchema = z.object({
  date: z.string().min(1),
  headline: z.string().min(1),
  description: z.string().default(""),
  impact_label: z.string().min(1),
  is_negative: z.boolean().default(false),
  trigger_word: z.string().nullable().optional(),
});
export type ScrubMilestone = z.infer<typeof ScrubMilestoneSchema>;

export const ScrubbingTimelineSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("ScrubbingTimeline"),
  title: z.string().min(1),
  accent_color: AccentColorSchema.default("#2563EB"),
  events: z.array(ScrubMilestoneSchema).min(2),
});
export type ScrubbingTimelineScene = z.infer<typeof ScrubbingTimelineSceneSchema>;

export const TerminalLineSchema = z.object({
  prefix: z.string().default("$"),
  code: z.string().min(1),
  highlight: z.boolean().default(false),
});
export type TerminalLine = z.infer<typeof TerminalLineSchema>;

export const TerminalCodeRevealSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("TerminalCodeReveal"),
  title: z.string().min(1),
  subtitle: z.string().default(""),
  lines: z.array(TerminalLineSchema).min(2),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type TerminalCodeRevealScene = z.infer<typeof TerminalCodeRevealSceneSchema>;

export const KineticQuoteCardSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("KineticQuoteCard"),
  quote_text: z.string().min(1),
  attribution: z.string().default(""),
  sublabel: z.string().default(""),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type KineticQuoteCardScene = z.infer<typeof KineticQuoteCardSceneSchema>;

export const MedallionItemSchema = z.object({
  label: z.string().default(""),
  monogram: z.string().default(""),
  bg_color: z.string().default("#141416"),
  icon_query: z.string().default(""),
  local_path: z.string().default(""),
});
export type MedallionItem = z.infer<typeof MedallionItemSchema>;

export const TactileExplainerSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("TactileExplainerScene"),
  bezel_title: z.string().default(""),
  bezel_subtitle: z.string().default(""),
  bezel_lines: z.array(z.string()).default([]),
  image_query: z.string().default(""),
  local_path: z.string().default(""),
  medallions: z.array(MedallionItemSchema).default([]),
  editorial_text: z.string().default(""),
  highlight_words: z.array(z.string()).default([]),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type TactileExplainerScene = z.infer<typeof TactileExplainerSceneSchema>;

export const BezelHeroSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("BezelHeroScene"),
  bezel_title: z.string().default(""),
  bezel_lines: z.array(z.string()).default([]),
  image_query: z.string().default(""),
  local_path: z.string().default(""),
  editorial_text: z.string().default(""),
  highlight_words: z.array(z.string()).default([]),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type BezelHeroScene = z.infer<typeof BezelHeroSceneSchema>;

export const MedallionVersusSceneSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("MedallionVersusScene"),
  medallions: z.array(MedallionItemSchema).default([]),
  editorial_text: z.string().default(""),
  highlight_words: z.array(z.string()).default([]),
  badge_label: z.string().default("VS"),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type MedallionVersusScene = z.infer<typeof MedallionVersusSceneSchema>;

export const EditorialStatSlamSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("EditorialStatSlam"),
  eyebrow: z.string().default(""),
  stat_value: z.number().default(0),
  prefix: z.string().default(""),
  suffix: z.string().default(""),
  editorial_text: z.string().default(""),
  highlight_words: z.array(z.string()).default([]),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type EditorialStatSlam = z.infer<typeof EditorialStatSlamSchema>;

export const FullBleedDocumentCutSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("FullBleedDocumentCut"),
  source_name: z.string().default("EPXLAIN"),
  date_label: z.string().default("BRIEF"),
  headline_text: z.string().default(""),
  highlight_phrase: z.string().default(""),
  editorial_note: z.string().default(""),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type FullBleedDocumentCut = z.infer<typeof FullBleedDocumentCutSchema>;

// --- InsiderForce-Style Fast-Paced Edited Primitives (insider_studio) ---

const EMPTY_MEDALLION = {
  label: "",
  monogram: "",
  bg_color: "#141416",
  icon_query: "",
  local_path: "",
};

export const FloatingHeroAnchorSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("FloatingHeroAnchor"),
  phrases: z.array(z.string()).default([]),
  image_query: z.string().default(""),
  local_path: z.string().default(""),
  anchor: MedallionItemSchema.default(EMPTY_MEDALLION),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type FloatingHeroAnchorScene = z.infer<typeof FloatingHeroAnchorSchema>;

export const ZoomingScreenPanSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("ZoomingScreenPan"),
  phrases: z.array(z.string()).default([]),
  image_query: z.string().default(""),
  local_path: z.string().default(""),
  screen_title: z.string().default(""),
  screen_url: z.string().default(""),
  screen_lines: z.array(z.string()).default([]),
  highlight_phrase: z.string().default(""),
  zoom_from: z.number().default(1.0),
  zoom_to: z.number().default(1.25),
  pan_from: z.number().default(0),
  pan_to: z.number().default(160),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type ZoomingScreenPanScene = z.infer<typeof ZoomingScreenPanSchema>;

export const SequentialFlowBuildSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("SequentialFlowBuild"),
  phrases: z.array(z.string()).default([]),
  left: MedallionItemSchema.default(EMPTY_MEDALLION),
  right: MedallionItemSchema.default(EMPTY_MEDALLION),
  result_stat: z.string().default(""),
  result_label: z.string().default(""),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type SequentialFlowBuildScene = z.infer<typeof SequentialFlowBuildSchema>;

export const CornerFramedBulletRevealSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("CornerFramedBulletReveal"),
  title: z.string().default(""),
  bullets: z.array(z.string()).default([]),
  corner_items: z.array(MedallionItemSchema).default([]),
  image_query: z.string().default(""),
  local_path: z.string().default(""),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type CornerFramedBulletRevealScene = z.infer<typeof CornerFramedBulletRevealSchema>;

export const MultiIconGridPopSchema = z.object({
  ...baseSceneFields,
  scene_type: z.literal("MultiIconGridPop"),
  phrases: z.array(z.string()).default([]),
  headline: z.string().default(""),
  items: z.array(MedallionItemSchema).default([]),
  accent_color: AccentColorSchema.default("#2563EB"),
});
export type MultiIconGridPopScene = z.infer<typeof MultiIconGridPopSchema>;

export const SceneSchema = z.discriminatedUnion("scene_type", [
  StatHeroSceneSchema,
  LineChartSceneSchema,
  HeadlineCalloutSceneSchema,
  EntityFlowSceneSchema,
  SplitComparisonSceneSchema,
  RacingBarsSceneSchema,
  EventTimelineSceneSchema,
  MediaFrameCardSceneSchema,
  KineticStatHeroSceneSchema,
  SplitVersusClashSceneSchema,
  NodeFlowDiagramSceneSchema,
  NewspaperHighlightSceneSchema,
  ScrubbingTimelineSceneSchema,
  TerminalCodeRevealSceneSchema,
  KineticQuoteCardSceneSchema,
  TactileExplainerSceneSchema,
  BezelHeroSceneSchema,
  MedallionVersusSceneSchema,
  EditorialStatSlamSchema,
  FullBleedDocumentCutSchema,
  FloatingHeroAnchorSchema,
  ZoomingScreenPanSchema,
  SequentialFlowBuildSchema,
  CornerFramedBulletRevealSchema,
  MultiIconGridPopSchema,
]);
export type Scene = z.infer<typeof SceneSchema>;

export const VideoStoryboardSchema = z
  .object({
    video_id: z.string().min(1),
    title: z.string().min(1),
    description: z.string(),
    tags: z.array(z.string()).default([]),
    genre: z.string().default("markets"),
    hook_badge: z.string().default(""),
    loop_bridge_text: z.string().default(""),
    thumbnail_frame_at: z.number().int().nonnegative().nullable().optional(),
    visual_theme: VisualThemeSchema.default("broadcast_doc"),
    accent_color: AccentColorSchema.default("#2563EB"),
    aspect_ratio: AspectRatioSchema.default("16:9"),
    fps: z.number().int().min(1).default(30),
    total_duration_frames: z.number().int().min(1),
    audio_path: z.string(),
    bgm_path: z.string(),
    word_timestamps: z.array(WordTimestampSchema).default([]),
    scenes: z.array(SceneSchema).min(1),
  })
  .superRefine((storyboard, ctx) => {
    storyboard.scenes.forEach((scene, sceneIdx) => {
      if (scene.scene_type === "line_chart") {
        const len = scene.data_points.length;
        if (scene.highlight_index >= len) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["scenes", sceneIdx, "highlight_index"],
            message: `highlight_index (${scene.highlight_index}) out of bounds for ${len} data_points`,
          });
        }
        if (
          scene.camera_zoom_target_index !== null &&
          scene.camera_zoom_target_index !== undefined &&
          scene.camera_zoom_target_index >= len
        ) {
          ctx.addIssue({
            code: z.ZodIssueCode.custom,
            path: ["scenes", sceneIdx, "camera_zoom_target_index"],
            message: `camera_zoom_target_index (${scene.camera_zoom_target_index}) out of bounds for ${len} data_points`,
          });
        }
      }
    });
  });

export type VideoStoryboard = z.infer<typeof VideoStoryboardSchema>;

/**
 * Enforce >= 1.5s per scene and strictly cumulative, non-overlapping start_frame offsets
 * so scenes never stack at frame 0 even if upstream JSON omits or duplicates start_frame.
 */
export function normalizeSceneTimeline(
  scenes: Scene[],
  fps: number = 30
): { scenes: Scene[]; totalDurationFrames: number } {
  const safeFps = Math.max(1, fps || 30);
  const minFrames = Math.max(45, Math.round(1.5 * safeFps));
  let cursor = 0;
  const normalized = scenes.map((sc) => {
    const dur = Math.max(minFrames, Math.round(sc.duration_frames || minFrames));
    const updated: Scene = {
      ...sc,
      start_frame: cursor,
      duration_frames: dur,
    };
    cursor += dur;
    return updated;
  });
  return {
    scenes: normalized,
    totalDurationFrames: Math.max(1, cursor),
  };
}
