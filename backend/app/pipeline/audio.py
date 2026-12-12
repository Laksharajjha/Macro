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
import time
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


_EDGE_FALLBACK_VOICES: tuple[str, ...] = (
    "en-US-AndrewMultilingualNeural",
    "en-US-BrianNeural",
    "en-US-GuyNeural",
)


def _synthesize_edge_tts(full_text: str, raw_mp3_path: Path) -> bool:
    """Synthesize neural TTS MP3 via edge-tts with 3-attempt backoff and voice rotation."""
    candidates: list[str] = []
    for v in [settings.edge_tts_voice, *_EDGE_FALLBACK_VOICES]:
        if v and v not in candidates:
            candidates.append(v)

    for attempt in range(3):
        if attempt > 0:
            backoff_s = 1.0 * (2 ** (attempt - 1))  # 1s, 2s
            logger.info("Retrying edge-tts in %.1fs (attempt %d/3)...", backoff_s, attempt + 1)
            time.sleep(backoff_s)

        voice = candidates[attempt % len(candidates)]
        if raw_mp3_path.exists():
            raw_mp3_path.unlink(missing_ok=True)

        try:
            async def _run(selected_voice: str = voice) -> None:
                communicate = edge_tts.Communicate(
                    full_text,
                    voice=selected_voice,
                    rate=settings.edge_tts_rate,
                )
                await communicate.save(str(raw_mp3_path))

            asyncio.run(_run())
            size = raw_mp3_path.stat().st_size if raw_mp3_path.exists() else 0
            if raw_mp3_path.exists() and size > 1024:
                logger.info("edge-tts succeeded on attempt %d with voice=%s (%d bytes)", attempt + 1, voice, size)
                return True
            logger.warning(
                "edge-tts attempt %d/3 with voice=%s produced invalid/small audio (%d bytes <= 1024)",
                attempt + 1,
                voice,
                size,
            )
        except Exception as exc:
            logger.warning("edge-tts attempt %d/3 failed with voice=%s (%s)", attempt + 1, voice, exc)

    return False


def _synthesize_gtts_fallback(full_text: str, raw_mp3_path: Path) -> bool:
    """Fallback to gTTS if installed and reachable; returns True on valid >1KB MP3."""
    try:
        from gtts import gTTS  # type: ignore[import-not-found]
    except Exception:
        return False

    try:
        tts = gTTS(text=full_text, lang="en")
        tts.save(str(raw_mp3_path))
        return raw_mp3_path.exists() and raw_mp3_path.stat().st_size > 1024
    except Exception as exc:
        logger.warning("gTTS fallback failed: %s", exc)
        return False


def _synthesize_espeak_fallback(full_text: str, raw_wav_path: Path) -> bool:
    """Offline tertiary spoken TTS fallback via espeak-ng CLI."""
    espeak_bin = shutil.which("espeak-ng") or shutil.which("espeak")
    if not espeak_bin:
        return False
    try:
        subprocess.run(
            [espeak_bin, "-s", "165", "-w", str(raw_wav_path), full_text],
            check=True,
            capture_output=True,
            text=True,
        )
        return raw_wav_path.exists() and raw_wav_path.stat().st_size > 1024
    except Exception as exc:
        logger.warning("espeak-ng fallback failed: %s", exc)
        return False


def _measure_mean_volume_db(audio_path: Path) -> float:
    """Measure mean_volume (dB) of an audio file using ffmpeg volumedetect."""
    ffmpeg = _find_ffmpeg()
    env = os.environ.copy()
    ffmpeg_dir = str(Path(ffmpeg).parent)
    existing_dyld = env.get("DYLD_LIBRARY_PATH", "")
    env["DYLD_LIBRARY_PATH"] = f"{ffmpeg_dir}:{existing_dyld}" if existing_dyld else ffmpeg_dir
    proc = subprocess.run(
        [ffmpeg, "-i", str(audio_path), "-af", "volumedetect", "-f", "null", "-"],
        capture_output=True,
        text=True,
        env=env,
    )
    match = re.search(r"mean_volume:\s*(-?\d+(?:\.\d+)?)\s*dB", proc.stderr or "")
    if not match:
        return -91.0
    return float(match.group(1))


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
    loudnorm_cmd = [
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
    try:
        subprocess.run(loudnorm_cmd, check=True, capture_output=True, text=True, env=env)
    except subprocess.CalledProcessError as exc:
        logger.warning(
            "FFmpeg loudnorm failed (exit %s); stderr:\n%s\nRetrying without loudnorm...",
            exc.returncode,
            (exc.stderr or "").strip(),
        )
        fallback_cmd = [
            ffmpeg,
            "-y",
            "-i",
            str(input_audio),
            "-ar",
            "44100",
            "-ac",
            "2",
            "-b:a",
            "192k",
            str(output_mp3),
        ]
        try:
            subprocess.run(fallback_cmd, check=True, capture_output=True, text=True, env=env)
        except subprocess.CalledProcessError as fb_exc:
            logger.error(
                "FFmpeg fallback encode failed (exit %s); stderr:\n%s",
                fb_exc.returncode,
                (fb_exc.stderr or "").strip(),
            )
            raise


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


def normalize_text_for_tts(text: str) -> str:
    """Sanitize and expand shorthands/numbers into natural spoken English for TTS."""
    if not text:
        return ""

    out = re.sub(r"<[^>]+>", " ", text)
    out = re.sub(r"(\*\*|\*|`|_|\^)", "", out)

    # Remove thousands commas inside numeric tokens (e.g. 100,000 -> 100000)
    while re.search(r"\d,\d{3}", out):
        out = re.sub(r"(\d),(\d{3})", r"\1\2", out)

    def _expand_100(num_str: str) -> str:
        return "one hundred" if num_str == "100" else num_str

    # Currency + scale shorthands (must run before generic $)
    out = re.sub(
        r"\$(\d+(?:\.\d+)?)\s*(?:T|tn|trillion)\b",
        lambda m: f"{_expand_100(m.group(1))} trillion dollars",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\$(\d+(?:\.\d+)?)\s*(?:B|bn|billion)\b",
        lambda m: f"{_expand_100(m.group(1))} billion dollars",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\$(\d+(?:\.\d+)?)\s*(?:M|mn|million)\b",
        lambda m: f"{_expand_100(m.group(1))} million dollars",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(
        r"\$(\d+(?:\.\d+)?)\s*(?:K|thousand)\b",
        lambda m: f"{_expand_100(m.group(1))} thousand dollars",
        out,
        flags=re.IGNORECASE,
    )
    out = re.sub(r"\$(\d+(?:\.\d+)?)\b", r"\1 dollars", out)

    # Scale shorthands without currency (100M -> one hundred million, etc.)
    out = re.sub(
        r"\b(\d+(?:\.\d+)?)\s*T\b",
        lambda m: f"{_expand_100(m.group(1))} trillion",
        out,
    )
    out = re.sub(
        r"\b(\d+(?:\.\d+)?)\s*B\b",
        lambda m: f"{_expand_100(m.group(1))} billion",
        out,
    )
    out = re.sub(
        r"\b(\d+(?:\.\d+)?)\s*M\b",
        lambda m: f"{_expand_100(m.group(1))} million",
        out,
    )
    out = re.sub(
        r"\b(\d+(?:\.\d+)?)\s*K\b",
        lambda m: f"{_expand_100(m.group(1))} thousand",
        out,
    )

    # Multipliers, aspect ratios, percentages
    out = re.sub(r"\b(\d+(?:\.\d+)?)\s*[xX]\b", r"\1 times", out)
    out = re.sub(r"\b(\d+):(\d+)\b", r"\1 by \2", out)
    out = re.sub(r"(\d+(?:\.\d+)?)%", lambda m: f"{_expand_100(m.group(1))} percent", out)

    # Ensure "100" / "1000" / "100000" are never misread digit-by-digit ("O O")
    out = re.sub(r"\b100000\b", "one hundred thousand", out)
    out = re.sub(r"\b1000\b", "one thousand", out)
    out = re.sub(r"\b100\b", "one hundred", out)

    return " ".join(out.split()).strip()


def _extract_full_narration(storyboard: VideoStoryboard) -> str:
    """Collect plain-text spoken script across all scenes, recovering from visual props if needed."""
    parts: list[str] = []
    for s in storyboard.scenes:
        text = (s.narration_segment or "").strip()
        if not text:
            phrases = getattr(s, "phrases", None)
            if isinstance(phrases, list) and phrases:
                text = " ".join(str(p).strip() for p in phrases if str(p).strip())
            elif getattr(s, "editorial_text", ""):
                text = str(getattr(s, "editorial_text")).strip()
            elif getattr(s, "bullets", None):
                text = " ".join(str(b).strip() for b in getattr(s, "bullets") if str(b).strip())
            elif getattr(s, "quote_text", ""):
                text = str(getattr(s, "quote_text")).strip()
            elif getattr(s, "headline_text", ""):
                text = str(getattr(s, "headline_text")).strip()
            elif getattr(s, "headline", ""):
                text = str(getattr(s, "headline")).strip()
        clean = re.sub(r"(\*\*|\^|_)", "", text).strip()
        if clean:
            if not s.narration_segment.strip():
                s.narration_segment = clean
            parts.append(clean)

    full_text = " ".join(parts).strip()
    if not full_text:
        fallback = f"{storyboard.title}. {storyboard.description}".strip(". ").strip()
        logger.warning("Storyboard scenes had empty narration_segment; falling back to title/description for TTS.")
        full_text = fallback or "Macro Pulse market brief."
    return full_text


def synthesize_and_align(
    storyboard: VideoStoryboard,
    mock_audio: bool = False,
) -> VideoStoryboard:
    """Generate narration audio, normalize to -14 LUFS, transcribe/align words, and frame-align storyboard."""
    full_text = _extract_full_narration(storyboard)
    tts_text = normalize_text_for_tts(full_text) or full_text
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
            word_timestamps = _synthesize_elevenlabs(tts_text, raw_audio)
            _normalize_to_lufs_mp3(raw_audio, output_mp3)
        else:
            logger.info(
                "Synthesizing narration via edge-tts (%s, rate=%s) for %s",
                settings.edge_tts_voice,
                settings.edge_tts_rate,
                storyboard.video_id,
            )
            raw_audio = tmp_path / "raw_edge.mp3"
            raw_wav = tmp_path / "raw_espeak.wav"
            edge_ok = _synthesize_edge_tts(tts_text, raw_audio)
            if edge_ok and raw_audio.exists() and raw_audio.stat().st_size > 1024:
                logger.info("TTS provider selected: edge-tts succeeded (%d bytes)", raw_audio.stat().st_size)
                _normalize_to_lufs_mp3(raw_audio, output_mp3)
            elif _synthesize_gtts_fallback(tts_text, raw_audio):
                logger.warning("edge-tts failed across retries; fell back to gTTS for %s", storyboard.video_id)
                _normalize_to_lufs_mp3(raw_audio, output_mp3)
            elif _synthesize_espeak_fallback(tts_text, raw_wav):
                logger.warning("edge-tts and gTTS failed; fell back to espeak-ng for %s", storyboard.video_id)
                _normalize_to_lufs_mp3(raw_wav, output_mp3)
            else:
                raise RuntimeError(
                    "All spoken TTS providers (edge-tts, gTTS, espeak-ng) failed; refusing to render silent narration."
                )

            mean_db = _measure_mean_volume_db(output_mp3)
            if mean_db <= -45.0:
                raise RuntimeError(
                    f"Generated narration audio is silent (mean_volume={mean_db:.1f} dB <= -45.0 dB)."
                )
            logger.info("Audio volume verified: mean_volume=%.1f dB; transcribing word timestamps...", mean_db)
            word_timestamps = _transcribe_word_timestamps(output_mp3)

    storyboard.audio_path = f"audio/{storyboard.video_id}.mp3"
    _align_scenes_to_timestamps(storyboard, word_timestamps)
    return storyboard
