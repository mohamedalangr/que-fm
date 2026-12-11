import uuid
from datetime import datetime, timezone
from typing import Optional

from sqlalchemy import (
    Boolean,
    DateTime,
    Float,
    ForeignKey,
    Index,
    Integer,
    String,
    Text,
    UniqueConstraint,
)
from sqlalchemy.orm import Mapped, mapped_column, relationship

from app.core.database import Base


def utcnow() -> datetime:
    return datetime.now(timezone.utc)


def generate_uuid() -> str:
    return str(uuid.uuid4())


class User(Base):
    __tablename__ = "users"

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    username: Mapped[str] = mapped_column(String(30), unique=True, index=True, nullable=False)
    display_name: Mapped[str] = mapped_column(String(60), nullable=False)
    email: Mapped[str] = mapped_column(String(255), unique=True, index=True, nullable=False)
    password_hash: Mapped[str] = mapped_column(Text, nullable=False)
    bio: Mapped[Optional[str]] = mapped_column(String(160), default="Ask me anything — voice or text replies ✨")
    avatar_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    cover_url: Mapped[Optional[str]] = mapped_column(
        Text,
        default="https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1400&q=80",
        nullable=True,
    )
    mood_emoji: Mapped[str] = mapped_column(String(16), default="😂", nullable=False)
    location: Mapped[Optional[str]] = mapped_column(String(80), default="Cairo • Dubai", nullable=True)
    website_url: Mapped[Optional[str]] = mapped_column(String(160), default="que.fm", nullable=True)
    hashtags: Mapped[Optional[str]] = mapped_column(String(160), default="#design #music #late_night #quefm", nullable=True)
    is_online: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    allow_anonymous: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    vibe_filter_level: Mapped[str] = mapped_column(String(20), default="balanced", nullable=False)  # chill, balanced, strict
    active_prompt_deck: Mapped[str] = mapped_column(String(50), default="general", nullable=False)
    theme_preference: Mapped[str] = mapped_column(String(30), default="midnight", nullable=False)
    coins_balance: Mapped[int] = mapped_column(Integer, default=150, nullable=False)
    streak_days: Mapped[int] = mapped_column(Integer, default=3, nullable=False)
    last_streak_date: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    ama_topic: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    is_boosted: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    profile_views: Mapped[int] = mapped_column(Integer, default=42, nullable=False)
    last_daily_claim: Mapped[Optional[str]] = mapped_column(String(32), nullable=True)
    muted_words: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    is_admin: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_suspended: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_verified: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    notification_prefs: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    received_questions: Mapped[list["Question"]] = relationship(
        "Question",
        back_populates="recipient",
        foreign_keys="Question.recipient_id",
        cascade="all, delete-orphan",
    )
    answers: Mapped[list["Answer"]] = relationship(
        "Answer",
        back_populates="author",
        cascade="all, delete-orphan",
    )


class Question(Base):
    __tablename__ = "questions"
    __table_args__ = (
        Index("ix_questions_recipient_status_created", "recipient_id", "status", "created_at"),
        Index("ix_questions_sender_fingerprint", "sender_fingerprint"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    recipient_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    sender_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    is_anonymous: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    sender_fingerprint: Mapped[Optional[str]] = mapped_column(String(64), index=True, nullable=True)
    sender_hint: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    prompt_tag: Mapped[Optional[str]] = mapped_column(String(50), nullable=True)
    question_mode: Mapped[str] = mapped_column(String(20), default="friend", nullable=False)  # friend, shoutout, versus
    poll_option_a: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    poll_option_b: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    is_super_ask: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    toxicity_score: Mapped[float] = mapped_column(Float, default=0.0, nullable=False)
    vibe_label: Mapped[str] = mapped_column(String(30), default="safe", nullable=False)
    vibe_reason: Mapped[Optional[str]] = mapped_column(String(255), nullable=True)
    status: Mapped[str] = mapped_column(String(20), default="pending", index=True, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    recipient: Mapped["User"] = relationship("User", back_populates="received_questions", foreign_keys=[recipient_id])
    sender: Mapped[Optional["User"]] = relationship("User", foreign_keys=[sender_id])
    answer: Mapped[Optional["Answer"]] = relationship("Answer", back_populates="question", uselist=False, cascade="all, delete-orphan")


class Answer(Base):
    __tablename__ = "answers"
    __table_args__ = (
        Index("ix_answers_author_created", "author_id", "created_at"),
        Index("ix_answers_likes_created", "likes_count", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    question_id: Mapped[str] = mapped_column(String(36), ForeignKey("questions.id", ondelete="CASCADE"), unique=True, index=True, nullable=False)
    author_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    answer_type: Mapped[str] = mapped_column(String(20), nullable=False)  # text, voice, hybrid, photo
    text_body: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    photo_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    audio_url: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    audio_duration_sec: Mapped[Optional[int]] = mapped_column(Integer, nullable=True)
    waveform_peaks: Mapped[Optional[str]] = mapped_column(Text, nullable=True)
    track_title: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    track_artist: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    card_theme: Mapped[str] = mapped_column(String(30), default="midnight", nullable=False)
    likes_count: Mapped[int] = mapped_column(Integer, default=0, nullable=False)
    is_pinned: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    is_secret: Mapped[bool] = mapped_column(Boolean, default=False, nullable=False)
    reactions_json: Mapped[Optional[str]] = mapped_column(Text, default='{"heart":0,"laugh":0,"fire":0,"wow":0}', nullable=True)
    poll_votes_a: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    poll_votes_b: Mapped[int] = mapped_column(Integer, default=1, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    question: Mapped["Question"] = relationship("Question", back_populates="answer")
    author: Mapped["User"] = relationship("User", back_populates="answers")
    comments: Mapped[list["AnswerComment"]] = relationship(
        "AnswerComment",
        back_populates="answer",
        cascade="all, delete-orphan",
        order_by="AnswerComment.created_at.asc()",
    )


class AnswerComment(Base):
    __tablename__ = "answer_comments"
    __table_args__ = (
        Index("ix_answer_comments_answer_created", "answer_id", "created_at"),
    )

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    answer_id: Mapped[str] = mapped_column(String(36), ForeignKey("answers.id", ondelete="CASCADE"), index=True, nullable=False)
    sender_id: Mapped[Optional[str]] = mapped_column(String(36), ForeignKey("users.id", ondelete="SET NULL"), nullable=True)
    is_anonymous: Mapped[bool] = mapped_column(Boolean, default=True, nullable=False)
    author_label: Mapped[str] = mapped_column(String(60), default="Anonymous", nullable=False)
    body: Mapped[str] = mapped_column(Text, nullable=False)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)

    answer: Mapped["Answer"] = relationship("Answer", back_populates="comments")


class Follow(Base):
    __tablename__ = "follows"

    follower_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    following_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class Bookmark(Base):
    __tablename__ = "bookmarks"

    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), primary_key=True)
    answer_id: Mapped[str] = mapped_column(String(36), ForeignKey("answers.id", ondelete="CASCADE"), primary_key=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)


class BlockedFingerprint(Base):
    __tablename__ = "blocked_fingerprints"
    __table_args__ = (UniqueConstraint("user_id", "fingerprint", name="uq_user_fingerprint"),)

    id: Mapped[str] = mapped_column(String(36), primary_key=True, default=generate_uuid)
    user_id: Mapped[str] = mapped_column(String(36), ForeignKey("users.id", ondelete="CASCADE"), index=True, nullable=False)
    fingerprint: Mapped[str] = mapped_column(String(64), index=True, nullable=False)
    reason: Mapped[Optional[str]] = mapped_column(String(120), nullable=True)
    created_at: Mapped[datetime] = mapped_column(DateTime(timezone=True), default=utcnow, nullable=False)
