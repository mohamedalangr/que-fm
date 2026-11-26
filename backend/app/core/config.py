import os
from pathlib import Path
from pydantic_settings import BaseSettings, SettingsConfigDict

BASE_DIR = Path(__file__).resolve().parent.parent.parent
ROOT_DIR = BASE_DIR.parent


class Settings(BaseSettings):
    PROJECT_NAME: str = "Voxa API"
    VERSION: str = "1.0.0"
    ENVIRONMENT: str = "development"
    API_V1_STR: str = "/api/v1"

    SECRET_KEY: str = "voxa-dev-super-secret-jwt-key-change-in-prod-2026"
    ACCESS_TOKEN_EXPIRE_MINUTES: int = 60 * 24 * 7  # 7 days

    # Zero-config local SQLite by default; switches seamlessly to PostgreSQL via DATABASE_URL
    DATABASE_URL: str = f"sqlite:///{(BASE_DIR / 'voxa.db').as_posix()}"

    # Optional Redis URL (uses sliding-window in-memory limiter if empty)
    REDIS_URL: str = ""

    # Optional Gemini API key for LLM toxicity/spam scoring (uses smart heuristic classifier if empty)
    GEMINI_API_KEY: str = ""

    # Media uploads directory
    UPLOADS_DIR: Path = BASE_DIR / "uploads"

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


settings = Settings()
os.makedirs(settings.UPLOADS_DIR, exist_ok=True)
