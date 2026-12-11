import os
from pathlib import Path

from pydantic import model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent.parent
ROOT_DIR = BASE_DIR.parent

_DEVELOPMENT_SECRET_KEY = "voxa-dev-super-secret-jwt-key-change-in-prod-2026"
_DEVELOPMENT_ADMIN_PASSWORD = "voxa_ctrl_2026"


class Settings(BaseSettings):
    PROJECT_NAME: str = "Que.fm API"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    API_V1_STR: str = "/api/v1"

    SECRET_KEY: str = _DEVELOPMENT_SECRET_KEY
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 30  # 30 days
    CORS_ORIGINS: str = "https://quefm.space,https://www.quefm.space"
    ADMIN_INITIAL_PASSWORD: str = _DEVELOPMENT_ADMIN_PASSWORD

    # SQLite local fallback; PostgreSQL is optional for non-production deployments.
    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'voxa.db').as_posix()}"

    # Optional Redis URL (uses sliding-window in-memory limiter if empty)
    REDIS_URL: str = ""

    # Optional Gemini API key for LLM toxicity/spam scoring (uses smart heuristic classifier if empty)
    GEMINI_API_KEY: str = ""

    # Staging-only Firebase Realtime Database profile shadow; credentials are server-side secrets.
    FIREBASE_PROFILE_SHADOW_ENABLED: bool = False
    FIREBASE_AUTH_BRIDGE_ENABLED: bool = False
    FIREBASE_USER_STORE_ENABLED: bool = False
    FIREBASE_PROJECT_ID: str = ""
    FIREBASE_DATABASE_URL: str = ""
    FIREBASE_SERVICE_ACCOUNT_JSON: str = ""

    # Media uploads directory
    UPLOADS_DIR: Path = BASE_DIR / "uploads"
    MEDIA_STORAGE_PROVIDER: str = "local"
    R2_ACCOUNT_ID: str = ""
    R2_ACCESS_KEY_ID: str = ""
    R2_SECRET_ACCESS_KEY: str = ""
    R2_BUCKET_NAME: str = ""
    R2_PUBLIC_BASE_URL: str = ""
    CLOUDINARY_CLOUD_NAME: str = ""
    CLOUDINARY_API_KEY: str = ""
    CLOUDINARY_API_SECRET: str = ""

    # Rate limits for anonymous question submissions
    ANON_RATE_LIMIT_MAX_REQUESTS: int = 10
    ANON_RATE_LIMIT_WINDOW_SECONDS: int = 60

    model_config = SettingsConfigDict(
        env_file=[str(ROOT_DIR / ".env"), str(BASE_DIR / ".env")],
        env_file_encoding="utf-8",
        extra="ignore",
    )

    @property
    def sync_database_url(self) -> str:
        """Normalized SQLAlchemy URL compatible with built-in sqlite3 or PostgreSQL psycopg."""
        url = self.DATABASE_URL
        if url.startswith("sqlite+aiosqlite://"):
            return url.replace("sqlite+aiosqlite://", "sqlite://", 1)
        if url.startswith("postgresql+asyncpg://"):
            return url.replace("postgresql+asyncpg://", "postgresql+psycopg://", 1)
        return url

    # Free SMTP Email Verification (Gmail App Password or Brevo Free SMTP)
    SMTP_HOST: str = "smtp.gmail.com"
    SMTP_PORT: int = 587
    SMTP_USER: str = ""
    SMTP_PASS: str = ""
    SMTP_FROM_EMAIL: str = ""

    @property
    def cors_origins_list(self) -> list[str]:
        raw = (self.CORS_ORIGINS or "*").strip()
        if raw == "*":
            return ["*"]
        origins = [origin.strip() for origin in raw.split(",") if origin.strip()]
        for extra in ("https://quefm.space", "https://www.quefm.space"):
            if extra not in origins:
                origins.append(extra)
        return origins

    @property
    def r2_endpoint_url(self) -> str:
        return f"https://{self.R2_ACCOUNT_ID}.r2.cloudflarestorage.com"

    @model_validator(mode="after")
    def validate_production_settings(self) -> "Settings":
        if self.MEDIA_STORAGE_PROVIDER not in {"local", "r2", "cloudinary"}:
            raise ValueError("MEDIA_STORAGE_PROVIDER must be 'local', 'r2', or 'cloudinary'.")
        if self.MEDIA_STORAGE_PROVIDER == "cloudinary" and not all(
            (
                self.CLOUDINARY_CLOUD_NAME,
                self.CLOUDINARY_API_KEY,
                self.CLOUDINARY_API_SECRET,
            )
        ):
            raise ValueError(
                "Cloudinary media storage requires CLOUDINARY_CLOUD_NAME, CLOUDINARY_API_KEY, and CLOUDINARY_API_SECRET."
            )
        if self.MEDIA_STORAGE_PROVIDER == "r2" and not all(
            (
                self.R2_ACCOUNT_ID,
                self.R2_ACCESS_KEY_ID,
                self.R2_SECRET_ACCESS_KEY,
                self.R2_BUCKET_NAME,
                self.R2_PUBLIC_BASE_URL,
            )
        ):
            raise ValueError(
                "R2 media storage requires account, access key, secret key, bucket, and public URL."
            )
        if (
            self.MEDIA_STORAGE_PROVIDER == "r2"
            and not self.R2_PUBLIC_BASE_URL.startswith("https://")
        ):
            raise ValueError("R2_PUBLIC_BASE_URL must use HTTPS.")
        if (
            (
                self.FIREBASE_PROFILE_SHADOW_ENABLED
                or self.FIREBASE_AUTH_BRIDGE_ENABLED
            )
            and self.ENVIRONMENT.strip().lower() != "staging"
        ):
            raise ValueError(
                "Firebase staging features can only be enabled in staging."
            )
        if self.FIREBASE_USER_STORE_ENABLED and not (
            self.FIREBASE_PROJECT_ID and self.FIREBASE_DATABASE_URL
        ):
            raise ValueError(
                "Firebase user storage requires FIREBASE_PROJECT_ID and FIREBASE_DATABASE_URL."
            )
        if self.ENVIRONMENT.strip().lower() not in {"production", "prod"}:
            return self

        if not self.FIREBASE_USER_STORE_ENABLED:
            raise ValueError(
                "Production requires FIREBASE_USER_STORE_ENABLED=true."
            )
        if not self.FIREBASE_SERVICE_ACCOUNT_JSON:
            raise ValueError(
                "Production requires FIREBASE_SERVICE_ACCOUNT_JSON."
            )
        if self.MEDIA_STORAGE_PROVIDER not in {"r2", "cloudinary"}:
            raise ValueError(
                "Production requires MEDIA_STORAGE_PROVIDER=r2 or cloudinary."
            )
        if self.SECRET_KEY == _DEVELOPMENT_SECRET_KEY or len(self.SECRET_KEY) < 32:
            raise ValueError(
                "Production requires a unique SECRET_KEY of at least 32 characters"
            )
        if (
            self.ADMIN_INITIAL_PASSWORD in {
                _DEVELOPMENT_ADMIN_PASSWORD,
                "change-me-to-a-strong-password",
            }
            or len(self.ADMIN_INITIAL_PASSWORD) < 8
        ):
            raise ValueError(
                "Production requires ADMIN_INITIAL_PASSWORD of at least 8 characters"
            )
        if not self.cors_origins_list or "*" in self.cors_origins_list:
            raise ValueError(
                "Production requires explicit CORS_ORIGINS; wildcard is not allowed"
            )

        return self


settings = Settings()
try:
    os.makedirs(settings.UPLOADS_DIR, exist_ok=True)
except OSError:
    settings.UPLOADS_DIR = Path("/tmp/voxa_uploads")
    os.makedirs(settings.UPLOADS_DIR, exist_ok=True)
