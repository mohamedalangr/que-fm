import hashlib
import time
import uuid
from dataclasses import dataclass, field
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from firebase_admin import db

from app.core.config import settings
from app.services.firebase_admin_app import get_firebase_admin_app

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

_PROFILE_DEFAULTS: dict[str, Any] = {
    "bio": "Ask me anything — voice or text replies ✨",
    "avatar_url": None,
    "cover_url": "https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=1400&q=80",
    "mood_emoji": "😂",
    "location": "Cairo • Dubai",
    "website_url": None,
    "hashtags": "#design #music #late_night #quefm",
    "is_online": True,
    "allow_anonymous": True,
    "vibe_filter_level": "balanced",
    "active_prompt_deck": "general",
    "theme_preference": "midnight",
    "coins_balance": 150,
    "streak_days": 0,
    "last_streak_date": None,
    "ama_topic": None,
    "is_boosted": False,
    "profile_views": 0,
    "last_daily_claim": None,
    "last_active_at": None,
    "muted_words": None,
    "is_admin": False,
    "is_suspended": False,
    "is_verified": False,
    "notification_prefs": DEFAULT_NOTIFICATION_PREFS,
}

_EDITABLE_PROFILE_FIELDS = {
    "display_name",
    "bio",
    "avatar_url",
    "cover_url",
    "mood_emoji",
    "location",
    "website_url",
    "hashtags",
    "is_online",
    "allow_anonymous",
    "vibe_filter_level",
    "active_prompt_deck",
    "theme_preference",
    "accent_color",
    "ama_topic",
    "muted_words",
    "last_active_at",
    "notification_prefs",
}


@dataclass
class FirebaseUser:
    id: str
    username: str
    display_name: str
    email: str
    password_hash: str
    created_at: datetime
    bio: Optional[str] = _PROFILE_DEFAULTS["bio"]
    avatar_url: Optional[str] = _PROFILE_DEFAULTS["avatar_url"]
    cover_url: Optional[str] = _PROFILE_DEFAULTS["cover_url"]
    mood_emoji: str = _PROFILE_DEFAULTS["mood_emoji"]
    location: Optional[str] = _PROFILE_DEFAULTS["location"]
    website_url: Optional[str] = None
    hashtags: Optional[str] = _PROFILE_DEFAULTS["hashtags"]
    is_online: bool = True
    allow_anonymous: bool = True
    vibe_filter_level: str = "balanced"
    active_prompt_deck: str = "general"
    theme_preference: str = "midnight"
    accent_color: Optional[str] = None
    coins_balance: int = 150
    streak_days: int = 0
    last_streak_date: Optional[str] = None
    ama_topic: Optional[str] = None
    is_boosted: bool = False
    profile_views: int = 0
    last_daily_claim: Optional[str] = None
    last_active_at: Optional[str] = None
    muted_words: Optional[str] = None
    is_admin: bool = False
    is_suspended: bool = False
    is_verified: bool = False
    notification_prefs: dict[str, bool] = field(
        default_factory=lambda: dict(DEFAULT_NOTIFICATION_PREFS)
    )
    answered_count: int = 0
    total_likes_count: int = 0
    voice_answers_count: int = 0
    followers_count: int = 0
    following_count: int = 0
    pending_inbox_count: int = 0
    is_followed_by_me: bool = False

class FirebaseUserConflictError(ValueError):
    pass


def _app():
    return get_firebase_admin_app(feature_enabled=settings.FIREBASE_USER_STORE_ENABLED)


def _email_key(email: str) -> str:
    return hashlib.sha256(email.strip().lower().encode("utf-8")).hexdigest()


def _decode_user(user_id: str, record: Any) -> Optional[FirebaseUser]:
    if not isinstance(record, dict):
        return None
    try:
        created_at = datetime.fromisoformat(
            str(record["created_at"]).replace("Z", "+00:00")
        )
        return FirebaseUser(
            id=user_id,
            username=str(record["username"]),
            display_name=str(record["display_name"]),
            email=str(record["email"]),
            password_hash=str(record["password_hash"]),
            created_at=created_at,
            bio=record.get("bio"),
            avatar_url=record.get("avatar_url"),
            cover_url=record.get("cover_url"),
            mood_emoji=str(record.get("mood_emoji", "😂")),
            location=record.get("location"),
            website_url=record.get("website_url"),
            hashtags=record.get("hashtags"),
            is_online=bool(record.get("is_online", True)),
            allow_anonymous=bool(record.get("allow_anonymous", True)),
            vibe_filter_level=str(record.get("vibe_filter_level", "balanced")),
            active_prompt_deck=str(record.get("active_prompt_deck", "general")),
            theme_preference=str(record.get("theme_preference", "midnight")),
            accent_color=record.get("accent_color"),
            coins_balance=int(record.get("coins_balance", 150)),
            streak_days=int(record.get("streak_days", 3)),
            last_streak_date=record.get("last_streak_date"),
            ama_topic=record.get("ama_topic"),
            is_boosted=bool(record.get("is_boosted", False)),
            profile_views=int(record.get("profile_views", 42)),
            last_daily_claim=record.get("last_daily_claim"),
            last_active_at=record.get("last_active_at"),
            muted_words=record.get("muted_words"),
            is_admin=bool(record.get("is_admin", False)),
            is_suspended=bool(record.get("is_suspended", False)),
            is_verified=bool(record.get("is_verified", False)),
            notification_prefs=dict(
                record.get("notification_prefs") or DEFAULT_NOTIFICATION_PREFS
            ),
            answered_count=int(record.get("answered_count", 0)),
            total_likes_count=int(record.get("total_likes_count", 0)),
            voice_answers_count=int(record.get("voice_answers_count", 0)),
            followers_count=int(record.get("followers_count", 0)),
            following_count=int(record.get("following_count", 0)),
            pending_inbox_count=int(record.get("pending_inbox_count", 0)),
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError(f"Firebase user record {user_id!r} is invalid.") from exc


def _user_record(
    *,
    user_id: str,
    username: str,
    display_name: str,
    email: str,
    password_hash: str,
    bio: Optional[str],
    active_prompt_deck: str,
    vibe_filter_level: str,
) -> dict[str, Any]:
    now = datetime.now(timezone.utc).isoformat()
    return {
        **_PROFILE_DEFAULTS,
        "id": user_id,
        "username": username,
        "display_name": display_name,
        "email": email,
        "password_hash": password_hash,
        "bio": bio,
        "active_prompt_deck": active_prompt_deck,
        "vibe_filter_level": vibe_filter_level,
        "avatar_url": f"https://api.dicebear.com/9.x/glass/svg?seed={username}",
        "website_url": f"que.fm/@{username}",
        "created_at": now,
        "answered_count": 0,
        "total_likes_count": 0,
        "voice_answers_count": 0,
        "followers_count": 0,
        "following_count": 0,
        "pending_inbox_count": 3,
    }


def _reserve(path: str, owner: str) -> bool:
    reference = db.reference(path, app=_app())
    value = reference.transaction(lambda existing: owner if existing is None else existing)
    return value == owner


def _release(path: str, owner: str) -> None:
    reference = db.reference(path, app=_app())
    if reference.get() == owner:
        reference.delete()


def create_user(
    *,
    username: str,
    display_name: str,
    email: str,
    password_hash: str,
    bio: Optional[str],
    active_prompt_deck: str,
    vibe_filter_level: str,
) -> FirebaseUser:
    normalized_username = username.strip().lower()
    normalized_email = email.strip().lower()
    user_id = str(uuid.uuid4())
    username_path = f"/userIndexes/usernames/{normalized_username}"
    email_path = f"/userIndexes/emails/{_email_key(normalized_email)}"
    username_reserved = False
    email_reserved = False

    if not _reserve(username_path, user_id):
        raise FirebaseUserConflictError("Username or email is already registered.")
    username_reserved = True
    try:
        if not _reserve(email_path, user_id):
            raise FirebaseUserConflictError("Username or email is already registered.")
        email_reserved = True

        record = _user_record(
            user_id=user_id,
            username=normalized_username,
            display_name=display_name,
            email=normalized_email,
            password_hash=password_hash,
            bio=bio,
            active_prompt_deck=active_prompt_deck,
            vibe_filter_level=vibe_filter_level,
        )
        starter_questions: dict[str, dict[str, Any]] = {}
        for body, tag, mode, hint in (
            (
                "What has life taught you so far?",
                "late_night",
                "friend",
                "Welcome Icebreaker • Community",
            ),
            (
                "Drop a quick 15-second voice note or photo: what is the highlight of your week?",
                "general",
                "shoutout",
                "Welcome Icebreaker • Voice & Photo",
            ),
            (
                "Late night coding vs Early morning creative flow — which one wins for you?",
                "hot_takes",
                "versus",
                "Welcome Icebreaker • Versus Poll",
            ),
        ):
            question_id = str(uuid.uuid4())
            starter_questions[question_id] = {
                "id": question_id,
                "recipient_id": user_id,
                "sender_id": None,
                "is_anonymous": True,
                "question_mode": mode,
                "sender_hint": hint,
                "prompt_tag": tag,
                "body": body,
                "toxicity_score": 0.01,
                "vibe_label": "safe",
                "vibe_reason": "Welcome Icebreaker",
                "status": "pending",
                "created_at": record["created_at"],
            }
        updates: dict[str, Any] = {f"users/{user_id}": record}
        for question_id, question in starter_questions.items():
            updates[f"questions/{question_id}"] = question
            updates[f"userQuestions/{user_id}/{question_id}"] = question
            updates[f"questionRecipientIndex/{user_id}/{question_id}"] = True
        db.reference("/", app=_app()).update(updates)
        user = _decode_user(user_id, record)
        if user is None:
            raise RuntimeError("New Firebase user could not be decoded.")
        return user
    except Exception:
        if email_reserved:
            _release(email_path, user_id)
        if username_reserved:
            _release(username_path, user_id)
        raise


def get_user_by_id(user_id: str) -> Optional[FirebaseUser]:
    cached = _USER_BY_ID_CACHE.get(user_id)
    if cached is not None and (time.monotonic() - cached[0]) < _USER_BY_ID_TTL_SEC:
        return cached[1]
    record = db.reference(f"/users/{user_id}", app=_app()).get()
    user = _decode_user(user_id, record)
    if user is not None:
        _USER_BY_ID_CACHE[user_id] = (time.monotonic(), user)
    return user


def get_user_by_username(username: str) -> Optional[FirebaseUser]:
    normalized = username.strip().lstrip("@").lower()
    cached_id = _USERNAME_TO_ID_CACHE.get(normalized)
    if cached_id is not None and (time.monotonic() - cached_id[0]) < _USERNAME_TO_ID_TTL_SEC:
        return get_user_by_id(cached_id[1])
    user_id = db.reference(
        f"/userIndexes/usernames/{normalized}", app=_app()
    ).get()
    if not user_id:
        return None
    uid = str(user_id)
    _USERNAME_TO_ID_CACHE[normalized] = (time.monotonic(), uid)
    return get_user_by_id(uid)


def get_user_by_login(identifier: str) -> Optional[FirebaseUser]:
    normalized = identifier.strip().lower()
    if "@" in normalized:
        user_id = db.reference(
            f"/userIndexes/emails/{_email_key(normalized)}", app=_app()
        ).get()
    else:
        user_id = db.reference(
            f"/userIndexes/usernames/{normalized}", app=_app()
        ).get()
    return get_user_by_id(str(user_id)) if user_id else None


def username_available(username: str) -> bool:
    normalized = username.strip().lstrip("@").lower()
    return not bool(
        db.reference(
            f"/userIndexes/usernames/{normalized}", app=_app()
        ).get()
    )


_USERS_CACHE: tuple[float, list[FirebaseUser]] | None = None
_USERS_CACHE_TTL_SEC = 10.0
_USER_BY_ID_CACHE: dict[str, tuple[float, FirebaseUser]] = {}
_USER_BY_ID_TTL_SEC = 15.0
_USERNAME_TO_ID_CACHE: dict[str, tuple[float, str]] = {}
_USERNAME_TO_ID_TTL_SEC = 30.0


def _invalidate_users_cache() -> None:
    global _USERS_CACHE
    _USERS_CACHE = None
    _USER_BY_ID_CACHE.clear()
    _USERNAME_TO_ID_CACHE.clear()


def list_users() -> list[FirebaseUser]:
    global _USERS_CACHE
    now = time.monotonic()
    if _USERS_CACHE is not None and (now - _USERS_CACHE[0]) < _USERS_CACHE_TTL_SEC:
        return list(_USERS_CACHE[1])

    records = db.reference("/users", app=_app()).get() or {}
    if not isinstance(records, dict):
        raise ValueError("Firebase users collection has an invalid shape.")
    users = [
        user
        for user_id, record in records.items()
        if (user := _decode_user(str(user_id), record)) is not None
    ]
    _USERS_CACHE = (now, users)
    return list(users)


def update_admin_user_fields(
    user_id: str,
    fields: dict[str, Any],
) -> FirebaseUser:
    allowed_fields = {"coins_balance", "is_boosted", "is_admin", "is_suspended", "is_verified"}
    _invalidate_users_cache()
    if not fields or not set(fields).issubset(allowed_fields):
        raise ValueError("Invalid administrator user fields.")
    reference = db.reference(f"/users/{user_id}", app=_app())
    if reference.get() is None:
        raise KeyError("User not found.")
    reference.update(fields)
    _invalidate_users_cache()
    user = get_user_by_id(user_id)
    if user is None:
        raise RuntimeError("Updated Firebase user could not be read.")
    return user


def update_user(user_id: str, fields: dict[str, Any]) -> FirebaseUser:
    if not fields or not set(fields).issubset(_EDITABLE_PROFILE_FIELDS):
        raise ValueError("Invalid user profile fields.")
    reference = db.reference(f"/users/{user_id}", app=_app())
    if reference.get() is None:
        raise KeyError("User not found.")
    reference.update(fields)
    _invalidate_users_cache()
    user = get_user_by_id(user_id)
    if user is None:
        raise RuntimeError("Updated Firebase user could not be read.")
    return user


def update_password_hash(user_id: str, password_hash: str) -> FirebaseUser:
    reference = db.reference(f"/users/{user_id}", app=_app())
    if reference.get() is None:
        raise KeyError("User not found.")
    reference.update({"password_hash": password_hash})
    _invalidate_users_cache()
    user = get_user_by_id(user_id)
    if user is None:
        raise RuntimeError("Password-updated Firebase user could not be read.")
    return user


def delete_user_by_username(username: str) -> bool:
    normalized = username.strip().lstrip("@").lower()
    user = get_user_by_username(normalized)
    if user is None:
        return False
    return delete_user_cascade(user.id) is not None


def delete_user_cascade(user_id: str) -> Optional[str]:
    user = get_user_by_id(user_id)
    if user is None:
        return None
    normalized = user.username.strip().lower()
    updates: dict[str, Any] = {
        f"users/{user.id}": None,
        f"userIndexes/usernames/{normalized}": None,
        f"userAnswers/{user.id}": None,
        f"userQuestions/{user.id}": None,
        f"questionRecipientIndex/{user.id}": None,
        f"userPinnedAnswers/{user.id}": None,
        f"userFollowing/{user.id}": None,
        f"userFollowEvents/{user.id}": None,
        f"bookmarks/{user.id}": None,
        f"verification_requests/{user.id}": None,
    }
    if user.email:
        updates[f"userIndexes/emails/{_email_key(user.email.strip().lower())}"] = None

    user_answers = db.reference(f"/userAnswers/{user.id}", app=_app()).get()
    if isinstance(user_answers, dict):
        for aid in user_answers:
            updates[f"answers/{aid}"] = None
            updates[f"publicFeed/{aid}"] = None
            updates[f"answerComments/{aid}"] = None
            updates[f"answerReactors/{aid}"] = None
            updates[f"answerPollVotes/{aid}"] = None

    user_questions = db.reference(f"/userQuestions/{user.id}", app=_app()).get()
    if isinstance(user_questions, dict):
        for qid in user_questions:
            updates[f"questions/{qid}"] = None
            updates[f"questionAnswers/{qid}"] = None

    db.reference("/", app=_app()).update(updates)
    _invalidate_users_cache()
    return user.username


def increment_profile_views(user_id: str) -> None:
    reference = db.reference(f"/users/{user_id}/profile_views", app=_app())
    reference.transaction(lambda current: int(current or 0) + 1)


def get_following_ids(user_id: str) -> set[str]:
    records = db.reference(f"/userFollowing/{user_id}", app=_app()).get() or {}
    if not isinstance(records, dict):
        raise ValueError("Firebase following index has an invalid shape.")
    return {
        str(following_id)
        for following_id, is_following in records.items()
        if is_following is True
    }


def toggle_follow(follower_id: str, following_id: str) -> bool:
    if follower_id == following_id:
        raise ValueError("You cannot follow yourself.")
    target_ref = db.reference(f"/users/{following_id}", app=_app())
    target = target_ref.get()
    if not isinstance(target, dict):
        raise KeyError("User not found.")

    reference = db.reference(
        f"/userFollowing/{follower_id}/{following_id}",
        app=_app(),
    )
    is_following = bool(reference.transaction(lambda existing: not bool(existing)))
    count_change = 1 if is_following else -1

    def adjust_count(value: Any) -> Any:
        return max(0, int(value or 0) + count_change)

    db.reference(f"/users/{follower_id}/following_count", app=_app()).transaction(
        adjust_count
    )
    db.reference(f"/users/{following_id}/followers_count", app=_app()).transaction(
        adjust_count
    )
    try:
        event_ref = db.reference(
            f"/userFollowEvents/{following_id}/{follower_id}",
            app=_app(),
        )
        if is_following:
            event_ref.set(datetime.now(timezone.utc).isoformat())
        else:
            event_ref.delete()
    except Exception:
        pass
    _invalidate_users_cache()
    return is_following


def is_following(follower_id: str, following_id: str) -> bool:
    return bool(
        db.reference(
            f"/userFollowing/{follower_id}/{following_id}",
            app=_app(),
        ).get()
    )


def list_following_users(user_id: str) -> list[FirebaseUser]:
    return [
        user
        for following_id in get_following_ids(user_id)
        if (user := get_user_by_id(following_id)) is not None
        and not user.is_suspended
    ]


def list_follower_users(target_user_id: str) -> list[FirebaseUser]:
    result: Optional[list[FirebaseUser]] = None
    try:
        raw = db.reference("/userFollowing", app=_app()).get()
        if raw is None:
            result = []
        elif isinstance(raw, dict):
            follower_ids = [
                str(fid)
                for fid, targets in raw.items()
                if isinstance(targets, dict) and bool(targets.get(target_user_id))
            ]
            result = [
                user
                for fid in follower_ids
                if (user := get_user_by_id(fid)) is not None
                and not user.is_suspended
            ]
    except Exception:
        result = None

    if result is None:
        # Fallback: check /userFollowing/{u.id} per active user (same path as get_following_ids)
        followers: list[FirebaseUser] = []
        for u in list_users():
            if u.id == target_user_id or u.is_suspended:
                continue
            try:
                if target_user_id in get_following_ids(u.id):
                    followers.append(u)
            except Exception:
                continue
        result = followers

    target = get_user_by_id(target_user_id)
    if target is not None and target.followers_count != len(result):
        db.reference(f"/users/{target_user_id}/followers_count", app=_app()).set(
            len(result)
        )
        _invalidate_users_cache()

    return result


def list_recent_follower_events(
    target_user_id: str,
    limit: int = 6,
) -> list[tuple[FirebaseUser, datetime]]:
    events_raw: Any = {}
    try:
        events_raw = db.reference(
            f"/userFollowEvents/{target_user_id}",
            app=_app(),
        ).get() or {}
    except Exception:
        events_raw = {}

    followers = list_follower_users(target_user_id)
    paired: list[tuple[FirebaseUser, datetime]] = []
    for u in followers:
        followed_at = u.created_at
        if isinstance(events_raw, dict):
            ts = events_raw.get(u.id)
            if isinstance(ts, str) and ts.strip():
                try:
                    followed_at = datetime.fromisoformat(ts.replace("Z", "+00:00"))
                except ValueError:
                    pass
        paired.append((u, followed_at))

    paired.sort(key=lambda pair: pair[1], reverse=True)
    return paired[:limit]


def compute_next_streak(
    current_streak: int,
    last_date: Optional[str],
    today: str,
    yesterday: str,
) -> tuple[int, str]:
    """Increment streak at most once per calendar day (UTC)."""
    if last_date == today:
        return max(1, current_streak), today
    if last_date == yesterday or last_date is None:
        return max(0, current_streak) + 1, today
    return 1, today


def boost_profile(user_id: str, cost: int = 50) -> tuple[bool, int]:
    can_boost = False

    def update(record: Any) -> Any:
        nonlocal can_boost
        if not isinstance(record, dict):
            return record
        updated = dict(record)
        balance = int(record.get("coins_balance", 0))
        if bool(record.get("is_boosted", False)):
            can_boost = True
            return record
        if balance < cost:
            return record
        can_boost = True
        updated["coins_balance"] = balance - cost
        updated["is_boosted"] = True
        return updated

    record = db.reference(f"/users/{user_id}", app=_app()).transaction(update)
    if not isinstance(record, dict):
        raise KeyError("User not found.")
    _invalidate_users_cache()
    return can_boost, int(record.get("coins_balance", 0))


def claim_daily_reward(user_id: str) -> dict[str, Any]:
    now_utc = datetime.now(timezone.utc)
    today = now_utc.strftime("%Y-%m-%d")
    yesterday = (now_utc - timedelta(days=1)).strftime("%Y-%m-%d")
    claimed = False
    reward = 0

    def claim(record: Any) -> Any:
        nonlocal claimed, reward
        if not isinstance(record, dict) or record.get("last_daily_claim") == today:
            claimed = False
            reward = 0
            return record
        updated = dict(record)
        streak, next_date = compute_next_streak(
            int(record.get("streak_days", 3)),
            record.get("last_streak_date"),
            today,
            yesterday,
        )
        reward = min(50, 15 + (streak * 5))
        updated["streak_days"] = streak
        updated["last_streak_date"] = next_date
        updated["coins_balance"] = int(record.get("coins_balance", 0)) + reward
        updated["last_daily_claim"] = today
        claimed = True
        return updated

    record = db.reference(f"/users/{user_id}", app=_app()).transaction(claim)
    if not isinstance(record, dict):
        raise KeyError("User not found.")
    _invalidate_users_cache()
    return {
        "claimed": claimed,
        "reward_coins": reward,
        "coins_balance": int(record.get("coins_balance", 0)),
        "streak_days": int(record.get("streak_days", 0)),
    }


def adjust_coins(user_id: str, delta: int) -> int:
    def _update(record: Any) -> Any:
        if not isinstance(record, dict):
            return record
        updated = dict(record)
        current = int(record.get("coins_balance", 0) or 0)
        updated["coins_balance"] = max(0, current + int(delta))
        return updated

    record = db.reference(f"/users/{user_id}", app=_app()).transaction(_update)
    if not isinstance(record, dict):
        raise KeyError("User not found.")
    _invalidate_users_cache()
    return int(record.get("coins_balance", 0) or 0)
