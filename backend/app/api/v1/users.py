import json
import logging
import re
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from firebase_admin.exceptions import FirebaseError
from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field, ValidationError
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.v1.deps import (
    build_firebase_qa_card_item,
    build_firebase_user_public_profile,
    build_qa_card_item,
    build_user_public_profile,
    get_current_user,
    get_optional_current_user,
)
from app.core.config import settings
from app.core.database import get_db
from app.models import Answer, Follow, Question, User
from app.services.firebase_profile_shadow import (
    FirebaseProfileShadowConfigurationError,
    read_profile_shadow,
    update_profile_shadow,
)
from app.services.firebase_user_store import (
    FirebaseUser,
    boost_profile as boost_firebase_profile,
    claim_daily_reward as claim_firebase_daily_reward,
    compute_next_streak,
    get_following_ids,
    get_user_by_username,
    increment_profile_views,
    list_follower_users,
    list_following_users,
    list_users as list_firebase_users,
    toggle_follow as toggle_firebase_follow,
    update_user as update_firebase_user,
    username_available as firebase_username_available,
)
from app.services.firebase_question_store import list_user_questions
from app.services import firebase_answer_store
from app.schemas import (
    CreatorAnalyticsResponse,
    DailyClaimResponse,
    QACardItem,
    StagingProfileShadowFields,
    StagingProfileShadowResponse,
    StagingProfileShadowUpdateRequest,
    UserPublicProfile,
    UserUpdateProfileRequest,
)

router = APIRouter(prefix="/users", tags=["Users & Profiles"])
logger = logging.getLogger(__name__)


def _require_staging_profile_shadow() -> None:
    if (
        settings.ENVIRONMENT.strip().lower() != "staging"
        or not settings.FIREBASE_PROFILE_SHADOW_ENABLED
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Not found.",
        )


@router.get(
    "/me/staging-profile",
    response_model=StagingProfileShadowResponse,
    response_model_exclude_unset=True,
)
def get_my_staging_profile_shadow(
    current_user: User = Depends(get_current_user),
) -> StagingProfileShadowResponse:
    _require_staging_profile_shadow()
    try:
        profile = read_profile_shadow(current_user.id)
        profile_fields = (
            StagingProfileShadowFields.model_validate(profile) if profile else None
        )
    except FirebaseProfileShadowConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Staging profile shadow is not configured.",
        ) from exc
    except (FirebaseError, ValueError, ValidationError) as exc:
        logger.exception("Could not read Firebase staging profile shadow.")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Staging profile shadow is temporarily unavailable.",
        ) from exc
    return StagingProfileShadowResponse(
        user_id=current_user.id,
        profile=profile_fields,
    )


@router.patch(
    "/me/staging-profile",
    response_model=StagingProfileShadowResponse,
    response_model_exclude_unset=True,
)
def update_my_staging_profile_shadow(
    payload: StagingProfileShadowUpdateRequest,
    current_user: User = Depends(get_current_user),
) -> StagingProfileShadowResponse:
    _require_staging_profile_shadow()
    fields = payload.model_dump(exclude_unset=True)
    try:
        profile = update_profile_shadow(current_user.id, fields)
        profile_fields = StagingProfileShadowFields.model_validate(profile)
    except FirebaseProfileShadowConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Staging profile shadow is not configured.",
        ) from exc
    except (FirebaseError, ValueError, ValidationError) as exc:
        logger.exception("Could not update Firebase staging profile shadow.")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Staging profile shadow is temporarily unavailable.",
        ) from exc
    return StagingProfileShadowResponse(
        user_id=current_user.id,
        profile=profile_fields,
    )


@router.get("", response_model=list[UserPublicProfile])
async def list_featured_creators(
    q: Optional[str] = Query(default=None, description="Optional search query for username or display name"),
    db: Session = Depends(get_db),
    viewer: Optional[User] = Depends(get_optional_current_user),
) -> list[UserPublicProfile]:
    if settings.FIREBASE_USER_STORE_ENABLED:
        viewer_id = viewer.id if viewer else None
        try:
            users = [
                user
                for user in list_firebase_users()
                if not user.is_admin and not user.is_suspended
            ]
            following_ids = get_following_ids(viewer_id) if viewer_id else set()
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not list Firebase users.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is temporarily unavailable.",
            ) from exc
        if q and q.strip():
            term = q.strip().lower()
            users = [
                user
                for user in users
                if term in user.username.lower()
                or term in user.display_name.lower()
            ]
        users.sort(key=lambda user: (not user.is_boosted, user.created_at))
        return [
            build_firebase_user_public_profile(
                user,
                viewer_id=viewer_id,
                is_followed_by_me=user.id in following_ids,
            )
            for user in users[:25]
        ]

    stmt = select(User).where(User.is_admin.is_(False), User.is_suspended.is_(False))
    if q and q.strip():
        term = f"%{q.strip().lower()}%"
        stmt = stmt.where(or_(User.username.ilike(term), User.display_name.ilike(term)))
    stmt = stmt.order_by(User.is_boosted.desc(), User.created_at.asc()).limit(25)
    users = db.execute(stmt).scalars().all()
    viewer_id = viewer.id if viewer else None
    return [build_user_public_profile(db, u, viewer_id=viewer_id) for u in users]


@router.get("/me/following", response_model=list[UserPublicProfile])
async def get_my_following_list(
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[UserPublicProfile]:
    """
    Returns ONLY the list of creators that the signed-in user follows.
    (Followers who follow you remain strictly private and anonymous.)
    """
    if isinstance(current_user, FirebaseUser):
        try:
            return [
                build_firebase_user_public_profile(
                    user,
                    viewer_id=current_user.id,
                    is_followed_by_me=True,
                )
                for user in list_following_users(current_user.id)
            ]
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not load Firebase following list.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is temporarily unavailable.",
            ) from exc

    followed_users = (
        db.execute(
            select(User)
            .join(Follow, Follow.following_id == User.id)
            .where(Follow.follower_id == current_user.id, User.is_suspended.is_(False))
            .order_by(Follow.created_at.desc())
        )
        .scalars()
        .all()
    )
    return [build_user_public_profile(db, u, viewer_id=current_user.id) for u in followed_users]


@router.post("/me/boost", response_model=UserPublicProfile)
async def boost_my_profile_with_coins(
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserPublicProfile:
    """
    Spend 50 Flame Coins (🔥) to feature/boost the creator's profile to #1 on the Community Wall Leaderboard.
    """
    cost = 50
    if isinstance(current_user, FirebaseUser):
        try:
            boosted, _balance = boost_firebase_profile(current_user.id, cost)
            if not boosted:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"You need at least {cost} 🔥 Flame Coins to boost your profile (answer questions to earn more!).",
                )
            updated_user = get_user_by_username(current_user.username)
            if not updated_user:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="User not found.",
                )
            return build_firebase_user_public_profile(
                updated_user,
                viewer_id=updated_user.id,
            )
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not boost Firebase profile.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is temporarily unavailable.",
            ) from exc

    balance = int(getattr(current_user, "coins_balance", 150) or 150)
    if balance < cost:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"You need at least {cost} 🔥 Flame Coins to boost your profile (answer questions to earn more!).",
        )
    current_user.coins_balance = balance - cost
    current_user.is_boosted = True
    db.commit()
    db.refresh(current_user)
    return build_user_public_profile(db, current_user, viewer_id=current_user.id)


@router.post("/me/daily-claim", response_model=DailyClaimResponse)
async def claim_daily_flame_reward(
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyClaimResponse:
    """
    Daily Check-In Reward: Claim +15 to +50 🔥 Flame Coins once per day, scaling with the user's streak.
    """
    if isinstance(current_user, FirebaseUser):
        try:
            claim = claim_firebase_daily_reward(current_user.id)
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not claim Firebase daily reward.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is temporarily unavailable.",
            ) from exc
        if claim["claimed"]:
            message = (
                f"🎁 Daily Flame Claimed! +{claim['reward_coins']} 🔥 Coins "
                f"({claim['streak_days']}-day streak!)"
            )
        else:
            message = (
                "You already claimed your Daily Flame Reward today! "
                "Come back tomorrow 🔥"
            )
        return DailyClaimResponse(message=message, **claim)

    now_utc = datetime.now(timezone.utc)
    today_str = now_utc.strftime("%Y-%m-%d")
    yesterday_str = (now_utc - timedelta(days=1)).strftime("%Y-%m-%d")
    last_claim = getattr(current_user, "last_daily_claim", None)
    streak = int(getattr(current_user, "streak_days", 3) or 3)
    balance = int(getattr(current_user, "coins_balance", 150) or 150)

    if last_claim == today_str:
        return DailyClaimResponse(
            claimed=False,
            reward_coins=0,
            coins_balance=balance,
            streak_days=streak,
            message="You already claimed your Daily Flame Reward today! Come back tomorrow 🔥",
        )

    new_streak, next_date = compute_next_streak(
        streak,
        getattr(current_user, "last_streak_date", None),
        today_str,
        yesterday_str,
    )
    reward = min(50, 15 + (new_streak * 5))
    current_user.streak_days = new_streak
    current_user.last_streak_date = next_date
    current_user.coins_balance = balance + reward
    current_user.last_daily_claim = today_str
    db.commit()
    db.refresh(current_user)

    return DailyClaimResponse(
        claimed=True,
        reward_coins=reward,
        coins_balance=int(current_user.coins_balance),
        streak_days=new_streak,
        message=f"🎁 Daily Flame Claimed! +{reward} 🔥 Coins ({new_streak}-day streak!)",
    )


@router.get("/me/analytics", response_model=CreatorAnalyticsResponse)
async def get_my_creator_analytics(
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CreatorAnalyticsResponse:
    """
    Returns Creator Insights & Wall Performance analytics for the signed-in user.
    """
    if isinstance(current_user, FirebaseUser):
        try:
            questions = list_user_questions(current_user.id)
            answer_ids = firebase_answer_store.list_user_answer_ids(
                current_user.id
            )
            answer_bundles = firebase_answer_store.get_answer_bundles(answer_ids)
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase analytics storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not load Firebase creator analytics.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase analytics storage is temporarily unavailable.",
            ) from exc

        pending_count = sum(question.status == "pending" for question in questions)
        blocked_count = sum(question.status == "blocked" for question in questions)
        total_questions = len(questions)
        super_asks = sum(question.is_super_ask for question in questions)
        answered_count = len(answer_bundles)
        total_likes = sum(
            int(bundle["answer"].get("likes_count", 0))
            for bundle in answer_bundles
        )
        voice_count = sum(
            bool(bundle["answer"].get("audio_url"))
            for bundle in answer_bundles
        )
        secret_count = sum(
            bool(bundle["answer"].get("is_secret"))
            for bundle in answer_bundles
        )
        reactions_breakdown = {"heart": 0, "laugh": 0, "fire": 0, "wow": 0}
        top_question: Optional[str] = None
        top_likes = 0
        for bundle in answer_bundles:
            answer = bundle["answer"]
            reactions = answer.get("reactions") or {}
            for key in reactions_breakdown:
                reactions_breakdown[key] += int(reactions.get(key, 0))
            likes = int(answer.get("likes_count", 0))
            if likes > top_likes:
                top_likes = likes
                top_question = bundle["question"].body
        non_spam_total = max(1, total_questions - blocked_count)
        response_rate = (
            min(100, round(answered_count / non_spam_total * 100))
            if total_questions
            else 100
        )
        return CreatorAnalyticsResponse(
            profile_views=current_user.profile_views,
            total_questions_received=total_questions,
            answered_count=answered_count,
            pending_count=pending_count,
            blocked_spam_count=blocked_count,
            response_rate_percent=response_rate,
            total_likes_count=total_likes,
            voice_answers_count=voice_count,
            secret_answers_count=secret_count,
            super_asks_received=super_asks,
            coins_balance=current_user.coins_balance,
            streak_days=current_user.streak_days,
            reactions_breakdown=reactions_breakdown,
            top_answer_question=top_question,
            top_answer_likes=top_likes,
        )

    total_q = (
        db.execute(select(func.count(Question.id)).where(Question.recipient_id == current_user.id)).scalar() or 0
    )
    pending_q = (
        db.execute(
            select(func.count(Question.id)).where(
                Question.recipient_id == current_user.id, Question.status == "pending"
            )
        ).scalar()
        or 0
    )
    blocked_q = (
        db.execute(
            select(func.count(Question.id)).where(
                Question.recipient_id == current_user.id, Question.status == "blocked"
            )
        ).scalar()
        or 0
    )
    super_asks = (
        db.execute(
            select(func.count(Question.id)).where(
                Question.recipient_id == current_user.id, Question.is_super_ask.is_(True)
            )
        ).scalar()
        or 0
    )

    my_answers = (
        db.execute(
            select(Answer).options(joinedload(Answer.question)).where(Answer.author_id == current_user.id)
        )
        .scalars()
        .all()
    )
    answered_count = len(my_answers)
    total_likes = sum(int(a.likes_count or 0) for a in my_answers)
    voice_count = sum(1 for a in my_answers if a.audio_url is not None)
    secret_count = sum(1 for a in my_answers if bool(getattr(a, "is_secret", False)))

    reactions_breakdown = {"heart": 0, "laugh": 0, "fire": 0, "wow": 0}
    top_q_body: Optional[str] = None
    top_likes = -1

    for a in my_answers:
        if int(a.likes_count or 0) > top_likes and a.question:
            top_likes = int(a.likes_count or 0)
            top_q_body = a.question.body

        raw_r = getattr(a, "reactions_json", None)
        if raw_r:
            try:
                parsed = json.loads(raw_r)
                if isinstance(parsed, dict):
                    for k in ("heart", "laugh", "fire", "wow"):
                        reactions_breakdown[k] += int(parsed.get(k, 0))
            except Exception:
                pass
        else:
            reactions_breakdown["heart"] += int(a.likes_count or 0)
            reactions_breakdown["fire"] += 2

    non_spam_total = max(1, int(total_q) - int(blocked_q))
    response_rate = min(100, round((answered_count / non_spam_total) * 100)) if total_q > 0 else 100

    return CreatorAnalyticsResponse(
        profile_views=int(getattr(current_user, "profile_views", 42) or 42),
        total_questions_received=int(total_q),
        answered_count=answered_count,
        pending_count=int(pending_q),
        blocked_spam_count=int(blocked_q),
        response_rate_percent=response_rate,
        total_likes_count=total_likes,
        voice_answers_count=voice_count,
        secret_answers_count=secret_count,
        super_asks_received=int(super_asks),
        coins_balance=int(getattr(current_user, "coins_balance", 150) or 150),
        streak_days=int(getattr(current_user, "streak_days", 3) or 3),
        reactions_breakdown=reactions_breakdown,
        top_answer_question=top_q_body,
        top_answer_likes=max(0, top_likes),
    )


@router.get("/me/export")
async def export_my_account_archive(
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """
    Returns a complete portable JSON archive of the creator's profile, answers, and inbox questions.
    """
    if isinstance(current_user, FirebaseUser):
        try:
            profile = build_firebase_user_public_profile(
                current_user,
                viewer_id=current_user.id,
            )
            answer_ids = firebase_answer_store.list_user_answer_ids(
                current_user.id
            )
            cards = [
                build_firebase_qa_card_item(bundle).model_dump(mode="json")
                for bundle in firebase_answer_store.get_answer_bundles(answer_ids)
            ]
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            logger.exception("Could not export Firebase account data.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase account export is temporarily unavailable.",
            ) from exc
        return {
            "exported_at": datetime.now(timezone.utc).isoformat(),
            "platform": "Que.fm",
            "profile": profile.model_dump(mode="json"),
            "answers_count": len(cards),
            "answers": cards,
        }

    profile = build_user_public_profile(db, current_user, viewer_id=current_user.id)
    my_answers = (
        db.execute(
            select(Answer)
            .options(
                joinedload(Answer.question).joinedload(Question.sender),
                joinedload(Answer.author),
                joinedload(Answer.comments),
            )
            .where(Answer.author_id == current_user.id)
            .order_by(Answer.created_at.desc())
        )
        .unique()
        .scalars()
        .all()
    )
    cards = [build_qa_card_item(db, a).model_dump(mode="json") for a in my_answers]
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "platform": "Que.fm",
        "profile": profile.model_dump(mode="json"),
        "answers_count": len(cards),
        "answers": cards,
    }


@router.get("/check-username/{username}")
async def check_username_availability(
    username: str,
    db: Session = Depends(get_db),
) -> dict:
    """
    Real-time username availability checker for Landing Page (/) and Sign Up (/signup).
    """
    clean = re.sub(r"[^a-z0-9_]", "", username.lstrip("@").strip().lower())
    if len(clean) < 3:
        return {
            "username": clean,
            "available": False,
            "reason": "Username must be at least 3 characters.",
        }

    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            available = firebase_username_available(clean)
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not check Firebase username availability.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is temporarily unavailable.",
            ) from exc
        return {
            "username": clean,
            "available": available,
            "reason": "Available!" if available else f"@{clean} is already taken.",
        }

    existing = db.execute(select(User).where(User.username == clean)).scalar_one_or_none()
    return {
        "username": clean,
        "available": existing is None,
        "reason": "Available!" if existing is None else f"@{clean} is already taken.",
    }


@router.get("/{username}", response_model=UserPublicProfile)
async def get_public_profile(
    username: str,
    db: Session = Depends(get_db),
    viewer: Optional[User] = Depends(get_optional_current_user),
) -> UserPublicProfile:
    clean_username = username.lstrip("@").strip().lower()
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            user = get_user_by_username(clean_username)
            if not user:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Creator @{clean_username} not found.",
                )
            if not viewer or viewer.id != user.id:
                increment_profile_views(user.id)
                user = get_user_by_username(clean_username) or user
            return build_firebase_user_public_profile(
                user,
                viewer_id=viewer.id if viewer else None,
            )
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not load Firebase public profile.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is temporarily unavailable.",
            ) from exc

    user = db.execute(select(User).where(User.username == clean_username)).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Creator @{clean_username} not found.")
    if not viewer or viewer.id != user.id:
        user.profile_views = int(getattr(user, "profile_views", 42) or 42) + 1
        db.commit()
    return build_user_public_profile(db, user, viewer_id=viewer.id if viewer else None)


@router.get("/{username}/followers", response_model=list[UserPublicProfile])
async def get_user_followers(
    username: str,
    db: Session = Depends(get_db),
    viewer: Optional[User | FirebaseUser] = Depends(get_optional_current_user),
) -> list[UserPublicProfile]:
    """
    Returns the list of users who follow `username`.
    Only the profile owner themselves can view their followers list.
    """
    clean_username = username.lstrip("@").strip().lower()
    if not viewer or viewer.username.lower() != clean_username:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Only the account owner can view their followers list.",
        )

    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            target = get_user_by_username(clean_username)
            if not target or target.is_suspended:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="User not found.",
                )
            viewer_following = get_following_ids(viewer.id) if viewer else set()
            followers = list_follower_users(target.id)
            return [
                build_firebase_user_public_profile(
                    user,
                    viewer_id=viewer.id,
                    is_followed_by_me=user.id in viewer_following,
                )
                for user in followers
            ]
        except HTTPException:
            raise
        except Exception as exc:
            logger.exception("Could not load Firebase followers list.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Followers list is temporarily unavailable.",
            ) from exc

    target_user = db.execute(
        select(User).where(User.username == clean_username)
    ).scalar_one_or_none()
    if not target_user or target_user.is_suspended:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="User not found.",
        )

    follower_rows = db.execute(
        select(User)
        .join(Follow, Follow.follower_id == User.id)
        .where(Follow.following_id == target_user.id, User.is_suspended == False)
    ).scalars().all()
    return [
        build_user_public_profile(db, u, viewer_id=viewer.id)
        for u in follower_rows
    ]


@router.get("/{username}/answers", response_model=list[QACardItem])
async def get_user_answered_cards(
    username: str,
    sort: str = Query(default="latest", pattern="^(latest|top)$"),
    filter_type: str = Query(default="all", pattern="^(all|answers|media)$"),
    limit: int = Query(default=20, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=5000),
    db: Session = Depends(get_db),
    viewer: Optional[User] = Depends(get_optional_current_user),
) -> list[QACardItem]:
    clean_username = username.lstrip("@").strip().lower()
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            user = get_user_by_username(clean_username)
            if not user:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail=f"Creator @{clean_username} not found.",
                )
            answer_ids = firebase_answer_store.list_user_answer_ids(user.id)
            if sort == "latest" and filter_type != "media":
                valid_bundles = firebase_answer_store.get_answer_bundles(
                    answer_ids[offset : offset + limit]
                )
            else:
                valid_bundles = firebase_answer_store.get_answer_bundles(answer_ids)
                if filter_type == "media":
                    valid_bundles = [
                        bundle
                        for bundle in valid_bundles
                        if bundle["answer"].get("audio_url")
                        or bundle["answer"].get("photo_url")
                    ]
                if sort == "top":
                    valid_bundles.sort(
                        key=lambda bundle: (
                            bool(bundle["is_pinned"]),
                            int(bundle["answer"].get("likes_count", 0)),
                            str(bundle["answer"].get("created_at", "")),
                        ),
                        reverse=True,
                    )
                valid_bundles = valid_bundles[offset : offset + limit]
            viewer_id = viewer.id if viewer else None
            bookmarked_ids = (
                firebase_answer_store.get_user_bookmark_set(viewer_id)
                if viewer_id
                else set()
            )
            return [
                build_firebase_qa_card_item(
                    bundle,
                    viewer_id=viewer_id,
                    bookmarked_ids=bookmarked_ids,
                )
                for bundle in valid_bundles
            ]
        except HTTPException:
            raise
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            logger.exception("Could not load Firebase creator answers.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase creator answers are temporarily unavailable.",
            ) from exc

    user = db.execute(select(User).where(User.username == clean_username)).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Creator @{clean_username} not found.")

    stmt = (
        select(Answer)
        .options(
            joinedload(Answer.question).joinedload(Question.sender),
            joinedload(Answer.author),
            joinedload(Answer.comments),
        )
        .where(Answer.author_id == user.id)
    )

    if filter_type == "media":
        stmt = stmt.where(or_(Answer.photo_url.is_not(None), Answer.audio_url.is_not(None)))

    if sort == "top":
        stmt = stmt.order_by(Answer.is_pinned.desc(), Answer.likes_count.desc(), Answer.created_at.desc())
    else:
        stmt = stmt.order_by(Answer.is_pinned.desc(), Answer.created_at.desc())

    stmt = stmt.offset(offset).limit(limit)
    answers = db.execute(stmt).unique().scalars().all()
    viewer_id = viewer.id if viewer else None
    return [build_qa_card_item(db, ans, viewer_id=viewer_id) for ans in answers]


@router.patch("/me", response_model=UserPublicProfile)
async def update_my_profile(
    payload: UserUpdateProfileRequest,
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserPublicProfile:
    update_data = payload.model_dump(exclude_unset=True)
    if isinstance(current_user, FirebaseUser):
        if update_data.get("is_online") is True:
            update_data["last_active_at"] = datetime.now(timezone.utc).isoformat()
        try:
            user = update_firebase_user(current_user.id, update_data)
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not update Firebase user profile.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is temporarily unavailable.",
            ) from exc
        except KeyError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found.",
            ) from exc
        return build_firebase_user_public_profile(
            user,
            viewer_id=user.id,
        )

    if "notification_prefs" in update_data and update_data["notification_prefs"] is not None:
        current_user.notification_prefs = json.dumps(update_data.pop("notification_prefs"))

    for field, value in update_data.items():
        setattr(current_user, field, value)
    db.commit()


@router.post("/me/username")
async def change_my_username(
    payload: dict[str, str],
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict[str, Any]:
    import re
    raw = (payload.get("username") or "").lstrip("@").strip().lower()
    if not re.match(r"^[a-z0-9_]{3,24}$", raw):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Username must be 3-24 characters (lowercase letters, numbers, underscores).",
        )
    if raw == current_user.username.lower():
        used = int(getattr(current_user, "username_changes_used", 0) or 0)
        return {"username": raw, "changes_remaining": max(0, 2 - used)}

    used = int(getattr(current_user, "username_changes_used", 0) or 0)
    if used >= 2:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You have reached the maximum of 2 username changes.",
        )

    if isinstance(current_user, FirebaseUser):
        existing = get_firebase_user_by_username(raw)
        if existing and existing.id != current_user.id:
            raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username is already taken.")
        update_firebase_user(current_user.id, {"username": raw, "username_changes_used": used + 1})
        return {"username": raw, "changes_remaining": max(0, 2 - (used + 1))}

    existing_sql = db.execute(select(User).where(User.username == raw)).scalar_one_or_none()
    if existing_sql and existing_sql.id != current_user.id:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="Username is already taken.")
    current_user.username = raw
    db.commit()
    return {"username": raw, "changes_remaining": max(0, 2 - (used + 1))}
    db.refresh(current_user)
    return build_user_public_profile(db, current_user, viewer_id=current_user.id)


class DeleteAccountPayload(BaseModel):
    password: str = Field(..., min_length=1, max_length=128)


@router.delete("/me")
async def delete_my_account(
    payload: DeleteAccountPayload,
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    from app.core.security import verify_password

    if not verify_password(payload.password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Incorrect password.",
        )
    if isinstance(current_user, FirebaseUser):
        firebase_user_store.delete_user_cascade(current_user.id)
        firebase_answer_store.invalidate_answer_cache(None, current_user.id)
        return {"deleted": True}

    db.delete(current_user)
    db.commit()
    return {"deleted": True}


@router.post("/{username}/follow")
async def toggle_follow_user(
    username: str,
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    clean_username = username.lstrip("@").strip().lower()
    if isinstance(current_user, FirebaseUser):
        try:
            target = get_user_by_username(clean_username)
            if not target:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="User not found.",
                )
            following = toggle_firebase_follow(current_user.id, target.id)
            return {"following": following, "username": target.username}
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=str(exc),
            ) from exc
        except KeyError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found.",
            ) from exc
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            logger.exception("Could not update Firebase follow relationship.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase follow service is temporarily unavailable.",
            ) from exc

    target = db.execute(select(User).where(User.username == clean_username)).scalar_one_or_none()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    if target.id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot follow yourself.")

    existing = db.execute(
        select(Follow).where(Follow.follower_id == current_user.id, Follow.following_id == target.id)
    ).scalar_one_or_none()

    if existing:
        db.delete(existing)
        db.commit()
        return {"following": False, "username": target.username}

    new_follow = Follow(follower_id=current_user.id, following_id=target.id)
    db.add(new_follow)
    db.commit()
    return {"following": True, "username": target.username}


def _compute_verification_eligibility(user: User, db: Session) -> dict:
    bio_ok = len(str(getattr(user, "bio", "") or "").strip()) >= 10
    if settings.FIREBASE_USER_STORE_ENABLED:
        answered = int(getattr(user, "answered_count", 0) or 0)
        likes = int(getattr(user, "total_likes_count", 0) or 0)
        followers = int(getattr(user, "followers_count", 0) or 0)
    else:
        answered = int(getattr(user, "answered_count", 0) or 0)
        likes = int(getattr(user, "total_likes_count", 0) or 0)
        followers = 0
    streak = int(getattr(user, "streak_days", 0) or 0)
    coins = int(getattr(user, "coins_balance", 0) or 0)

    checks = [
        {"id": "profile", "label": "Complete Profile (Bio 10+ chars)", "met": bio_ok},
        {"id": "answers", "label": f"Active Creator ({answered}/10 Published Answers)", "met": answered >= 10},
        {"id": "love", "label": f"Community Love ({likes}/25 Likes or {followers}/5 Followers)", "met": likes >= 25 or followers >= 5},
        {"id": "streak", "label": f"Consistent Streak ({streak}/3d Streak & {coins}/200 Coins)", "met": streak >= 3 and coins >= 200},
    ]
    completed = sum(1 for c in checks if c["met"])
    return {
        "eligible": completed == len(checks),
        "completed": completed,
        "total": len(checks),
        "checks": checks,
    }


@router.get("/me/verification-request")
async def get_my_verification_request(
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    from app.services import admin_ops_store

    req = admin_ops_store.get_verification_request(current_user.id)
    return {
        "is_verified": bool(getattr(current_user, "is_verified", False)),
        "eligibility": _compute_verification_eligibility(current_user, db),
        "request": req,
    }


@router.post("/me/verification-request")
async def submit_my_verification_request(
    payload: dict,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    from app.services import admin_ops_store

    if bool(getattr(current_user, "is_verified", False)):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Your account is already verified!",
        )
    elig = _compute_verification_eligibility(current_user, db)
    if not elig["eligible"]:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"Complete all 4 verification milestones first ({elig['completed']}/4 completed).",
        )
    reason = str(payload.get("reason") or "").strip()
    social_link = str(payload.get("social_link") or "").strip()
    if len(reason) < 5:
        raise HTTPException(
            status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
            detail="Please provide a short reason (at least 5 characters).",
        )
    req = admin_ops_store.submit_verification_request(
        user_id=current_user.id,
        username=current_user.username,
        display_name=current_user.display_name,
        avatar_url=getattr(current_user, "avatar_url", None),
        reason=reason,
        social_link=social_link or None,
    )
    return {"submitted": True, "request": req}


@router.get("/me/email-verification")
async def get_my_email_verification_status(
    current_user: User = Depends(get_current_user),
) -> dict:
    from app.services.email_otp_service import is_email_verified

    return {
        "email": getattr(current_user, "email", ""),
        "email_verified": is_email_verified(current_user.id),
    }


@router.post("/me/email-verification/send")
async def send_my_email_verification_code(
    current_user: User = Depends(get_current_user),
) -> dict:
    from app.core.rate_limiter import rate_limiter
    from app.services.email_otp_service import is_email_verified, send_email_otp

    if is_email_verified(current_user.id):
        return {"sent": False, "already_verified": True, "message": "Your email is already verified!"}

    allowed, retry_after = rate_limiter.check_rate_limit(
        f"email_otp:{current_user.id}", max_requests=3, window_seconds=600
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Please wait {retry_after}s before requesting another code.",
        )

    email = getattr(current_user, "email", "")
    if not email or "@" not in email:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="No valid email address is linked to this account.",
        )
    try:
        return send_email_otp(current_user.id, email, current_user.display_name)
    except Exception as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not send verification email right now. ({type(exc).__name__})",
        ) from exc


@router.post("/me/email-verification/confirm")
async def confirm_my_email_verification_code(
    payload: dict,
    current_user: User = Depends(get_current_user),
) -> dict:
    from app.services.email_otp_service import verify_email_otp

    code = str(payload.get("code") or "").strip()
    ok, msg = verify_email_otp(current_user.id, code)
    if not ok:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)
    return {"verified": True, "message": msg}
