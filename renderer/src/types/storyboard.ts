import { z } from "zod";

export const AccentColorSchema = z.enum(["#00F5D4", "#FF4D6D", "#FFB703"]);
export type AccentColor = z.infer<typeof AccentColorSchema>;

export const SfxCueSchema = z.enum(["whoosh", "tick", "bass_drop", "none"]);
export type SfxCue = z.infer<typeof SfxCueSchema>;

export const ComparisonWinnerSchema = z.enum(["left", "right", "neutral"]);
export type ComparisonWinner = z.infer<typeof ComparisonWinnerSchema>;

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

export const SceneSchema = z.discriminatedUnion("scene_type", [
  StatHeroSceneSchema,
  LineChartSceneSchema,
  HeadlineCalloutSceneSchema,
  EntityFlowSceneSchema,
  SplitComparisonSceneSchema,
]);
export type Scene = z.infer<typeof SceneSchema>;

export const VideoStoryboardSchema = z
  .object({
    video_id: z.string().min(1),
    title: z.string().min(1),
    description: z.string(),
    tags: z.array(z.string()).default([]),
    fps: z.number().int().min(1).default(60),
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
