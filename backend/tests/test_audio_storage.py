import base64

import pytest

from app.core.config import settings
from app.services import audio_storage
from app.services.audio_storage import MediaStorageError


def test_local_uploads_decode_and_write_to_configured_upload_directory(
    monkeypatch: pytest.MonkeyPatch,
    tmp_path,
) -> None:
    monkeypatch.setattr(settings, "MEDIA_STORAGE_PROVIDER", "local")
    monkeypatch.setattr(settings, "UPLOADS_DIR", tmp_path)
    encoded = base64.b64encode(b"\x89PNG\r\n\x1a\n").decode("ascii")

    url = audio_storage.save_base64_image(
        f"data:image/png;base64,{encoded}",
    )

    assert url.startswith("/uploads/img_")
    assert (tmp_path / url.rsplit("/", 1)[-1]).read_bytes() == b"\x89PNG\r\n\x1a\n"


def test_upload_rejects_bad_base64_extensions_and_oversized_content(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "MEDIA_STORAGE_PROVIDER", "local")

    with pytest.raises(ValueError, match="valid base64"):
        audio_storage.save_base64_audio("not valid base64!")
    with pytest.raises(ValueError, match="extension"):
        audio_storage.save_base64_audio("AQID", "../../wav")

    monkeypatch.setattr(audio_storage, "MAX_AUDIO_UPLOAD_BYTES", 2)
    with pytest.raises(ValueError, match="maximum allowed size"):
        audio_storage.save_base64_audio("AQID")


def test_r2_upload_uses_configured_bucket_and_returns_public_url(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls = []

    class FakeR2Client:
        def put_object(self, **_kwargs) -> None:
            calls.append(_kwargs)

    client = FakeR2Client()
    monkeypatch.setattr(settings, "MEDIA_STORAGE_PROVIDER", "r2")
    monkeypatch.setattr(settings, "R2_BUCKET_NAME", "voxa-media")
    monkeypatch.setattr(
        settings,
        "R2_PUBLIC_BASE_URL",
        "https://media.voxa.example/",
    )
    monkeypatch.setattr(audio_storage, "_r2_client", lambda: client)

    url = audio_storage.save_base64_audio(
        "data:audio/wav;base64,UklGRg==",
    )

    assert url.startswith("https://media.voxa.example/voice_")
    assert calls[0]["Bucket"] == "voxa-media"
    assert calls[0]["Body"] == b"RIFF"
    assert calls[0]["ContentType"] == "audio/wav"


def test_r2_errors_are_wrapped_as_storage_errors(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    from botocore.exceptions import BotoCoreError

    class FailedR2Client:
        def put_object(self, **_kwargs) -> None:
            raise BotoCoreError()

    monkeypatch.setattr(settings, "MEDIA_STORAGE_PROVIDER", "r2")
    monkeypatch.setattr(audio_storage, "_r2_client", lambda: FailedR2Client())

    with pytest.raises(MediaStorageError):
        audio_storage.save_base64_audio("AQID")
