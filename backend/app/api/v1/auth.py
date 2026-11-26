from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.v1.deps import build_user_public_profile, get_current_user
from app.core.database import get_db
from app.core.security import create_access_token, get_password_hash, verify_password
from app.models import Question, User
from app.schemas import (
    AuthTokenResponse,
    PasswordChangeRequest,
    UserLoginRequest,
    UserPublicProfile,
    UserRegisterRequest,
)

router = APIRouter(prefix="/auth", tags=["Auth"])

WELCOME_STARTER_QUESTIONS = [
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
]


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
async def register_user(payload: UserRegisterRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    existing = db.execute(
        select(User).where(or_(User.username == payload.username, User.email == payload.email.lower()))
    ).scalar_one_or_none()
    if existing:
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username or email is already registered.",
        )

    user = User(
        username=payload.username,
        display_name=payload.display_name,
        email=payload.email.lower(),
        password_hash=get_password_hash(payload.password),
        bio=payload.bio,
        active_prompt_deck=payload.active_prompt_deck,
        vibe_filter_level=payload.vibe_filter_level,
        avatar_url=f"https://api.dicebear.com/9.x/glass/svg?seed={payload.username}",
        coins_balance=150,
    )
    db.add(user)
    db.flush()

    # Seed 3 fun starter questions so every brand-new user immediately sees "You have 3 new questions :)"
    for body, tag, q_mode, hint in WELCOME_STARTER_QUESTIONS:
        db.add(
            Question(
                recipient_id=user.id,
                sender_id=None,
                is_anonymous=True,
                question_mode=q_mode,
                sender_hint=hint,
                prompt_tag=tag,
                body=body,
                toxicity_score=0.01,
                vibe_label="safe",
                vibe_reason="Welcome Icebreaker",
                status="pending",
            )
        )

    db.commit()
    db.refresh(user)

    token = create_access_token(user.id, {"username": user.username})
    return AuthTokenResponse(
        access_token=token,
        user=build_user_public_profile(db, user),
    )


@router.post("/login", response_model=AuthTokenResponse)
async def login_user(payload: UserLoginRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    ident = payload.username_or_email.strip().lower()
    user = db.execute(
        select(User).where(or_(User.username == ident, User.email == ident))
    ).scalar_one_or_none()

    if not user or not verify_password(payload.password, user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid username/email or password.",
        )

    if bool(getattr(user, "is_suspended", False)):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="This account has been suspended by platform administration.",
        )

    token = create_access_token(user.id, {"username": user.username})
    return AuthTokenResponse(
        access_token=token,
        user=build_user_public_profile(db, user),
    )


@router.get("/me", response_model=UserPublicProfile)
async def get_me(current_user: User = Depends(get_current_user), db: Session = Depends(get_db)) -> UserPublicProfile:
    return build_user_public_profile(db, current_user)


@router.post("/change-password")
async def change_password(
    payload: PasswordChangeRequest,
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    current_user.password_hash = get_password_hash(payload.new_password)
    db.commit()
    return {"updated": True, "message": "Password updated successfully."}
