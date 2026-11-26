import json
import re
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.v1.deps import (
    build_qa_card_item,
    build_user_public_profile,
    get_current_user,
    get_optional_current_user,
)
from app.core.database import get_db
from app.models import Answer, Follow, Question, User
from app.schemas import (
    CreatorAnalyticsResponse,
    DailyClaimResponse,
    QACardItem,
    UserPublicProfile,
    UserUpdateProfileRequest,
)

router = APIRouter(prefix="/users", tags=["Users & Profiles"])


@router.get("", response_model=list[UserPublicProfile])
async def list_featured_creators(
    q: Optional[str] = Query(default=None, description="Optional search query for username or display name"),
    db: Session = Depends(get_db),
    viewer: Optional[User] = Depends(get_optional_current_user),
) -> list[UserPublicProfile]:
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[UserPublicProfile]:
    """
    Returns ONLY the list of creators that the signed-in user follows.
    (Followers who follow you remain strictly private and anonymous.)
    """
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserPublicProfile:
    """
    Spend 50 Flame Coins (🔥) to feature/boost the creator's profile to #1 on the Community Wall Leaderboard.
    """
    cost = 50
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> DailyClaimResponse:
    """
    Daily Check-In Reward: Claim +15 to +50 🔥 Flame Coins once per day, scaling with the user's streak.
    """
    today_str = datetime.now(timezone.utc).strftime("%Y-%m-%d")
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

    new_streak = streak + 1
    reward = min(50, 15 + (new_streak * 5))
    current_user.streak_days = new_streak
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> CreatorAnalyticsResponse:
    """
    Returns Creator Insights & Wall Performance analytics for the signed-in user.
    """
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """
    Returns a complete portable JSON archive of the creator's profile, answers, and inbox questions.
    """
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
        "platform": "Voxa.fm",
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
    viewer: Optional[User] = Depends(get_optional_current_user),
) -> list[UserPublicProfile]:
    """
    Secret Admirers Privacy Rule: Who followed a user is strictly private on Voxa.fm.
    No user (not even the profile owner) can inspect the identities of their followers.
    """
    raise HTTPException(
        status_code=status.HTTP_403_FORBIDDEN,
        detail="Followers list is strictly private on Voxa.fm — only the total follower count is visible.",
    )


@router.get("/{username}/answers", response_model=list[QACardItem])
async def get_user_answered_cards(
    username: str,
    sort: str = Query(default="latest", pattern="^(latest|top)$"),
    filter_type: str = Query(default="all", pattern="^(all|answers|media)$"),
    db: Session = Depends(get_db),
    viewer: Optional[User] = Depends(get_optional_current_user),
) -> list[QACardItem]:
    clean_username = username.lstrip("@").strip().lower()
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

    answers = db.execute(stmt).unique().scalars().all()
    viewer_id = viewer.id if viewer else None
    return [build_qa_card_item(db, ans, viewer_id=viewer_id) for ans in answers]


@router.patch("/me", response_model=UserPublicProfile)
async def update_my_profile(
    payload: UserUpdateProfileRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserPublicProfile:
    update_data = payload.model_dump(exclude_unset=True)
    if "notification_prefs" in update_data and update_data["notification_prefs"] is not None:
        current_user.notification_prefs = json.dumps(update_data.pop("notification_prefs"))

    for field, value in update_data.items():
        setattr(current_user, field, value)
    db.commit()
    db.refresh(current_user)
    return build_user_public_profile(db, current_user, viewer_id=current_user.id)


@router.post("/{username}/follow")
async def toggle_follow_user(
    username: str,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    clean_username = username.lstrip("@").strip().lower()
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
