import json
import re
from datetime import datetime, timezone
from typing import Any, Optional

from fastapi import Depends, HTTPException, status
from fastapi.security import HTTPAuthorizationCredentials, HTTPBearer
from firebase_admin.exceptions import FirebaseError
from sqlalchemy import func, select
from sqlalchemy.orm import Session

from app.core.database import get_db
from app.core.config import settings
from app.core.security import decode_access_token
from app.models import Answer, Bookmark, Follow, Question, User
from app.schemas import AnswerCommentItem, QACardItem, SenderPreview, UserPublicProfile
from app.services.firebase_user_store import FirebaseUser
from app.services.firebase_admin_app import FirebaseAdminConfigurationError
from app.services.firebase_user_store import get_user_by_id, is_following
from app.services.firebase_answer_store import is_bookmarked

bearer_scheme = HTTPBearer(auto_error=False)

DEFAULT_NOTIFICATION_PREFS: dict[str, bool] = {
    "push_personal_question": True,
    "push_question": True,
    "push_answer": True,
    "push_like": True,
    "push_poll_vote": True,
    "push_reward": True,
    "push_mention": True,
    "push_follower": True,
    "push_friend_poll": True,
    "email_personal_question": True,
    "email_question": False,
}


def extract_versus_options(question: Question) -> tuple[Optional[str], Optional[str]]:
    """Extracts Option A and Option B for Versus polls from explicit columns or 'A vs B' body text."""
    opt_a = getattr(question, "poll_option_a", None)
    opt_b = getattr(question, "poll_option_b", None)
    if opt_a and opt_b:
        return opt_a, opt_b

    q_mode = getattr(question, "question_mode", "friend") or "friend"
    body = question.body or ""
    match = re.split(r"\s+vs\.?\s+", body, maxsplit=1, flags=re.IGNORECASE)
    if len(match) == 2 and (q_mode == "versus" or " vs " in body.lower()):
        left = match[0].split(":")[-1].strip(" ?\"'")[:45]
        right = re.split(r"[\—\-\?\!]", match[1])[0].strip(" ?\"'")[:45]
        if left and right:
            return left, right

    if q_mode == "versus":
        return "Option A 🔥", "Option B ⚡"
    return None, None


async def get_optional_current_user(
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(bearer_scheme),
    db: Session = Depends(get_db),
) -> Optional[User | FirebaseUser]:
    if not credentials or not credentials.credentials:
        return None
    payload = decode_access_token(credentials.credentials)
    if not payload or "sub" not in payload:
        return None
    user_id = str(payload["sub"])
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            return get_user_by_id(user_id)
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is temporarily unavailable.",
            ) from exc
    return db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()


async def get_current_user(
    user: Optional[User | FirebaseUser] = Depends(get_optional_current_user),
) -> User | FirebaseUser:
    if not user:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication required. Please log in.",
        )
    if bool(getattr(user, "is_suspended", False)):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been suspended by platform administration.",
        )
    return user


async def require_admin(
    current_user: User | FirebaseUser = Depends(get_current_user),
) -> User | FirebaseUser:
    if not bool(getattr(current_user, "is_admin", False)):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Platform Administrator privileges required.",
        )
    return current_user


def build_user_public_profile(
    db: Session,
    user: User,
    viewer_id: Optional[str] = None,
) -> UserPublicProfile:
    answered_count = (
        db.execute(select(func.count(Answer.id)).where(Answer.author_id == user.id)).scalar() or 0
    )
    total_likes_count = (
        db.execute(select(func.coalesce(func.sum(Answer.likes_count), 0)).where(Answer.author_id == user.id)).scalar()
        or 0
    )
    voice_answers_count = (
        db.execute(
            select(func.count(Answer.id)).where(Answer.author_id == user.id, Answer.audio_url.is_not(None))
        ).scalar()
        or 0
    )
    followers_count = (
        db.execute(select(func.count(Follow.follower_id)).where(Follow.following_id == user.id)).scalar() or 0
    )
    following_count = (
        db.execute(select(func.count(Follow.following_id)).where(Follow.follower_id == user.id)).scalar() or 0
    )
    pending_inbox_count = (
        db.execute(
            select(func.count(Question.id)).where(
                Question.recipient_id == user.id,
                Question.status == "pending",
            )
        ).scalar()
        or 0
    )

    is_followed_by_me = False
    if viewer_id and viewer_id != user.id:
        is_followed_by_me = (
            db.execute(
                select(Follow).where(
                    Follow.follower_id == viewer_id,
                    Follow.following_id == user.id,
                )
            ).scalar_one_or_none()
            is not None
        )

    prefs = dict(DEFAULT_NOTIFICATION_PREFS)
    raw_prefs = getattr(user, "notification_prefs", None)
    if raw_prefs:
        try:
            loaded = json.loads(raw_prefs)
            if isinstance(loaded, dict):
                prefs.update({str(k): bool(v) for k, v in loaded.items()})
        except Exception:
            pass

    streak = int(getattr(user, "streak_days", 3) or 3)
    ama_topic = getattr(user, "ama_topic", None)
    if not ama_topic and user.username == "layla":
        ama_topic = "🌙 Late Night Design & Music AMA — Ask anything!"

    is_boosted = bool(getattr(user, "is_boosted", False))
    profile_views = int(getattr(user, "profile_views", 42) or 42)
    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    last_claim = getattr(user, "last_daily_claim", None)
    daily_claim_available = last_claim != today_str

    # Compute Collectible Achievement Badges based on real creator milestones
    badges: list[str] = ["🛡️ Zero-Bot Verified"]
    if int(voice_answers_count) >= 1:
        badges.append("🎙️ Voice Pioneer")
    if streak >= 3:
        badges.append(f"🔥 {streak}d Streak")
    if int(total_likes_count) >= 50:
        badges.append("❤️ Crowd Favorite")
    if is_boosted:
        badges.append("⚡ Wall VIP Boost")

    effective_online = bool(user.is_online)
    parsed_last_active: Optional[datetime] = None
    if getattr(user, "last_active_at", None):
        try:
            parsed_last_active = datetime.fromisoformat(
                str(user.last_active_at).replace("Z", "+00:00")
            )
            if effective_online and (datetime.now(timezone.utc) - parsed_last_active).total_seconds() > 300:
                effective_online = False
        except ValueError:
            parsed_last_active = None

    return UserPublicProfile(
        id=user.id,
        username=user.username,
        display_name=user.display_name,
        bio=user.bio,
        avatar_url=user.avatar_url,
        cover_url=getattr(user, "cover_url", None)
        or "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1400&q=80",
        mood_emoji=getattr(user, "mood_emoji", "😂") or "😂",
        location=getattr(user, "location", "Cairo • Dubai") or "Cairo • Dubai",
        website_url=getattr(user, "website_url", None) or f"que.fm/@{user.username}",
        hashtags=getattr(user, "hashtags", None) or "#design #music #late_night #quefm",
        is_online=bool(getattr(user, "is_online", True)),
        allow_anonymous=user.allow_anonymous,
        vibe_filter_level=user.vibe_filter_level,  # type: ignore[arg-type]
        active_prompt_deck=user.active_prompt_deck,
        theme_preference=user.theme_preference,
        accent_color=getattr(user, "accent_color", None),
        answered_count=int(answered_count),
        total_likes_count=int(total_likes_count),
        voice_answers_count=int(voice_answers_count),
        coins_balance=int(getattr(user, "coins_balance", 150) or 150),
        streak_days=streak,
        ama_topic=ama_topic,
        is_boosted=is_boosted,
        profile_views=profile_views,
        daily_claim_available=daily_claim_available,
        muted_words=getattr(user, "muted_words", None),
        is_admin=bool(getattr(user, "is_admin", False)),
        is_suspended=bool(getattr(user, "is_suspended", False)),
        is_verified=bool(getattr(user, "is_verified", False)),
        badges=badges,
        followers_count=int(followers_count),
        following_count=int(following_count),
        pending_inbox_count=int(pending_inbox_count),
        is_followed_by_me=is_followed_by_me,
        notification_prefs=prefs,
        created_at=user.created_at,
    )


def build_firebase_user_public_profile(
    user: FirebaseUser,
    viewer_id: Optional[str] = None,
    is_followed_by_me: Optional[bool] = None,
) -> UserPublicProfile:
    prefs = dict(DEFAULT_NOTIFICATION_PREFS)
    raw_prefs = getattr(user, "notification_prefs", None)
    if isinstance(raw_prefs, dict):
        prefs.update({str(key): bool(value) for key, value in raw_prefs.items()})

    streak = int(getattr(user, "streak_days", 3) or 3)
    is_boosted = bool(getattr(user, "is_boosted", False))
    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
    badges = ["🛡️ Zero-Bot Protected"]
    if bool(getattr(user, "is_verified", False)):
        badges.insert(0, "✓ Verified Creator")
    if int(user.voice_answers_count) >= 1:
        badges.append("🎙️ Voice Pioneer")
    if streak >= 3:
        badges.append(f"🔥 {streak}d Streak")
    if int(user.total_likes_count) >= 50:
        badges.append("❤️ Crowd Favorite")
    if is_boosted:
        badges.append("⚡ Wall VIP Boost")

    effective_online = bool(user.is_online)
    parsed_last_active: Optional[datetime] = None
    if getattr(user, "last_active_at", None):
        try:
            parsed_last_active = datetime.fromisoformat(
                str(user.last_active_at).replace("Z", "+00:00")
            )
            if effective_online and (datetime.now(timezone.utc) - parsed_last_active).total_seconds() > 300:
                effective_online = False
        except ValueError:
            parsed_last_active = None

    return UserPublicProfile(
        id=user.id,
        username=user.username,
        display_name=user.display_name,
        bio=user.bio,
        avatar_url=user.avatar_url,
        cover_url=user.cover_url,
        mood_emoji=user.mood_emoji,
        location=user.location,
        website_url=user.website_url or f"que.fm/@{user.username}",
        hashtags=user.hashtags,
        is_online=effective_online,
        last_active_at=parsed_last_active,
        allow_anonymous=user.allow_anonymous,
        vibe_filter_level=user.vibe_filter_level,
        active_prompt_deck=user.active_prompt_deck,
        theme_preference=user.theme_preference,
        accent_color=getattr(user, "accent_color", None),
        answered_count=user.answered_count,
        total_likes_count=user.total_likes_count,
        voice_answers_count=user.voice_answers_count,
        coins_balance=user.coins_balance,
        streak_days=streak,
        ama_topic=user.ama_topic,
        is_boosted=is_boosted,
        profile_views=user.profile_views,
        daily_claim_available=user.last_daily_claim != today_str,
        muted_words=user.muted_words,
        is_admin=user.is_admin,
        is_suspended=user.is_suspended,
        is_verified=bool(getattr(user, "is_verified", False)),
        badges=badges,
        followers_count=user.followers_count,
        following_count=user.following_count,
        pending_inbox_count=user.pending_inbox_count,
        is_followed_by_me=(
            is_followed_by_me
            if is_followed_by_me is not None
            else bool(
                viewer_id
                and viewer_id != user.id
                and is_following(viewer_id, user.id)
            )
        ),
        notification_prefs=prefs,
        created_at=user.created_at,
    )


def build_firebase_qa_card_item(
    bundle: dict[str, Any],
    viewer_id: Optional[str] = None,
    bookmarked_ids: Optional[set[str]] = None,
) -> QACardItem:
    answer = bundle["answer"]
    question = bundle["question"]
    author = bundle["author"]
    sender = bundle["sender"]
    sender_preview = (
        SenderPreview(
            id=sender.id,
            username=sender.username,
            display_name=sender.display_name,
            avatar_url=sender.avatar_url,
        )
        if sender
        else None
    )
    raw_peaks = answer.get("waveform_peaks") or []
    if isinstance(raw_peaks, str):
        try:
            peaks = [float(value) for value in json.loads(raw_peaks)]
        except (TypeError, ValueError):
            peaks = []
    else:
        peaks = [float(value) for value in raw_peaks]

    raw_reactions = answer.get("reactions") or {}
    reactions = {
        key: int(raw_reactions.get(key, 0))
        for key in ("heart", "laugh", "fire", "wow")
    }
    likes_count = int(answer.get("likes_count", 0))
    reactions["heart"] = max(reactions["heart"], likes_count)
    comments = [
        AnswerCommentItem(
            id=str(comment["id"]),
            answer_id=str(answer["id"]),
            is_anonymous=bool(comment.get("is_anonymous", True)),
            author_label=str(comment.get("author_label", "Anonymous")),
            body=str(comment["body"]),
            is_approved=bool(comment.get("is_approved", True)),
            created_at=datetime.fromisoformat(
                str(comment["created_at"]).replace("Z", "+00:00")
            ),
        )
        for comment in sorted(
            bundle["comments"].values(),
            key=lambda item: str(item.get("created_at", "")),
        )
        if bool(comment.get("is_approved", True))
        or (viewer_id is not None and str(viewer_id) == str(author.id))
    ]
    opt_a, opt_b = extract_versus_options(question)
    return QACardItem(
        answer_id=str(answer["id"]),
        question_id=question.id,
        question_body=question.body,
        question_mode=question.question_mode,  # type: ignore[arg-type]
        is_super_ask=question.is_super_ask,
        poll_option_a=opt_a,
        poll_option_b=opt_b,
        poll_votes_a=int(answer.get("poll_votes_a", 1)) if opt_a else 0,
        poll_votes_b=int(answer.get("poll_votes_b", 1)) if opt_b else 0,
        question_prompt_tag=question.prompt_tag,
        question_is_anonymous=question.is_anonymous,
        question_sender=sender_preview,
        question_sender_hint=question.sender_hint,
        question_created_at=question.created_at,
        author=build_firebase_user_public_profile(author),
        answer_type=answer["answer_type"],  # type: ignore[arg-type]
        text_body=answer.get("text_body"),
        photo_url=answer.get("photo_url"),
        audio_url=answer.get("audio_url"),
        audio_duration_sec=answer.get("audio_duration_sec"),
        waveform_peaks=peaks,
        track_title=answer.get("track_title"),
        track_artist=answer.get("track_artist"),
        card_theme=answer.get("card_theme", "midnight"),  # type: ignore[arg-type]
        likes_count=likes_count,
        is_pinned=bool(bundle["is_pinned"]),
        is_secret=bool(answer.get("is_secret", False)),
        is_bookmarked=(
            (str(answer["id"]) in bookmarked_ids)
            if bookmarked_ids is not None
            else (is_bookmarked(viewer_id, str(answer["id"])) if viewer_id else False)
        ),
        reactions=reactions,
        user_reaction=(
            (bundle.get("reactions_by_actor") or answer.get("reactions_by_actor") or {}).get(
                f"u_{viewer_id}"
            )
            if viewer_id
            else None
        ),
        comments=comments,
        answered_at=datetime.fromisoformat(
            str(answer["created_at"]).replace("Z", "+00:00")
        ),
    )


def build_qa_card_item(db: Session, answer: Answer, viewer_id: Optional[str] = None) -> QACardItem:
    question: Question = answer.question
    author: User = answer.author

    sender_preview: Optional[SenderPreview] = None
    if not question.is_anonymous and question.sender:
        sender_preview = SenderPreview(
            id=question.sender.id,
            username=question.sender.username,
            display_name=question.sender.display_name,
            avatar_url=question.sender.avatar_url,
        )

    peaks: list[float] = []
    if answer.waveform_peaks:
        try:
            peaks = [float(x) for x in json.loads(answer.waveform_peaks)]
        except Exception:
            peaks = []

    comments_list: list[AnswerCommentItem] = []
    if hasattr(answer, "comments") and answer.comments:
        for c in answer.comments:
            comments_list.append(
                AnswerCommentItem(
                    id=c.id,
                    answer_id=c.answer_id,
                    is_anonymous=c.is_anonymous,
                    author_label=c.author_label,
                    body=c.body,
                    created_at=c.created_at,
                )
            )

    q_mode = getattr(question, "question_mode", "friend") or "friend"
    opt_a, opt_b = extract_versus_options(question)
    if opt_a and opt_b and q_mode != "versus":
        q_mode = "versus"

    votes_a = int(getattr(answer, "poll_votes_a", 1) or 1)
    votes_b = int(getattr(answer, "poll_votes_b", 1) or 1)

    default_reactions = {"heart": int(answer.likes_count or 0), "laugh": 0, "fire": 2, "wow": 0}
    raw_reactions = getattr(answer, "reactions_json", None)
    if raw_reactions:
        try:
            parsed = json.loads(raw_reactions)
            if isinstance(parsed, dict):
                for k in ("heart", "laugh", "fire", "wow"):
                    if k in parsed:
                        default_reactions[k] = int(parsed[k])
                default_reactions["heart"] = max(default_reactions["heart"], int(answer.likes_count or 0))
        except Exception:
            pass

    is_bookmarked = False
    if viewer_id:
        is_bookmarked = (
            db.execute(
                select(Bookmark).where(
                    Bookmark.user_id == viewer_id,
                    Bookmark.answer_id == answer.id,
                )
            ).scalar_one_or_none()
            is not None
        )

    return QACardItem(
        answer_id=answer.id,
        question_id=question.id,
        question_body=question.body,
        question_mode=q_mode,  # type: ignore[arg-type]
        is_super_ask=bool(getattr(question, "is_super_ask", False)),
        poll_option_a=opt_a,
        poll_option_b=opt_b,
        poll_votes_a=votes_a if opt_a else 0,
        poll_votes_b=votes_b if opt_b else 0,
        question_prompt_tag=question.prompt_tag,
        question_is_anonymous=question.is_anonymous,
        question_sender=sender_preview,
        question_sender_hint=question.sender_hint,
        question_created_at=question.created_at,
        author=build_user_public_profile(db, author),
        answer_type=answer.answer_type,  # type: ignore[arg-type]
        text_body=answer.text_body,
        photo_url=getattr(answer, "photo_url", None),
        audio_url=answer.audio_url,
        audio_duration_sec=answer.audio_duration_sec,
        waveform_peaks=peaks,
        track_title=answer.track_title,
        track_artist=answer.track_artist,
        card_theme=answer.card_theme,  # type: ignore[arg-type]
        likes_count=answer.likes_count,
        is_pinned=bool(getattr(answer, "is_pinned", False)),
        is_secret=bool(getattr(answer, "is_secret", False)),
        is_bookmarked=is_bookmarked,
        reactions=default_reactions,
        comments=comments_list,
        answered_at=answer.created_at,
    )
