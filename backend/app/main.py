import asyncio
import logging
from contextlib import asynccontextmanager

logger = logging.getLogger(__name__)

from fastapi import FastAPI, Request, status
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import JSONResponse
from fastapi.staticfiles import StaticFiles
from sqlalchemy import select, text
from sqlalchemy.exc import IntegrityError

from app.api.v1 import admin, answers, auth, events, payments, questions, users
from app.core.config import settings
from app.core.database import Base, SessionLocal, engine
from app.core.security import get_password_hash
from app.models import User
from app.services.seed import seed_initial_data
from app.services.firebase_user_store import (
    FirebaseUserConflictError,
    create_user as create_firebase_user,
    delete_user_by_username as delete_firebase_user_by_username,
    get_user_by_username,
    update_admin_user_fields,
)


def _ensure_new_columns() -> None:
    """Safely adds newly introduced columns to existing local SQLite tables without losing data."""
    alter_statements = [
        "ALTER TABLE users ADD COLUMN coins_balance INTEGER NOT NULL DEFAULT 150",
        "ALTER TABLE users ADD COLUMN cover_url TEXT",
        "ALTER TABLE users ADD COLUMN mood_emoji VARCHAR(16) NOT NULL DEFAULT '😂'",
        "ALTER TABLE users ADD COLUMN location VARCHAR(80) DEFAULT 'Cairo • Dubai'",
        "ALTER TABLE users ADD COLUMN website_url VARCHAR(160) DEFAULT 'que.fm'",
        "ALTER TABLE users ADD COLUMN hashtags VARCHAR(160) DEFAULT '#design #music #late_night #quefm'",
        "ALTER TABLE users ADD COLUMN is_online BOOLEAN NOT NULL DEFAULT 1",
        "ALTER TABLE users ADD COLUMN notification_prefs TEXT",
        "ALTER TABLE users ADD COLUMN streak_days INTEGER NOT NULL DEFAULT 3",
        "ALTER TABLE users ADD COLUMN last_streak_date VARCHAR(32)",
        "ALTER TABLE users ADD COLUMN ama_topic VARCHAR(120)",
        "ALTER TABLE users ADD COLUMN is_boosted BOOLEAN NOT NULL DEFAULT 0",
        "ALTER TABLE users ADD COLUMN profile_views INTEGER NOT NULL DEFAULT 42",
        "ALTER TABLE users ADD COLUMN last_daily_claim VARCHAR(32)",
        "ALTER TABLE users ADD COLUMN muted_words TEXT",
        "ALTER TABLE users ADD COLUMN is_admin BOOLEAN NOT NULL DEFAULT 0",
        "ALTER TABLE users ADD COLUMN is_suspended BOOLEAN NOT NULL DEFAULT 0",
        "ALTER TABLE users ADD COLUMN is_verified BOOLEAN NOT NULL DEFAULT 0",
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
    """Idempotently ensures the dedicated platform controller account (@que_admin) exists."""
    with SessionLocal() as db:
        existing = db.execute(select(User).where(User.username == "que_admin")).scalar_one_or_none()
        if not existing:
            ctrl = User(
                username="que_admin",
                display_name="Que.fm Platform Controller",
                email="admin@que.fm",
                password_hash=get_password_hash(settings.ADMIN_INITIAL_PASSWORD),
                bio="Official Platform Administration & Safety Controller",
                avatar_url="https://api.dicebear.com/9.x/glass/svg?seed=que_admin",
                is_admin=True,
                coins_balance=9999,
            )
            db.add(ctrl)
            db.commit()


def _ensure_firebase_admin_controller() -> None:
    """Creates only the first-run Firebase controller account from server secrets."""
    delete_firebase_user_by_username("voxa_admin")
    existing = get_user_by_username("que_admin")
    if existing is not None:
        if not existing.is_admin:
            raise RuntimeError(
                "The reserved Firebase controller username is not an administrator."
            )
        return

    try:
        controller = create_firebase_user(
            username="que_admin",
            display_name="Que.fm Platform Controller",
            email="admin@que.fm",
            password_hash=get_password_hash(settings.ADMIN_INITIAL_PASSWORD),
            bio="Official Platform Administration & Safety Controller",
            active_prompt_deck="general",
            vibe_filter_level="balanced",
        )
    except FirebaseUserConflictError as exc:
        raise RuntimeError(
            "The reserved Firebase controller account could not be created."
        ) from exc
    update_admin_user_fields(
        controller.id,
        {"is_admin": True, "coins_balance": 9999},
    )


def init_db_and_seed() -> None:
    if settings.FIREBASE_USER_STORE_ENABLED:
        _ensure_firebase_admin_controller()
        return

    Base.metadata.create_all(bind=engine)
    _ensure_new_columns()
    if (
        not settings.FIREBASE_USER_STORE_ENABLED
        and settings.ENVIRONMENT.strip().lower() in {"development", "staging"}
    ):
        with SessionLocal() as db:
            seed_initial_data(db)
        _ensure_admin_controller()


try:
    init_db_and_seed()
except Exception as exc:
    print(f"[quefm] Startup init warning: {exc}")


@asynccontextmanager
async def lifespan(app: FastAPI):
    yield


app = FastAPI(
    title=settings.PROJECT_NAME,
    version=settings.VERSION,
    description=(
        "Que.fm — Next-Generation Q&A and Voice-Card Social Platform API. "
        "Includes Zero-Bot Fingerprint Rate-Limiting, Smart Vibe Shield AI Moderation, "
        "Top Questions Wall, Photo & 15s Voice Replies, and Anonymous Chat Threads."
    ),
    lifespan=lifespan,
)

app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.cors_origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


@app.middleware("http")
async def add_security_headers(request: Request, call_next):
    response = await call_next(request)
    response.headers.setdefault("X-Content-Type-Options", "nosniff")
    response.headers.setdefault("X-Frame-Options", "DENY")
    response.headers.setdefault("Referrer-Policy", "strict-origin-when-cross-origin")
    return response


@app.exception_handler(Exception)
async def global_exception_handler(request: Request, exc: Exception):
    logger.exception("Unhandled exception on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=500,
        content={"error": {"code": "INTERNAL_ERROR", "message": "An unexpected server error occurred. Please try again."}},
    )


from fastapi.exceptions import RequestValidationError
from pydantic import ValidationError


@app.exception_handler(RequestValidationError)
async def validation_exception_handler(request: Request, exc: RequestValidationError):
    errors = exc.errors()
    first_error = errors[0] if errors else {}
    field = " -> ".join(str(loc) for loc in first_error.get("loc", []))
    msg = first_error.get("msg", "Validation failed")
    return JSONResponse(
        status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
        content={"error": {"code": "VALIDATION_ERROR", "message": f"{field}: {msg}"}},
    )


@app.exception_handler(IntegrityError)
async def integrity_exception_handler(request: Request, exc: IntegrityError):
    logger.exception("Database integrity error on %s %s", request.method, request.url.path)
    return JSONResponse(
        status_code=status.HTTP_409_CONFLICT,
        content={"error": {"code": "CONFLICT", "message": "Resource conflict - this item already exists or violates a constraint."}},
    )

app.mount("/uploads", StaticFiles(directory=str(settings.UPLOADS_DIR)), name="uploads")

app.include_router(auth.router, prefix=settings.API_V1_STR)
app.include_router(users.router, prefix=settings.API_V1_STR)
app.include_router(questions.router, prefix=settings.API_V1_STR)
app.include_router(answers.router, prefix=settings.API_V1_STR)
app.include_router(events.router, prefix=settings.API_V1_STR)
app.include_router(admin.router, prefix=settings.API_V1_STR)
app.include_router(payments.router, prefix=settings.API_V1_STR)


@app.get("/health", tags=["System"])
async def health_check() -> dict:
    return {
        "status": "ok",
        "service": settings.PROJECT_NAME,
        "version": settings.VERSION,
        "environment": settings.ENVIRONMENT,
        "vibe_shield": "gemini+heuristic" if settings.GEMINI_API_KEY else "heuristic-zero-bot-v1",
    }

# OpenAPI schema override for branded docs URL
@app.get("/docs", include_in_schema=False)
async def custom_docs():
    return RedirectResponse(url="/api/v1/openapi.json")

# ReDoc endpoint
@app.get("/redoc", include_in_schema=False)
async def custom_redoc():
    return RedirectResponse(url="/api/v1/redoc.json")
