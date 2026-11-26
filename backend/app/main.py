import asyncio
from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select, text

from app.api.v1 import admin, answers, auth, events, questions, users
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.core.security import get_password_hash
from app.models import User
from app.services.seed import seed_initial_data


def _ensure_new_columns() -> None:
    """Safely adds newly introduced columns to existing local SQLite tables without losing data."""
    alter_statements = [
        "ALTER TABLE users ADD COLUMN coins_balance INTEGER NOT NULL DEFAULT 150",
        "ALTER TABLE users ADD COLUMN cover_url TEXT",
        "ALTER TABLE users ADD COLUMN mood_emoji VARCHAR(16) NOT NULL DEFAULT '😂'",
        "ALTER TABLE users ADD COLUMN location VARCHAR(80) DEFAULT 'Cairo • Dubai'",
        "ALTER TABLE users ADD COLUMN website_url VARCHAR(160) DEFAULT 'voxa.fm'",
        "ALTER TABLE users ADD COLUMN hashtags VARCHAR(160) DEFAULT '#design #music #late_night #voxa'",
        "ALTER TABLE users ADD COLUMN is_online BOOLEAN NOT NULL DEFAULT 1",
        "ALTER TABLE users ADD COLUMN notification_prefs TEXT",
        "ALTER TABLE users ADD COLUMN streak_days INTEGER NOT NULL DEFAULT 3",
        "ALTER TABLE users ADD COLUMN ama_topic VARCHAR(120)",
        "ALTER TABLE users ADD COLUMN is_boosted BOOLEAN NOT NULL DEFAULT 0",
        "ALTER TABLE users ADD COLUMN profile_views INTEGER NOT NULL DEFAULT 42",
        "ALTER TABLE users ADD COLUMN last_daily_claim VARCHAR(32)",
        "ALTER TABLE users ADD COLUMN muted_words TEXT",
        "ALTER TABLE users ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT 0",
        "ALTER TABLE users ADD COLUMN is_suspended BOOLEAN NOT NULL DEFAULT 0",
        "ALTER TABLE questions ADD COLUMN question_mode VARCHAR(20) NOT NULL DEFAULT 'friend'",
        "ALTER TABLE questions ADD COLUMN poll_option_a VARCHAR(120)",
        "ALTER TABLE questions ADD COLUMN poll_option_b VARCHAR(120)",
        "ALTER TABLE questions ADD COLUMN is_super_ask BOOLEAN NOT NULL DEFAULT 0",
        "ALTER TABLE answers ADD COLUMN photo_url TEXT",
        "ALTER TABLE answers ADD COLUMN poll_votes_a INTEGER NOT NULL DEFAULT 4",
        "ALTER TABLE answers ADD COLUMN poll_votes_b INTEGER NOT NULL DEFAULT 2",
        "ALTER TABLE answers ADD COLUMN is_pinned BOOLEAN NOT NULL DEFAULT 0",
        "ALTER TABLE answers ADD COLUMN is_secret BOOLEAN NOT NULL DEFAULT 0",
        "ALTER TABLE answers ADD COLUMN reactions_json TEXT",
    ]
    with engine.begin() as conn:
        for stmt in alter_statements:
            try:
                conn.execute(text(stmt))
            except Exception:
                pass


def _ensure_admin_controller() -> None:
    """Idempotently ensures the dedicated platform controller account (@voxa_admin) exists."""
    with SessionLocal() as db:
        existing = db.execute(select(User).where(User.username == "voxa_admin")).scalar_one_or_none()
        if not existing:
            ctrl = User(
                username="voxa_admin",
                display_name="Voxa Platform Controller",
                email="admin@voxa.fm",
                password_hash=get_password_hash("voxa_ctrl_2026"),
                bio="Official Platform Administration & Safety Controller",
                avatar_url="https://api.dicebear.com/9.x/glass/svg?seed=voxa_admin",
                is_admin=True,
                coins_balance=9999,
            )
            db.add(ctrl)
            db.commit()


def init_db_and_seed() -> None:
    Base.metadata.create_all(bind=engine)
    _ensure_new_columns()
    with SessionLocal() as db:
        seed_initial_data(db)
    _ensure_admin_controller()


init_db_and_seed()


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description=(
        "Voxa — Next-Generation Q&A and Voice-Card Social Platform API. "
        "Includes Zero-Bot Fingerprint Rate-Limiting, Smart Vibe Shield AI Moderation, "
        "Top Questions Wall, Photo & 15s Voice Replies, and Anonymous Chat Threads."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["*"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

app.mount("/uploads", StaticFiles(directory=str(settings.UPLOADS_DIR)), name="uploads")

app.include_router(auth.router, prefix=settings.API_V1_STR)
app.include_router(users.router, prefix=settings.API_V1_STR)
app.include_router(questions.router, prefix=settings.API_V1_STR)
app.include_router(answers.router, prefix=settings.API_V1_STR)
app.include_router(events.router, prefix=settings.API_V1_STR)
app.include_router(admin.router, prefix=settings.API_V1_STR)


@app.get("/health", tags=["System"])
async def health_check() -> dict:
    return {
        "status": "ok",
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "vibe_shield": "gemini+heuristic" if settings.GEMINI_API_KEY else "heuristic-zero-bot-v1",
        "docs_url": "http://localhost:8000/docs",
    }
