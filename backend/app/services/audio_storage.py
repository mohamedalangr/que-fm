import base64
import binascii
import hashlib
import math
import time
import uuid
import wave
from functools import lru_cache
from pathlib import Path
from typing import Tuple

import boto3
import httpx
from botocore.client import BaseClient
from botocore.exceptions import BotoCoreError, ClientError

from app.core.config import settings

MAX_AUDIO_UPLOAD_BYTES = 10 * 1024 * 1024
MAX_IMAGE_UPLOAD_BYTES = 10 * 1024 * 1024
_AUDIO_TYPES = {
    "webm": "audio/webm",
    "wav": "audio/wav",
    "m4a": "audio/mp4",
    "mp4": "audio/mp4",
    "ogg": "audio/ogg",
    "mp3": "audio/mpeg",
}
_IMAGE_TYPES = {
    "png": "image/png",
    "jpg": "image/jpeg",
    "jpeg": "image/jpeg",
    "webp": "image/webp",
    "gif": "image/gif",
}


class MediaStorageError(RuntimeError):
    pass


@lru_cache(maxsize=1)
def _r2_client() -> BaseClient:
    return boto3.client(
        "s3",
        endpoint_url=settings.r2_endpoint_url,
        region_name="auto",
        aws_access_key_id=settings.R2_ACCESS_KEY_ID,
        aws_secret_access_key=settings.R2_SECRET_ACCESS_KEY,
    )


def _decode_media_payload(
    data_url_or_b64: str,
    file_ext: str,
    allowed_types: dict[str, str],
    max_bytes: int,
) -> tuple[bytes, str, str]:
    encoded = data_url_or_b64
    ext = file_ext.lstrip(".").lower()
    if encoded.startswith("data:"):
        header, separator, encoded = encoded.partition(",")
        if not separator or ";base64" not in header.lower():
            raise ValueError("Media data URL must contain base64-encoded content.")
        media_type = header[5:].split(";", 1)[0].lower()
        matching_ext = next(
            (candidate for candidate, mime in allowed_types.items() if mime == media_type),
            None,
        )
        if matching_ext is None:
            raise ValueError("Unsupported media content type.")
        ext = matching_ext

    media_type = allowed_types.get(ext)
    if not media_type:
        raise ValueError("Unsupported media file extension.")
    if len(encoded) > 4 * ((max_bytes + 2) // 3):
        raise ValueError("Media upload exceeds the maximum allowed size.")
    try:
        media_bytes = base64.b64decode(encoded, validate=True)
    except (binascii.Error, UnicodeEncodeError) as exc:
        raise ValueError("Media payload is not valid base64.") from exc
    if not media_bytes:
        raise ValueError("Media payload must not be empty.")
    if len(media_bytes) > max_bytes:
        raise ValueError("Media upload exceeds the maximum allowed size.")
    return media_bytes, ext, media_type


def _store_media(filename: str, media_bytes: bytes, content_type: str) -> str:
    if settings.MEDIA_STORAGE_PROVIDER == "cloudinary":
        resource_type = "video" if content_type.startswith("audio/") else "image"
        timestamp = str(int(time.time()))
        folder = "voxa"
        to_sign = f"folder={folder}&timestamp={timestamp}{settings.CLOUDINARY_API_SECRET}"
        signature = hashlib.sha1(to_sign.encode("utf-8")).hexdigest()
        upload_url = f"https://api.cloudinary.com/v1_1/{settings.CLOUDINARY_CLOUD_NAME}/{resource_type}/upload"
        try:
            resp = httpx.post(
                upload_url,
                data={
                    "api_key": settings.CLOUDINARY_API_KEY,
                    "timestamp": timestamp,
                    "folder": folder,
                    "signature": signature,
                },
                files={"file": (filename, media_bytes, content_type)},
                timeout=30.0,
            )
            resp.raise_for_status()
            secure_url = resp.json().get("secure_url")
            if not secure_url:
                raise MediaStorageError("Cloudinary did not return a secure_url.")
            return str(secure_url)
        except Exception as exc:
            raise MediaStorageError(f"Could not store media in Cloudinary: {exc}") from exc

    if settings.MEDIA_STORAGE_PROVIDER == "r2":
        try:
            _r2_client().put_object(
                Bucket=settings.R2_BUCKET_NAME,
                Key=filename,
                Body=media_bytes,
                ContentType=content_type,
            )
        except (BotoCoreError, ClientError) as exc:
            raise MediaStorageError("Could not store media in Cloudflare R2.") from exc
        return f"{settings.R2_PUBLIC_BASE_URL.rstrip('/')}/{filename}"

    out_path: Path = settings.UPLOADS_DIR / filename
    out_path.write_bytes(media_bytes)
    return f"/uploads/{filename}"


def save_base64_audio(data_url_or_b64: str, file_ext: str = "webm") -> str:
    audio_bytes, ext, content_type = _decode_media_payload(
        data_url_or_b64,
        file_ext,
        _AUDIO_TYPES,
        MAX_AUDIO_UPLOAD_BYTES,
    )
    filename = f"voice_{uuid.uuid4().hex[:16]}.{ext}"
    return _store_media(filename, audio_bytes, content_type)


def save_base64_image(data_url_or_b64: str, file_ext: str = "png") -> str:
    image_bytes, ext, content_type = _decode_media_payload(
        data_url_or_b64,
        file_ext,
        _IMAGE_TYPES,
        MAX_IMAGE_UPLOAD_BYTES,
    )
    filename = f"img_{uuid.uuid4().hex[:16]}.{ext}"
    return _store_media(filename, image_bytes, content_type)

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
