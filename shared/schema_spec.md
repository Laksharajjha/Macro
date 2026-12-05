# Macro Pulse Factory — Shared Storyboard Schema Specification

This document defines the canonical data contract between the Python backend (`/backend/app/schemas/storyboard.py`, Pydantic v2) and the TypeScript Remotion renderer (`/renderer/src/types/storyboard.ts`, Zod).

Both implementations MUST remain strictly synchronized in field names, types, enum literals, defaults, and JSON serialization format.

---

## Shared Enums & Value Types

- **`AccentColor`**: `"#00F5D4" | "#FF4D6D" | "#FFB703"`
  - `#00F5D4`: Electric Mint (bullish / positive / primary)
  - `#FF4D6D`: Crimson Pulse (bearish / negative / risk)
  - `#FFB703`: Amber Signal (neutral / warning / highlight)
- **`SfxCue`**: `"whoosh" | "tick" | "bass_drop" | "none"`
- **`ComparisonWinner`**: `"left" | "right" | "neutral"`
- **`AspectRatio`**: `"16:9" | "9:16"`
- **`SceneType`**: `"stat_hero" | "line_chart" | "headline_callout" | "entity_flow" | "split_comparison" | "racing_bars" | "event_timeline"`

---

## Root Model: `VideoStoryboard`

| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `video_id` | `string` | Required | Non-empty unique identifier |
| `title` | `string` | Required | Non-empty video title |
| `description` | `string` | Required | Video description |
| `tags` | `string[]` | Default: `[]` | List of topic/SEO tags |
| `genre` | `string` | Default: `"macro_finance"` | Content vertical / visual mood |
| `hook_badge` | `string` | Default: `""` | Top safe-zone frosted pill (max 4 words, first 3s) |
| `loop_bridge_text` | `string` | Default: `""` | Optional closing loop bridge line |
| `aspect_ratio` | `AspectRatio` | Default: `"16:9"` | `"16:9"` (1920x1080) or `"9:16"` (1080x1920) |
| `fps` | `integer` | Default: `60` | Positive integer frames per second |
| `total_duration_frames` | `integer` | Required | Positive integer (`>= 1`) |
| `audio_path` | `string` | Required | Path or URI to narration audio |
| `bgm_path` | `string` | Required | Path or URI to background music |
| `word_timestamps` | `WordTimestamp[]` | Default: `[]` | Word-level alignment timings |
| `scenes` | `Scene[]` | Required | Non-empty ordered list of typed scene objects |

### `WordTimestamp`

| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `word` | `string` | Required | Spoken token |
| `start_ms` | `integer` | Required | `>= 0` |
| `end_ms` | `integer` | Required | `>= start_ms` |

---

## Base Scene Fields (Required on ALL 5 Scene Types)

| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `scene_id` | `string` | Required | Unique scene identifier |
| `scene_type` | `SceneType` | Required | Discriminator for the strict union |
| `start_frame` | `integer` | Required | `>= 0` |
| `duration_frames` | `integer` | Required | `>= 1` |
| `narration_segment` | `string` | Required | Narration text for this scene |
| `sfx_cue` | `SfxCue` | Required | `"whoosh" \| "tick" \| "bass_drop" \| "none"` |

---

## Scene Union Variants (`scene_type`)

### 1. `stat_hero`
Big animated hero metric with counter and trigger-word synchronization.

| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `scene_type` | `"stat_hero"` | Required | Literal discriminator |
| `headline` | `string` | Required | Primary display headline |
| `sublabel` | `string` | Required | Supporting context label |
| `target_value` | `number` | Required | Numeric target for animated count-up |
| `prefix` | `string` | Default: `""` | e.g. `"$"` |
| `suffix` | `string` | Default: `""` | e.g. `"%"` |
| `accent_color` | `AccentColor` | Required | `"#00F5D4" \| "#FF4D6D" \| "#FFB703"` |
| `trigger_word` | `string` | Required | Word in narration that triggers peak emphasis |

### 2. `line_chart`
Animated dark-mode time-series chart with optional point annotations and camera zoom.

| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `scene_type` | `"line_chart"` | Required | Literal discriminator |
| `title` | `string` | Required | Chart title |
| `subtitle` | `string` | Required | Chart subtitle |
| `y_unit` | `string` | Required | Y-axis unit label (e.g. `"%"`, `"$T"`) |
| `data_points` | `LineChartDataPoint[]` | Required | Ordered series (`>= 1` point) |
| `highlight_index` | `integer` | Required | `>= 0` and `< data_points.length` |
| `camera_zoom_target_index` | `integer \| null` | Optional (`null`) | If provided, `>= 0` and `< data_points.length` |
| `threshold_value` | `number \| null` | Optional (`null`) | Optional horizontal reference line value |
| `threshold_label` | `string \| null` | Optional (`null`) | Optional reference line label (e.g. `"0% Inversion"`) |
| `accent_color` | `AccentColor` | Required | `"#00F5D4" \| "#FF4D6D" \| "#FFB703"` |

#### `LineChartDataPoint`
| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `date` | `string` | Required | Date/period label |
| `value` | `number` | Required | Numeric value |
| `annotation` | `string \| null` | Optional (`null`) | Optional callout text at this point |

### 3. `headline_callout`
Editorial/news headline card with highlighted phrase.

| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `scene_type` | `"headline_callout"` | Required | Literal discriminator |
| `source_name` | `string` | Required | Publication or institution name |
| `date_label` | `string` | Required | Formatted date string |
| `headline_text` | `string` | Required | Full headline text |
| `highlight_phrase` | `string` | Required | Substring to emphasize visually |
| `url_domain` | `string` | Required | Source domain (e.g. `"ft.com"`) |

### 4. `entity_flow`
Directed capital/macro flow graph between entities.

| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `scene_type` | `"entity_flow"` | Required | Literal discriminator |
| `title` | `string` | Required | Diagram title |
| `nodes` | `EntityFlowNode[]` | Required | Graph nodes (`>= 1` node) |
| `edges` | `EntityFlowEdge[]` | Required | Directed edges between nodes |

#### `EntityFlowNode`
| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `id` | `string` | Required | Unique node ID |
| `label` | `string` | Required | Display label |
| `metric` | `string` | Required | Metric badge text |

#### `EntityFlowEdge`
| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `from` | `string` | Required | Source node `id` (aliased as `from` in JSON; `from_node` in Python) |
| `to` | `string` | Required | Target node `id` |
| `flow_label` | `string` | Required | Edge label |
| `is_negative` | `boolean` | Required | True for outflow / contraction / negative flow |

### 5. `split_comparison`
Side-by-side tabular comparison of two regimes, assets, or periods.

| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `scene_type` | `"split_comparison"` | Required | Literal discriminator |
| `title` | `string` | Required | Comparison title |
| `left_header` | `string` | Required | Left column header |
| `right_header` | `string` | Required | Right column header |
| `rows` | `ComparisonRow[]` | Required | Comparison rows (`>= 1` row) |

#### `ComparisonRow`
| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `metric` | `string` | Required | Row metric name |
| `left_val` | `string` | Required | Left formatted value |
| `right_val` | `string` | Required | Right formatted value |
| `winner` | `ComparisonWinner` | Required | `"left" \| "right" \| "neutral"` |

### 6. `racing_bars`
Animated horizontal bar race / leaderboard with overtaking value counters.

| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `scene_type` | `"racing_bars"` | Required | Literal discriminator |
| `title` | `string` | Required | Leaderboard title |
| `subtitle` | `string` | Default: `""` | Supporting subtitle |
| `unit` | `string` | Default: `""` | Value unit suffix/prefix |
| `accent_color` | `AccentColor` | Required | `"#00F5D4" \| "#FF4D6D" \| "#FFB703"` |
| `items` | `RacingBarItem[]` | Required | `>= 2` items |

#### `RacingBarItem`
| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `ticker` | `string` | Required | Short ticker / badge code |
| `label` | `string` | Required | Display name |
| `start_value` | `number` | Required | Initial value at scene start |
| `end_value` | `number` | Required | Final value at scene end |
| `color` | `AccentColor \| null` | Optional (`null`) | Optional per-bar accent override |

### 7. `event_timeline`
Scrolling timeline of dated shock events synced to narration.

| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `scene_type` | `"event_timeline"` | Required | Literal discriminator |
| `title` | `string` | Required | Timeline title |
| `accent_color` | `AccentColor` | Required | `"#00F5D4" \| "#FF4D6D" \| "#FFB703"` |
| `events` | `TimelineEvent[]` | Required | `>= 2` dated events |

#### `TimelineEvent`
| Field | Type | Required / Default | Constraints / Notes |
|---|---|---|---|
| `date` | `string` | Required | Event date label |
| `headline` | `string` | Required | Event headline |
| `impact_label` | `string` | Required | Short impact badge |
| `is_negative` | `boolean` | Default: `false` | True for crimson shock styling |
| `trigger_word` | `string \| null` | Optional (`null`) | Optional narration word to focus event |

---

## Cross-Language Serialization Notes
- **Python (Pydantic v2)**: Always serialize with `model_dump(by_alias=True)` / `model_dump_json(by_alias=True)` so `EntityFlowEdge.from_node` serializes as `"from"`. `populate_by_name=True` is enabled so both `"from"` and `"from_node"` are accepted on input.
- **TypeScript (Zod)**: Optional nullable fields (`annotation`, `camera_zoom_target_index`) use `.nullable().optional()` so both `null` (from Python `None`) and `undefined` (omitted JSON keys) validate cleanly.
