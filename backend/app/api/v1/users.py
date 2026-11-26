import json
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.v1.deps import build_qa_card_item, build_user_public_profile, get_current_user
from app.core.database import get_db
from app.models import Answer, Follow, Question, User
from app.schemas import QACardItem, UserPublicProfile, UserUpdateProfileRequest

router = APIRouter(prefix="/users", tags=["Users & Profiles"])


@router.get("", response_model=list[UserPublicProfile])
async def list_featured_creators(
    q: Optional[str] = Query(default=None, description="Optional search query for username or display name"),
    db: Session = Depends(get_db),
) -> list[UserPublicProfile]:
    stmt = select(User)
    if q and q.strip():
        term = f"%{q.strip().lower()}%"
        stmt = stmt.where(or_(User.username.ilike(term), User.display_name.ilike(term)))
    stmt = stmt.order_by(User.created_at.asc()).limit(25)
    users = db.execute(stmt).scalars().all()
    return [build_user_public_profile(db, u) for u in users]


@router.get("/{username}", response_model=UserPublicProfile)
async def get_public_profile(username: str, db: Session = Depends(get_db)) -> UserPublicProfile:
    clean_username = username.lstrip("@").strip().lower()
    user = db.execute(select(User).where(User.username == clean_username)).scalar_one_or_none()
    if not user:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Creator @{clean_username} not found.")
    return build_user_public_profile(db, user)


@router.get("/{username}/answers", response_model=list[QACardItem])
async def get_user_answered_cards(
    username: str,
    sort: str = Query(default="latest", pattern="^(latest|top)$"),
    filter_type: str = Query(default="all", pattern="^(all|answers|media)$"),
    db: Session = Depends(get_db),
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
    return [build_qa_card_item(db, ans) for ans in answers]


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
    return build_user_public_profile(db, current_user)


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
