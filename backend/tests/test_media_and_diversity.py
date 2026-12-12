from __future__ import annotations

import io
import json
from pathlib import Path
from unittest.mock import patch

from PIL import Image

from app.pipeline.analyst import (
    accent_for_genre,
    build_mock_storyboard,
    sanitize_scene_props,
    validate_and_repair_beat_diversity,
)
from app.pipeline.media_resolver import resolve_storyboard_media
from app.pipeline.scout import TopicCandidate, discover_anomalies
from app.schemas.storyboard import (
    EntityFlowNode,
    KineticQuoteCardScene,
    KineticStatHeroScene,
    MediaFrameCardScene,
    NewspaperHighlightScene,
    NodeFlowDiagramScene,
    VideoStoryboard,
)
from app.services import media_fetcher


def _make_jpeg_bytes(width: int = 1800, height: int = 1200) -> bytes:
    img = Image.new("RGB", (width, height), color=(24, 90, 200))
    buf = io.BytesIO()
    img.save(buf, format="JPEG", quality=90)
    return buf.getvalue()


def test_fetch_beat_image_wikimedia_hit_and_resize(tmp_path: Path) -> None:
    raw_bytes = _make_jpeg_bytes(1920, 1080)

    def fake_search_wiki(query: str, headers: dict[str, str]):
        return {
            "url": "https://upload.wikimedia.org/example/asml.jpg",
            "caption": "ASML EUV Machine",
            "credit": "Wikimedia Commons",
        }

    def fake_download(url: str, dest_path: Path, headers: dict[str, str]) -> bool:
        with Image.open(io.BytesIO(raw_bytes)) as img:
            img.thumbnail((1440, 1440), Image.Resampling.LANCZOS)
            img.save(dest_path, format="JPEG", quality=85)
        return True

    with patch.object(media_fetcher, "_search_wikimedia", side_effect=fake_search_wiki), patch.object(
        media_fetcher, "_search_openverse", return_value=None
    ), patch.object(media_fetcher, "_download_and_optimize_jpeg", side_effect=fake_download):
        result = media_fetcher.fetch_beat_image("ASML EUV lithography machine", tmp_path)

    assert result is not None
    saved = Path(result["local_path"])
    assert saved.exists()
    assert saved.suffix == ".jpg"
    assert result["credit"] == "Wikimedia Commons"
    with Image.open(saved) as img:
        assert img.width <= 1440


def test_fetch_beat_image_openverse_fallback_and_none(tmp_path: Path) -> None:
    def fake_openverse(query: str, headers: dict[str, str]):
        return {
            "url": "https://cdn.openverse.org/example/chip.png",
            "caption": "Silicon wafer",
            "credit": "Openverse / CC-BY",
        }

    def fake_download(url: str, dest_path: Path, headers: dict[str, str]) -> bool:
        dest_path.write_bytes(_make_jpeg_bytes(1200, 900))
        return True

    with patch.object(media_fetcher, "_search_wikimedia", return_value=None), patch.object(
        media_fetcher, "_search_openverse", side_effect=fake_openverse
    ), patch.object(media_fetcher, "_download_and_optimize_jpeg", side_effect=fake_download):
        result = media_fetcher.fetch_beat_image("silicon wafer", tmp_path)

    assert result is not None
    assert result["credit"] == "Openverse / CC-BY"

    with patch.object(media_fetcher, "_search_wikimedia", return_value=None), patch.object(
        media_fetcher, "_search_openverse", return_value=None
    ):
        miss = media_fetcher.fetch_beat_image("nonexistent obscure thing", tmp_path)
    assert miss is None


def test_resolve_storyboard_media_falls_back_to_kinetic_quote(tmp_path: Path) -> None:
    sb = VideoStoryboard(
        video_id="vid_media_fallback",
        title="Media Fallback Test",
        description="Test fallback when no image is found.",
        genre="ai_tech",
        accent_color="#2563EB",
        hook_badge="MEDIA TEST",
        total_duration_frames=360,
        audio_path="",
        bgm_path="/sfx/ambient_bed.wav",
        scenes=[
            MediaFrameCardScene(
                scene_id="s1",
                start_frame=0,
                duration_frames=180,
                narration_segment="First scene with missing image.",
                sfx_cue="whoosh",
                transition_type="zoom-in",
                accent_color="#2563EB",
                query="completely missing query",
                headline="THE MISSING IMAGE",
                sublabel="Fallback should trigger cleanly.",
                treatment="editorial_duotone",
            ),
            KineticStatHeroScene(
                scene_id="s2",
                start_frame=180,
                duration_frames=180,
                narration_segment="Second scene stat hero.",
                sfx_cue="bass_drop",
                transition_type="slide-up",
                accent_color="#2563EB",
                headline="GROWTH",
                sublabel="Strong momentum.",
                target_value=42.0,
                prefix="",
                suffix="%",
                delta_badge="+12% YoY",
                trigger_word="growth",
            ),
        ],
    )

    with patch(
        "app.pipeline.media_resolver.fetch_beat_image", return_value=None
    ), patch(
        "app.pipeline.media_resolver._RENDERER_PUBLIC", tmp_path
    ):
        resolved = resolve_storyboard_media(sb, job_id="job_fallback")

    assert isinstance(resolved.scenes[0], KineticQuoteCardScene)
    assert resolved.scenes[0].scene_type == "KineticQuoteCard"
    assert resolved.scenes[1].scene_type == "KineticStatHero"


def test_validate_and_repair_beat_diversity_and_accents() -> None:
    assert accent_for_genre("ai_tech") == "#2563EB"
    assert accent_for_genre("markets") == "#10B981"
    assert accent_for_genre("geopolitics_macro") == "#F59E0B"

    s1 = NewspaperHighlightScene(
        scene_id="s1",
        start_frame=0,
        duration_frames=90,
        narration_segment="One.",
        sfx_cue="whoosh",
        transition_type="zoom-in",
        accent_color="#2563EB",
        source_name="MACRO BRIEF",
        date_label="2026",
        headline_text="AI SPENDING SURGES PAST $200B",
        highlight_phrase="SURGES PAST $200B",
        url_domain="epxlain.com",
    )
    s2 = NewspaperHighlightScene(
        scene_id="s2",
        start_frame=90,
        duration_frames=90,
        narration_segment="Two.",
        sfx_cue="whoosh",
        transition_type="zoom-in",
        accent_color="#2563EB",
        source_name="MACRO BRIEF",
        date_label="2026",
        headline_text="SECOND DUPLICATE HEADLINE",
        highlight_phrase="DUPLICATE",
        url_domain="epxlain.com",
    )
    s3 = NewspaperHighlightScene(
        scene_id="s3",
        start_frame=180,
        duration_frames=90,
        narration_segment="Three.",
        sfx_cue="whoosh",
        transition_type="zoom-in",
        accent_color="#2563EB",
        source_name="MACRO BRIEF",
        date_label="2026",
        headline_text="THIRD DUPLICATE HEADLINE",
        highlight_phrase="THIRD",
        url_domain="epxlain.com",
    )
    s4 = NodeFlowDiagramScene(
        scene_id="s4",
        start_frame=270,
        duration_frames=90,
        narration_segment="Four.",
        sfx_cue="tick",
        transition_type="cross-fade",
        accent_color="#2563EB",
        title="PIPELINE",
        nodes=[
            EntityFlowNode(id="a", label="A", metric="1"),
            EntityFlowNode(id="b", label="B", metric="2"),
            EntityFlowNode(id="c", label="C", metric="3"),
        ],
    )

    sb = VideoStoryboard(
        video_id="div_test",
        title="Diversity Test",
        description="Checks adjacent deduplication.",
        genre="ai_tech",
        accent_color="#2563EB",
        hook_badge="TEST",
        total_duration_frames=360,
        audio_path="",
        bgm_path="/sfx/ambient_bed.wav",
        scenes=[s1, s2, s3, s4],
    )
    repaired = validate_and_repair_beat_diversity(sb)
    types = [sc.scene_type for sc in repaired.scenes]
    for i in range(1, len(types)):
        assert types[i] != types[i - 1]
    assert len(set(types)) >= 4


def test_build_mock_storyboard_visual_variety() -> None:
    candidate = TopicCandidate(
        topic_id="asml_test",
        genre="ai_tech",
        title="ASML EUV Monopoly",
        hook_angle="One Dutch machine controls AI chips",
        statistical_summary="ASML holds 100% of EUV lithography at $180M per unit.",
        anomaly_score=88.0,
        viral_potential_score=91.0,
        primary_metric_value=180.0,
        primary_metric_unit="M",
    )
    sb = build_mock_storyboard(candidate, target_seconds=35, aspect_ratio="9:16")
    assert sb.accent_color == "#2563EB"
    types = [s.scene_type for s in sb.scenes]
    assert len(set(types)) >= 4
    media_indices = [i for i, t in enumerate(types) if t == "MediaFrameCard"]
    assert 2 <= len(media_indices) <= 3
    for a, b in zip(media_indices, media_indices[1:]):
        assert b - a > 1


def test_sample_storyboard_validates_against_schema() -> None:
    sample_path = (
        Path(__file__).resolve().parents[2]
        / "renderer"
        / "public"
        / "sample_storyboard.json"
    )
    data = json.loads(sample_path.read_text(encoding="utf-8"))
    sb = VideoStoryboard.model_validate(data)
    assert sb.fps == 30
    assert len({s.scene_type for s in sb.scenes}) >= 4


def test_gemini_flattened_payload_validates_without_error() -> None:
    """Gemini JSON with KineticStatHero(end_value, no lines) & empty TerminalCodeReveal validates cleanly."""
    raw_gemini_json = json.dumps(
        {
            "video_id": "gemini_flat_001",
            "title": "Why Cloud Capex Just Hit $250B",
            "genre": "ai_tech",
            "total_duration_frames": 360,
            "scenes": [
                {
                    "scene_id": "s1",
                    "visual_type": "KineticStatHero",
                    "start_frame": 0,
                    "duration_frames": 180,
                    "narration": "Hyperscalers committed 250 billion dollars to AI data centers.",
                    "headline": "HYPERSCALER AI CAPEX",
                    "end_value": 250.0,
                    "prefix": "$",
                    "suffix": "B",
                },
                {
                    "scene_id": "s2",
                    "scene_type": "TerminalCodeReveal",
                    "start_frame": 180,
                    "duration_frames": 180,
                    "narration_segment": "Power grids and transformers are now the real bottleneck.",
                    "title": "GRID_BOTTLENECK.SYS",
                },
            ],
        }
    )
    sb = VideoStoryboard.model_validate_json(raw_gemini_json)
    sanitized = [sanitize_scene_props(sc, fallback_title=sb.title) for sc in sb.scenes]
    assert sanitized[0].scene_type == "KineticStatHero"
    assert sanitized[0].target_value == 250.0
    assert sanitized[0].trigger_word != ""
    assert sanitized[1].scene_type == "TerminalCodeReveal"
    assert len(sanitized[1].lines) >= 2


def test_topic_scans_exclude_seen_titles_and_cap_proxies(monkeypatch) -> None:
    """Consecutive scans exclude previously shown titles and cap static market proxies to <=1."""
    ai_pool = [
        TopicCandidate(
            topic_id="ai_news_1",
            genre="ai_tech",
            title="OpenAI Ships Reasoning Model",
            hook_angle="Why this changes inference economics",
            statistical_summary="Live news",
            anomaly_score=60.0,
            viral_potential_score=90.0,
            primary_metric_value=1.0,
            is_market_proxy=False,
        ),
        TopicCandidate(
            topic_id="ai_news_2",
            genre="ai_tech",
            title="Anthropic Cuts Context Latency",
            hook_angle="Sub-second enterprise agents",
            statistical_summary="Live news",
            anomaly_score=55.0,
            viral_potential_score=85.0,
            primary_metric_value=1.0,
            is_market_proxy=False,
        ),
        TopicCandidate(
            topic_id="ai_proxy_nvda",
            genre="ai_tech",
            title="AI Compute Proxy (NVDA)",
            hook_angle="NVDA steady",
            statistical_summary="Proxy",
            anomaly_score=20.0,
            viral_potential_score=58.0,
            primary_metric_value=140.0,
            is_market_proxy=True,
            has_major_daily_move=False,
        ),
        TopicCandidate(
            topic_id="ai_proxy_avgo",
            genre="ai_tech",
            title="Custom Silicon Proxy (AVGO)",
            hook_angle="AVGO steady",
            statistical_summary="Proxy",
            anomaly_score=19.0,
            viral_potential_score=57.0,
            primary_metric_value=180.0,
            is_market_proxy=True,
            has_major_daily_move=False,
        ),
    ]
    monkeypatch.setattr("app.pipeline.scout._scout_ai_tech_stories", lambda: list(ai_pool))

    first_scan = discover_anomalies(max_candidates=4, genre="ai_tech")
    first_titles = [c.title for c in first_scan]
    assert "OpenAI Ships Reasoning Model" in first_titles
    assert sum(1 for c in first_scan if c.is_market_proxy and not c.has_major_daily_move) <= 1

    second_scan = discover_anomalies(max_candidates=4, genre="ai_tech", exclude_titles=first_titles)
    second_titles = [c.title for c in second_scan]
    assert not (set(first_titles) & set(second_titles))


def test_storyboard_sequences_strictly_sequential_and_themes_vary() -> None:
    """Sequences have >=1.5s duration, non-overlapping cumulative start_frame, >=3 full_bleed/word_slam, and varied themes."""
    c1 = TopicCandidate(
        topic_id="topic_alpha_1",
        genre="ai_tech",
        title="Alpha Chip Bottleneck",
        hook_angle="One machine controls AI",
        statistical_summary="Summary 1",
        anomaly_score=70.0,
        viral_potential_score=88.0,
        primary_metric_value=180.0,
        primary_metric_unit="M",
    )
    c2 = TopicCandidate(
        topic_id="topic_beta_2",
        genre="geopolitics_macro",
        title="Suez Chokepoint",
        hook_angle="Shipping lanes reroute",
        statistical_summary="Summary 2",
        anomaly_score=75.0,
        viral_potential_score=90.0,
        primary_metric_value=40.0,
        primary_metric_unit="%",
    )
    c3 = TopicCandidate(
        topic_id="topic_gamma_3",
        genre="business_strategy",
        title="SaaS Margin Compression",
        hook_angle="Seat pricing breaks",
        statistical_summary="Summary 3",
        anomaly_score=65.0,
        viral_potential_score=84.0,
        primary_metric_value=22.0,
        primary_metric_unit="%",
    )

    sbs = [build_mock_storyboard(c, target_seconds=32, aspect_ratio="9:16") for c in (c1, c2, c3)]
    assert len({sb.visual_theme for sb in sbs}) >= 2

    for sb in sbs:
        cursor = 0
        for sc in sb.scenes:
            assert sc.duration_frames >= 45  # >= 1.5s at 30fps
            assert sc.start_frame == cursor
            cursor += sc.duration_frames
        assert sb.total_duration_frames == cursor
        full_bleed_or_slam = sum(
            1 for sc in sb.scenes if sc.layout_mode in ("full_bleed", "word_slam")
        )
        assert full_bleed_or_slam >= 3


def test_audio_rejects_silent_track_when_not_mock_and_gtts_installed(monkeypatch, tmp_path: Path) -> None:
    """audio.py must reject mean_volume <= -45 dB when mock_audio=False, and gTTS must be importable."""
    import gtts  # noqa: F401
    import pytest
    from app.pipeline import audio as audio_mod

    c = TopicCandidate(
        topic_id="silent_check_001",
        genre="ai_tech",
        title="Silent Check",
        hook_angle="Hook",
        statistical_summary="Summary",
        anomaly_score=50.0,
        viral_potential_score=80.0,
        primary_metric_value=10.0,
    )
    sb = build_mock_storyboard(c, target_seconds=20, aspect_ratio="9:16")

    monkeypatch.setattr(audio_mod, "_RENDERER_PUBLIC_AUDIO", tmp_path)
    monkeypatch.setattr(audio_mod, "_synthesize_edge_tts", lambda *_a, **_kw: True)

    def fake_exists_and_size(*args, **kwargs):
        return True

    def fake_norm(_in: Path, out: Path) -> None:
        out.write_bytes(b"ID3" + b"\x00" * 2048)

    # Make raw_edge.mp3 > 1024 bytes via _synthesize_edge_tts
    def fake_edge(_text: str, raw: Path) -> bool:
        raw.write_bytes(b"ID3" + b"\x00" * 2048)
        return True

    monkeypatch.setattr(audio_mod, "_synthesize_edge_tts", fake_edge)
    monkeypatch.setattr(audio_mod, "_normalize_to_lufs_mp3", fake_norm)
    monkeypatch.setattr(audio_mod, "_measure_mean_volume_db", lambda _p: -65.0)

    with pytest.raises(RuntimeError, match="silent"):
        audio_mod.synthesize_and_align(sb, mock_audio=False)


def test_insider_storyboard_fast_pacing_and_schema() -> None:
    """The insider_studio preview storyboard validates and uses 16+ fast 1.8-3.0s beats."""
    path = Path(__file__).resolve().parents[2] / "renderer" / "public" / "insider_storyboard.json"
    sb = VideoStoryboard.model_validate(json.loads(path.read_text(encoding="utf-8")))
    assert sb.visual_theme == "insider_studio"
    assert len(sb.scenes) >= 16
    cursor = 0
    for sc in sb.scenes:
        assert 54 <= sc.duration_frames <= 90
        assert sc.start_frame == cursor
        cursor += sc.duration_frames
    assert sb.total_duration_frames == cursor
    types = {s.scene_type for s in sb.scenes}
    assert {
        "FloatingHeroAnchor",
        "ZoomingScreenPan",
        "SequentialFlowBuild",
        "CornerFramedBulletReveal",
        "MultiIconGridPop",
    } <= types


def test_insider_consecutive_anchor_beats_not_repaired_and_beat_density() -> None:
    """Consecutive insider beats reusing an anchor survive diversity repair; Shorts target 16-24 beats."""
    from app.pipeline.analyst import target_beat_count
    from app.schemas.storyboard import (
        FloatingHeroAnchorScene,
        MedallionItem,
        MultiIconGridPopScene,
        SequentialFlowBuildScene,
        ZoomingScreenPanScene,
    )

    anchor = MedallionItem(label="TSMC", monogram="TSMC", bg_color="#C2410C")
    scenes = [
        FloatingHeroAnchorScene(scene_id="b1", duration_frames=66, narration_segment="TSMC prints the chips", anchor=anchor),
        FloatingHeroAnchorScene(scene_id="b2", duration_frames=66, narration_segment="inside every iPhone", anchor=anchor),
        ZoomingScreenPanScene(scene_id="b3", duration_frames=72, narration_segment="Their filings show it", screen_title="Report"),
        SequentialFlowBuildScene(scene_id="b4", duration_frames=78, narration_segment="Zeiss into TSMC", result_stat="3nm"),
        MultiIconGridPopScene(
            scene_id="b5",
            duration_frames=72,
            narration_segment="Three companies",
            items=[MedallionItem(label="A"), MedallionItem(label="B")],
        ),
    ]
    sb = VideoStoryboard(
        video_id="insider_rules",
        title="Insider Rules",
        genre="ai_tech",
        visual_theme="insider_studio",
        total_duration_frames=354,
        scenes=scenes,
    )
    repaired = validate_and_repair_beat_diversity(sb)
    assert [s.scene_type for s in repaired.scenes[:2]] == ["FloatingHeroAnchor", "FloatingHeroAnchor"]
    assert repaired.scenes[1].start_frame == 66

    for secs in (45, 50, 60):
        assert 16 <= target_beat_count(secs, "9:16") <= 24
