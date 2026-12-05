"""Schema roundtrip and validation tests for VideoStoryboard."""

import json

import pytest
from pydantic import ValidationError

from app.schemas.storyboard import VideoStoryboard


def _sample_storyboard_payload() -> dict:
    return {
        "video_id": "mp-2026-12-05-fed-liquidity",
        "title": "Why Reverse Repo Just Hit Zero",
        "description": "A dark-mode macro breakdown of Fed RRP depletion and Treasury issuance.",
        "tags": ["macro", "fed", "liquidity", "treasuries"],
        "genre": "macro_finance",
        "hook_badge": "FED LIQUIDITY SHOCK",
        "loop_bridge_text": "Which is why...",
        "total_duration_frames": 2400,
        "audio_path": "/assets/audio/narration.wav",
        "bgm_path": "/assets/audio/dark_pulse_bgm.mp3",
        "word_timestamps": [
            {"word": "Liquidity", "start_ms": 0, "end_ms": 420},
            {"word": "dropped", "start_ms": 430, "end_ms": 810},
        ],
        "scenes": [
            {
                "scene_id": "scene_01",
                "scene_type": "stat_hero",
                "start_frame": 0,
                "duration_frames": 300,
                "narration_segment": "Overnight reverse repo balances fell to 45 billion dollars.",
                "sfx_cue": "bass_drop",
                "headline": "Fed RRP Drain",
                "sublabel": "Down from $2.5T peak",
                "target_value": 45.0,
                "prefix": "$",
                "suffix": "B",
                "accent_color": "#FF4D6D",
                "trigger_word": "45",
            },
            {
                "scene_id": "scene_02",
                "scene_type": "line_chart",
                "start_frame": 300,
                "duration_frames": 420,
                "narration_segment": "Look at the 10-year yield curve over the last three quarters.",
                "sfx_cue": "whoosh",
                "title": "10Y US Treasury Yield",
                "subtitle": "Daily close, 2026",
                "y_unit": "%",
                "data_points": [
                    {"date": "2026-Q1", "value": 4.12},
                    {"date": "2026-Q2", "value": 4.48, "annotation": "CPI surprise"},
                    {"date": "2026-Q3", "value": 4.25, "annotation": None},
                ],
                "highlight_index": 1,
                "camera_zoom_target_index": 2,
                "accent_color": "#00F5D4",
            },
            {
                "scene_id": "scene_03",
                "scene_type": "headline_callout",
                "start_frame": 720,
                "duration_frames": 300,
                "narration_segment": "Treasury announced higher short-end bill issuance.",
                "sfx_cue": "tick",
                "source_name": "Financial Times",
                "date_label": "Dec 2026",
                "headline_text": "US Treasury leans on T-bills as bank reserves tighten",
                "highlight_phrase": "bank reserves tighten",
                "url_domain": "ft.com",
            },
            {
                "scene_id": "scene_04",
                "scene_type": "entity_flow",
                "start_frame": 1020,
                "duration_frames": 420,
                "narration_segment": "Money market funds rotate out of RRP into T-bills.",
                "sfx_cue": "whoosh",
                "title": "Dollar Liquidity Plumbing",
                "nodes": [
                    {"id": "mmf", "label": "Money Market Funds", "metric": "$6.4T"},
                    {"id": "rrp", "label": "Fed ON RRP", "metric": "$45B"},
                    {"id": "tbill", "label": "US T-Bills", "metric": "4.6%"},
                ],
                "edges": [
                    {
                        "from": "rrp",
                        "to": "mmf",
                        "flow_label": "-$2.4T Drain",
                        "is_negative": True,
                    },
                    {
                        "from": "mmf",
                        "to": "tbill",
                        "flow_label": "+$2.4T Inflow",
                        "is_negative": False,
                    },
                ],
            },
            {
                "scene_id": "scene_05",
                "scene_type": "split_comparison",
                "start_frame": 1440,
                "duration_frames": 360,
                "narration_segment": "Compare 2023 abundant reserves against 2026 scarcity.",
                "sfx_cue": "none",
                "title": "Liquidity Regime Shift",
                "left_header": "2023 QE Buffer",
                "right_header": "2026 Tightening",
                "rows": [
                    {
                        "metric": "ON RRP Buffer",
                        "left_val": "$2.5T",
                        "right_val": "$45B",
                        "winner": "left",
                    },
                    {
                        "metric": "T-Bill Yield",
                        "left_val": "5.1%",
                        "right_val": "4.6%",
                        "winner": "neutral",
                    },
                ],
            },
            {
                "scene_id": "scene_06",
                "scene_type": "racing_bars",
                "start_frame": 1800,
                "duration_frames": 300,
                "narration_segment": "NVIDIA overtook rivals in AI capex share.",
                "sfx_cue": "whoosh",
                "title": "AI Capex Race",
                "subtitle": "Market Cap ($T)",
                "unit": "T",
                "accent_color": "#00F5D4",
                "items": [
                    {"ticker": "MSFT", "label": "Microsoft", "start_value": 3.1, "end_value": 3.4},
                    {"ticker": "NVDA", "label": "NVIDIA", "start_value": 2.2, "end_value": 4.1, "color": "#00F5D4"},
                ],
            },
            {
                "scene_id": "scene_07",
                "scene_type": "event_timeline",
                "start_frame": 2100,
                "duration_frames": 300,
                "narration_segment": "Every shock hit the curve in sequence.",
                "sfx_cue": "bass_drop",
                "title": "Rate Shock Sequence",
                "accent_color": "#FF4D6D",
                "events": [
                    {"date": "MAR 2024", "headline": "Deepest inversion", "impact_label": "-107 bps", "is_negative": True},
                    {"date": "SEP 2024", "headline": "Fed pivot", "impact_label": "Pivot", "is_negative": False},
                ],
            },
        ],
    }


def test_storyboard_json_and_dict_roundtrip() -> None:
    payload = _sample_storyboard_payload()
    model = VideoStoryboard.model_validate(payload)

    assert model.fps == 30
    assert len(model.scenes) == 7

    # JSON roundtrip using aliases ("from" on EntityFlowEdge)
    raw_json = model.model_dump_json(by_alias=True)
    parsed_json = json.loads(raw_json)
    assert parsed_json["scenes"][3]["edges"][0]["from"] == "rrp"

    roundtripped = VideoStoryboard.model_validate_json(raw_json)
    assert roundtripped == model
    assert roundtripped.model_dump(by_alias=True) == model.model_dump(by_alias=True)


def test_rejects_invalid_accent_color() -> None:
    payload = _sample_storyboard_payload()
    payload["scenes"][0]["accent_color"] = "#123456"
    with pytest.raises(ValidationError):
        VideoStoryboard.model_validate(payload)


def test_rejects_invalid_sfx_cue() -> None:
    payload = _sample_storyboard_payload()
    payload["scenes"][0]["sfx_cue"] = "airhorn"
    with pytest.raises(ValidationError):
        VideoStoryboard.model_validate(payload)


def test_rejects_out_of_bounds_line_chart_index() -> None:
    payload = _sample_storyboard_payload()
    payload["scenes"][1]["highlight_index"] = 99
    with pytest.raises(ValidationError):
        VideoStoryboard.model_validate(payload)


def test_rejects_invalid_word_timestamp_range() -> None:
    payload = _sample_storyboard_payload()
    payload["word_timestamps"][0]["end_ms"] = 10
    payload["word_timestamps"][0]["start_ms"] = 100
    with pytest.raises(ValidationError):
        VideoStoryboard.model_validate(payload)
