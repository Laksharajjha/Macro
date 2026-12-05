"""Voice synthesis (edge-tts / ElevenLabs / mock), faster-whisper word alignment, and -14 LUFS normalization."""

from __future__ import annotations

import asyncio
import base64
import glob
import logging
import os
import re
import shutil
import subprocess
import tempfile
import wave
from pathlib import Path

import edge_tts
import httpx
import numpy as np
from faster_whisper import WhisperModel

from app.core.config import settings
from app.schemas.storyboard import VideoStoryboard, WordTimestamp

logger = logging.getLogger(__name__)

_REPO_ROOT = Path(__file__).resolve().parents[3]
_RENDERER_PUBLIC_AUDIO = _REPO_ROOT / "renderer" / "public" / "audio"
_WHISPER_MODEL: WhisperModel | None = None


def _get_whisper_model() -> WhisperModel:
    """Lazily initialize and cache the faster-whisper tiny.en CPU int8 model."""
    global _WHISPER_MODEL
    if _WHISPER_MODEL is None:
        logger.info("Loading faster-whisper model (tiny.en, cpu, int8)...")
        _WHISPER_MODEL = WhisperModel("tiny.en", device="cpu", compute_type="int8")
    return _WHISPER_MODEL


def _find_ffmpeg() -> str:
    """Locate system ffmpeg or Remotion's bundled compositor ffmpeg binary."""
    system_ffmpeg = shutil.which("ffmpeg")
    if system_ffmpeg:
        return system_ffmpeg

    pattern = str(
        _REPO_ROOT
        / "renderer"
        / "node_modules"
        / "@remotion"
        / "compositor-*"
        / "ffmpeg"
    )
    matches = glob.glob(pattern)
    if matches:
        return matches[0]

    raise FileNotFoundError(
        "ffmpeg binary not found on PATH or in renderer/node_modules/@remotion/compositor-*"
    )


def _char_alignment_to_words(
    characters: list[str],
    start_times_s: list[float],
    end_times_s: list[float],
) -> list[WordTimestamp]:
    """Group ElevenLabs character-level alignments into WordTimestamp objects."""
    words: list[WordTimestamp] = []
    buf: list[str] = []
    word_start_s: float | None = None
    word_end_s: float | None = None

    for ch, s_t, e_t in zip(characters, start_times_s, end_times_s):
        if ch.isspace():
            if buf and word_start_s is not None and word_end_s is not None:
                start_ms = max(0, int(round(word_start_s * 1000)))
                end_ms = max(start_ms, int(round(word_end_s * 1000)))
                words.append(WordTimestamp(word="".join(buf), start_ms=start_ms, end_ms=end_ms))
                buf = []
                word_start_s = None
                word_end_s = None
        else:
            if word_start_s is None:
                word_start_s = s_t
            word_end_s = e_t
            buf.append(ch)

    if buf and word_start_s is not None and word_end_s is not None:
        start_ms = max(0, int(round(word_start_s * 1000)))
        end_ms = max(start_ms, int(round(word_end_s * 1000)))
        words.append(WordTimestamp(word="".join(buf), start_ms=start_ms, end_ms=end_ms))

    return words


def _synthesize_edge_tts(full_text: str, raw_mp3_path: Path) -> None:
    """Synthesize neural TTS MP3 via edge-tts at $0 cost with automatic voice fallback."""
    candidates = []
    for v in [
        settings.edge_tts_voice,
        "en-US-AndrewNeural",
        "en-US-GuyNeural",
        "en-US-ChristopherNeural",
    ]:
        if v and v not in candidates:
            candidates.append(v)

    last_exc: Exception | None = None
    for voice in candidates:
        try:
            async def _run(selected_voice: str = voice) -> None:
                communicate = edge_tts.Communicate(
                    full_text,
                    voice=selected_voice,
                    rate=settings.edge_tts_rate,
                )
                await communicate.save(str(raw_mp3_path))

            asyncio.run(_run())
            if raw_mp3_path.exists() and raw_mp3_path.stat().st_size > 0:
                logger.info("edge-tts succeeded with voice=%s", voice)
                return
        except Exception as exc:
            logger.warning("edge-tts failed with voice=%s (%s); trying fallback...", voice, exc)
            last_exc = exc

    if last_exc:
        raise last_exc


def _decode_audio_to_16k_float32(audio_path: Path) -> np.ndarray:
    """Decode any audio file to 16kHz mono float32 numpy array via FFmpeg WAV."""
    ffmpeg = _find_ffmpeg()
    env = os.environ.copy()
    ffmpeg_dir = str(Path(ffmpeg).parent)
    existing_dyld = env.get("DYLD_LIBRARY_PATH", "")
    env["DYLD_LIBRARY_PATH"] = f"{ffmpeg_dir}:{existing_dyld}" if existing_dyld else ffmpeg_dir
    with tempfile.NamedTemporaryFile(suffix=".wav", delete=True) as tmp_wav:
        cmd = [
            ffmpeg,
            "-y",
            "-i",
            str(audio_path),
            "-ar",
            "16000",
            "-ac",
            "1",
            "-c:a",
            "pcm_s16le",
            tmp_wav.name,
        ]
        subprocess.run(cmd, check=True, capture_output=True, env=env)
        with wave.open(tmp_wav.name, "rb") as wf:
            raw_pcm = wf.readframes(wf.getnframes())
    return np.frombuffer(raw_pcm, dtype=np.int16).astype(np.float32) / 32768.0


def _transcribe_word_timestamps(audio_path: Path) -> list[WordTimestamp]:
    """Extract word-level timestamps from audio using faster-whisper tiny.en."""
    model = _get_whisper_model()
    audio_np = _decode_audio_to_16k_float32(audio_path)
    segments, _info = model.transcribe(audio_np, word_timestamps=True)
    words: list[WordTimestamp] = []
    for segment in segments:
        for w in segment.words or []:
            token = w.word.strip()
            if not token:
                continue
            start_ms = max(0, int(round(w.start * 1000)))
            end_ms = max(start_ms, int(round(w.end * 1000)))
            words.append(WordTimestamp(word=token, start_ms=start_ms, end_ms=end_ms))
    return words


def _synthesize_elevenlabs(full_text: str, raw_mp3_path: Path) -> list[WordTimestamp]:
    """Call ElevenLabs /with-timestamps API and write raw MP3 + return WordTimestamps."""
    voice_id = settings.elevenlabs_voice_id
    url = f"https://api.elevenlabs.io/v1/text-to-speech/{voice_id}/with-timestamps"
    headers = {
        "xi-api-key": settings.elevenlabs_api_key,
        "Content-Type": "application/json",
    }
    payload = {
        "text": full_text,
        "model_id": "eleven_multilingual_v2",
        "voice_settings": {"stability": 0.48, "similarity_boost": 0.78},
    }

    with httpx.Client(timeout=90.0) as client:
        resp = client.post(url, headers=headers, json=payload)
        resp.raise_for_status()
        data = resp.json()

    audio_b64 = data["audio_base64"]
    raw_mp3_path.write_bytes(base64.b64decode(audio_b64))

    alignment = data.get("alignment") or {}
    return _char_alignment_to_words(
        alignment.get("characters", []),
        alignment.get("character_start_times_seconds", []),
        alignment.get("character_end_times_seconds", []),
    )


def _synthesize_mock_audio(
    storyboard: VideoStoryboard,
    raw_wav_path: Path,
) -> list[WordTimestamp]:
    """Generate local silent WAV + proportional WordTimestamps for offline testing."""
    full_text = " ".join(
        s.narration_segment.strip() for s in storyboard.scenes if s.narration_segment.strip()
    )
    words_raw = full_text.split()
    duration_ms = max(1000, int(round((storyboard.total_duration_frames / storyboard.fps) * 1000)))
    sample_rate = 44100
    n_frames = int(sample_rate * (duration_ms / 1000.0))
    with wave.open(str(raw_wav_path), "wb") as wf:
        wf.setnchannels(1)
        wf.setsampwidth(2)
        wf.setframerate(sample_rate)
        wf.writeframes(b"\x00\x00" * n_frames)

    if not words_raw:
        return []

    usable_start = min(150, duration_ms // 10)
    usable_end = max(usable_start + 200, duration_ms - 150)
    usable_span = usable_end - usable_start
    weights = [max(2, len(w)) for w in words_raw]
    total_weight = sum(weights)

    timestamps: list[WordTimestamp] = []
    cursor = float(usable_start)
    for w, wt in zip(words_raw, weights):
        word_dur = (wt / total_weight) * usable_span
        start_ms = int(round(cursor))
        end_ms = max(start_ms + 40, int(round(cursor + word_dur * 0.88)))
        end_ms = min(duration_ms, end_ms)
        timestamps.append(WordTimestamp(word=w, start_ms=start_ms, end_ms=end_ms))
        cursor += word_dur

    return timestamps


def _normalize_to_lufs_mp3(input_audio: Path, output_mp3: Path) -> None:
    """Normalize audio loudness to -14 LUFS and encode as 192kbps MP3 via FFmpeg."""
    ffmpeg = _find_ffmpeg()
    output_mp3.parent.mkdir(parents=True, exist_ok=True)
    env = os.environ.copy()
    ffmpeg_dir = str(Path(ffmpeg).parent)
    existing_dyld = env.get("DYLD_LIBRARY_PATH", "")
    env["DYLD_LIBRARY_PATH"] = f"{ffmpeg_dir}:{existing_dyld}" if existing_dyld else ffmpeg_dir
    cmd = [
        ffmpeg,
        "-y",
        "-i",
        str(input_audio),
        "-af",
        "loudnorm=I=-14:TP=-1.5:LRA=11",
        "-ar",
        "44100",
        "-ac",
        "2",
        "-b:a",
        "192k",
        str(output_mp3),
    ]
    subprocess.run(cmd, check=True, capture_output=True, env=env)


def _norm_token(tok: str) -> str:
    return re.sub(r"[^a-z0-9]", "", tok.lower())


def _align_scenes_to_timestamps(
    storyboard: VideoStoryboard,
    word_timestamps: list[WordTimestamp],
) -> None:
    """Update each scene's start_frame and duration_frames to lock onto spoken timestamps."""
    if not word_timestamps or not storyboard.scenes:
        return

    fps = storyboard.fps
    seg_lengths = [max(1, len(s.narration_segment.strip().split())) for s in storyboard.scenes]
    total_script_words = sum(seg_lengths) or 1
    total_spoken_words = len(word_timestamps)

    scene_start_frames: list[int] = [0]
    cum_script_words = seg_lengths[0]

    for i in range(1, len(storyboard.scenes)):
        expected_idx = min(
            total_spoken_words - 1,
            max(1, int(round((cum_script_words / total_script_words) * total_spoken_words))),
        )
        first_tok = _norm_token(storyboard.scenes[i].narration_segment.strip().split()[0])
        matched_idx = expected_idx
        if first_tok:
            lo = max(1, expected_idx - 6)
            hi = min(total_spoken_words - 1, expected_idx + 6)
            for j in range(lo, hi + 1):
                wt_tok = _norm_token(word_timestamps[j].word)
                if wt_tok == first_tok or (len(first_tok) >= 4 and wt_tok.startswith(first_tok[:4])):
                    matched_idx = j
                    break

        start_ms = word_timestamps[matched_idx].start_ms
        start_frame = max(scene_start_frames[-1] + 1, int(round((start_ms / 1000.0) * fps)))
        scene_start_frames.append(start_frame)
        cum_script_words += seg_lengths[i]

    last_end_ms = word_timestamps[-1].end_ms + 350
    total_frames = max(
        scene_start_frames[-1] + 60,
        int(round((last_end_ms / 1000.0) * fps)),
    )

    for i, scene in enumerate(storyboard.scenes):
        scene.start_frame = scene_start_frames[i]
        next_start = scene_start_frames[i + 1] if i + 1 < len(scene_start_frames) else total_frames
        scene.duration_frames = max(1, next_start - scene.start_frame)

    storyboard.total_duration_frames = total_frames
    storyboard.word_timestamps = word_timestamps


def synthesize_and_align(
    storyboard: VideoStoryboard,
    mock_audio: bool = False,
) -> VideoStoryboard:
    """Generate narration audio, normalize to -14 LUFS, transcribe/align words, and frame-align storyboard."""
    full_text = " ".join(
        s.narration_segment.strip() for s in storyboard.scenes if s.narration_segment.strip()
    )
    output_mp3 = _RENDERER_PUBLIC_AUDIO / f"{storyboard.video_id}.mp3"

    provider = "mock" if mock_audio else settings.tts_provider.lower()
    if provider == "elevenlabs" and not settings.elevenlabs_api_key:
        logger.warning("TTS_PROVIDER=elevenlabs but ELEVENLABS_API_KEY is empty; falling back to edge-tts.")
        provider = "edge"

    with tempfile.TemporaryDirectory() as tmpdir:
        tmp_path = Path(tmpdir)
        if provider == "mock":
            logger.info("Using mock silent audio for %s", storyboard.video_id)
            raw_audio = tmp_path / "raw.wav"
            word_timestamps = _synthesize_mock_audio(storyboard, raw_audio)
            _normalize_to_lufs_mp3(raw_audio, output_mp3)
        elif provider == "elevenlabs":
            logger.info("Synthesizing narration via ElevenLabs /with-timestamps for %s", storyboard.video_id)
            raw_audio = tmp_path / "raw.mp3"
            word_timestamps = _synthesize_elevenlabs(full_text, raw_audio)
            _normalize_to_lufs_mp3(raw_audio, output_mp3)
        else:
            logger.info(
                "Synthesizing narration via edge-tts (%s, rate=%s) for %s",
                settings.edge_tts_voice,
                settings.edge_tts_rate,
                storyboard.video_id,
            )
            raw_audio = tmp_path / "raw_edge.mp3"
            _synthesize_edge_tts(full_text, raw_audio)
            _normalize_to_lufs_mp3(raw_audio, output_mp3)
            logger.info("Transcribing normalized audio with faster-whisper for exact word timestamps...")
            word_timestamps = _transcribe_word_timestamps(output_mp3)

    storyboard.audio_path = f"audio/{storyboard.video_id}.mp3"
    _align_scenes_to_timestamps(storyboard, word_timestamps)
    return storyboard
