import base64
import math
import struct
import uuid
import wave
from pathlib import Path
from typing import Tuple

from app.core.config import settings


def save_base64_audio(data_url_or_b64: str, file_ext: str = "webm") -> str:
    """
    Saves a base64-encoded voice note (from Web MediaRecorder or Expo Audio) to local uploads/
    and returns the public URL path `/uploads/<filename>`.
    """
    raw_b64 = data_url_or_b64
    ext = file_ext.lstrip(".").lower()

    if "," in raw_b64 and raw_b64.startswith("data:"):
        header, raw_b64 = raw_b64.split(",", 1)
        if "audio/wav" in header:
            ext = "wav"
        elif "audio/mp4" in header or "audio/m4a" in header:
            ext = "m4a"
        elif "audio/ogg" in header:
            ext = "ogg"
        elif "audio/webm" in header:
            ext = "webm"

    audio_bytes = base64.b64decode(raw_b64)
    filename = f"voice_{uuid.uuid4().hex[:16]}.{ext}"
    out_path: Path = settings.UPLOADS_DIR / filename
    out_path.write_bytes(audio_bytes)
    return f"/uploads/{filename}"


def save_base64_image(data_url_or_b64: str, file_ext: str = "png") -> str:
    """
    Saves a base64-encoded or Data-URL image (from device file picker) to local uploads/
    and returns the public URL path `/uploads/<filename>`.
    """
    raw_b64 = data_url_or_b64
    ext = file_ext.lstrip(".").lower() or "png"

    if "," in raw_b64 and raw_b64.startswith("data:"):
        header, raw_b64 = raw_b64.split(",", 1)
        if "image/jpeg" in header or "image/jpg" in header:
            ext = "jpg"
        elif "image/webp" in header:
            ext = "webp"
        elif "image/gif" in header:
            ext = "gif"
        elif "image/png" in header:
            ext = "png"

    img_bytes = base64.b64decode(raw_b64)
    filename = f"img_{uuid.uuid4().hex[:16]}.{ext}"
    out_path: Path = settings.UPLOADS_DIR / filename
    out_path.write_bytes(img_bytes)
    return f"/uploads/{filename}"


def generate_demo_voice_wav(filename: str, duration_sec: int = 6, base_freq: float = 220.0) -> Tuple[str, list[float]]:
    """
    Synthesizes a warm, pleasant harmonic chime/voice-cadence WAV file in backend/uploads/
    so the demo feed has real playable audio + realistic waveform peaks out of the box.
    """
    out_path = settings.UPLOADS_DIR / filename
    sample_rate = 22050
    total_samples = sample_rate * duration_sec

    peaks: list[float] = []
    num_bars = 36

    if not out_path.exists():
        with wave.open(str(out_path), "w") as wav_file:
            wav_file.setnchannels(1)
            wav_file.setsampwidth(2)
            wav_file.setframerate(sample_rate)

            from array import array
            two_pi = 2.0 * math.pi
            samples = array(
                "h",
                (
                    int(
                        max(
                            -32767,
                            min(
                                32767,
                                (
                                    0.55 * math.sin(two_pi * base_freq * (i / sample_rate))
                                    + 0.28 * math.sin(two_pi * (base_freq * 1.25) * (i / sample_rate))
                                    + 0.17 * math.sin(two_pi * (base_freq * 1.5) * (i / sample_rate))
                                )
                                * max(
                                    0.05,
                                    (0.45 + 0.45 * math.sin(two_pi * 2.4 * (i / sample_rate)))
                                    * min(1.0, (i / sample_rate) / 0.25, (duration_sec - (i / sample_rate)) / 0.35),
                                )
                                * 14000,
                            ),
                        )
                    )
                    for i in range(total_samples)
                ),
            )
            wav_file.writeframes(samples.tobytes())

    for b in range(num_bars):
        phase = (b / num_bars) * math.pi * 4
        peak = round(0.22 + 0.72 * abs(math.sin(phase) * math.cos(phase * 0.65)), 2)
        peaks.append(peak)

    return f"/uploads/{filename}", peaks
