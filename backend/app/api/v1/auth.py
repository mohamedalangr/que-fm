import logging
import re
import secrets

from fastapi import APIRouter, Depends, HTTPException, status
from firebase_admin import auth as firebase_admin_auth
from firebase_admin.exceptions import FirebaseError
from sqlalchemy import or_, select
from sqlalchemy.orm import Session

from app.api.v1.deps import (
    build_firebase_user_public_profile,
    build_user_public_profile,
    get_current_user,
)
from app.core.database import get_db
from app.core.config import settings
from app.core.security import create_access_token, get_password_hash, verify_password
from app.models import Question, User
from app.services.firebase_admin_app import (
    FirebaseAdminConfigurationError,
    get_firebase_admin_app,
)
from app.services.firebase_auth_bridge import create_firebase_custom_token
from app.services.firebase_user_store import (
    FirebaseUser,
    FirebaseUserConflictError,
    create_user as create_firebase_user,
    get_user_by_login,
    update_admin_user_fields,
    update_password_hash,
)
from app.schemas import (
    AuthTokenResponse,
    FirebaseCustomTokenResponse,
    ForgotPasswordRequest,
    PasswordChangeRequest,
    ResetPasswordConfirmRequest,
    SocialLoginRequest,
    UserLoginRequest,
    UserPublicProfile,
    UserRegisterRequest,
)

router = APIRouter(prefix="/auth", tags=["Auth"])
logger = logging.getLogger(__name__)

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


@router.post("/firebase-custom-token", response_model=FirebaseCustomTokenResponse)
async def create_staging_firebase_custom_token(
    current_user: User = Depends(get_current_user),
) -> FirebaseCustomTokenResponse:
    if (
        settings.ENVIRONMENT.strip().lower() != "staging"
        or not settings.FIREBASE_AUTH_BRIDGE_ENABLED
    ):
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Not found.",
        )

    try:
        token = create_firebase_custom_token(current_user.id, current_user.username)
    except FirebaseAdminConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Firebase authentication bridge is not configured.",
        ) from exc
    except FirebaseError as exc:
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail="Firebase authentication is temporarily unavailable.",
        ) from exc

    return FirebaseCustomTokenResponse(custom_token=token)


@router.post("/social-login", response_model=AuthTokenResponse)
async def social_login_with_firebase(
    payload: SocialLoginRequest,
    db: Session = Depends(get_db),
) -> AuthTokenResponse:
    """
    Verifies a Firebase Auth ID token (Google or Facebook Sign-In) via Firebase Admin SDK,
    then signs in the existing Voxa account or creates a new one with 3 starter questions + 150 Flame Coins.
    """
    try:
        app = get_firebase_admin_app()
        decoded = firebase_admin_auth.verify_id_token(
            payload.id_token,
            app=app,
            clock_skew_seconds=60,
        )
    except FirebaseAdminConfigurationError as exc:
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Firebase Admin SDK is not configured on the server.",
        ) from exc
    except Exception as exc:
        logger.warning("Firebase social-login verify_id_token failed: %s", exc)
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid or expired Google/Facebook sign-in token.",
        ) from exc

    uid = str(decoded.get("uid") or "")
    email = str(decoded.get("email") or "").strip().lower()
    if not email:
        email = f"fb_{uid[:12]}@que.fm"
    display_name = str(decoded.get("name") or email.split("@")[0] or "Que.fm User").strip()[:60]
    picture = str(decoded.get("picture") or "").strip() or None

    raw_base = (payload.preferred_username or email.split("@")[0] or "que_user").strip().lower()
    clean_base = re.sub(r"[^a-z0-9_]", "", raw_base)[:20]
    if len(clean_base) < 3 or clean_base in {"voxa_admin", "que_admin"}:
        clean_base = f"user_{uid[:6].lower()}"

    if settings.FIREBASE_USER_STORE_ENABLED:
        existing = get_user_by_login(email)
        if existing is not None:
            if existing.is_suspended:
                raise HTTPException(
                    status_code=status.HTTP_403_FORBIDDEN,
                    detail="This account has been suspended by platform administration.",
                )
            token = create_access_token(existing.id, {"username": existing.username})
            return AuthTokenResponse(
                access_token=token,
                user=build_firebase_user_public_profile(existing, viewer_id=existing.id),
            )

        from app.services import admin_ops_store

        flags = admin_ops_store.get_feature_flags()
        if flags.get("maintenance_mode"):
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Que.fm is temporarily in maintenance mode. Please try again shortly.",
            )
        if not flags.get("allow_signups", True):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="New account signups are temporarily paused by administration.",
            )

        # Create a brand-new user in Firebase RTDB
        candidate = clean_base
        created_user: FirebaseUser | None = None
        random_pw_hash = get_password_hash(secrets.token_urlsafe(24))
        for _ in range(6):
            try:
                created_user = create_firebase_user(
                    username=candidate,
                    display_name=display_name,
                    email=email,
                    password_hash=random_pw_hash,
                    bio="Ask me anything — voice or text replies.",
                    active_prompt_deck="general",
                    vibe_filter_level="balanced",
                )
                break
            except FirebaseUserConflictError:
                candidate = f"{clean_base[:18]}_{secrets.randbelow(9000) + 1000}"

        if created_user is None:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Could not allocate a unique username. Please try again.",
            )

        if picture:
            try:
                from app.services.firebase_user_store import update_user as update_firebase_user

                created_user = update_firebase_user(created_user.id, {"avatar_url": picture}) or created_user
            except Exception:
                pass

        token = create_access_token(created_user.id, {"username": created_user.username})
        return AuthTokenResponse(
            access_token=token,
            user=build_firebase_user_public_profile(created_user, viewer_id=created_user.id),
        )

    # SQLite local fallback
    existing_sql = db.execute(select(User).where(User.email == email)).scalar_one_or_none()
    if existing_sql is not None:
        if bool(getattr(existing_sql, "is_suspended", False)):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This account has been suspended by platform administration.",
            )
        token = create_access_token(existing_sql.id, {"username": existing_sql.username})
        return AuthTokenResponse(
            access_token=token,
            user=build_user_public_profile(db, existing_sql),
        )

    candidate = clean_base
    while db.execute(select(User).where(User.username == candidate)).scalar_one_or_none() is not None:
        candidate = f"{clean_base[:18]}_{secrets.randbelow(9000) + 1000}"

    new_user = User(
        username=candidate,
        display_name=display_name,
        email=email,
        password_hash=get_password_hash(secrets.token_urlsafe(24)),
        bio="Ask me anything — voice or text replies ✨",
        avatar_url=picture or f"https://api.dicebear.com/9.x/glass/svg?seed={candidate}",
        coins_balance=150,
    )
    db.add(new_user)
    db.flush()
    for body, tag, q_mode, hint in WELCOME_STARTER_QUESTIONS:
        db.add(
            Question(
                recipient_id=new_user.id,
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
    db.refresh(new_user)
    token = create_access_token(new_user.id, {"username": new_user.username})
    return AuthTokenResponse(
        access_token=token,
        user=build_user_public_profile(db, new_user),
    )


@router.post("/register", response_model=AuthTokenResponse, status_code=status.HTTP_201_CREATED)
async def register_user(payload: UserRegisterRequest, db: Session = Depends(get_db)) -> AuthTokenResponse:
    from app.core.rate_limiter import rate_limiter

    ident = payload.username.strip().lower()
    allowed, retry_after = rate_limiter.check_rate_limit(f"register:{ident}", max_requests=5, window_seconds=300)
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many registration attempts. Please wait {retry_after}s and try again.",
        )

    from app.services import admin_ops_store

    flags = admin_ops_store.get_feature_flags()
    if flags.get("maintenance_mode"):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Que.fm is temporarily in maintenance mode. Please try again shortly.",
        )
    if not flags.get("allow_signups", True):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="New account signups are temporarily paused by administration.",
        )

    if (
        payload.username.strip().lower() in {"voxa_admin", "que_admin"}
        or payload.email.strip().lower() in {"admin@voxa.fm", "admin@que.fm"}
    ):
        raise HTTPException(
            status_code=status.HTTP_409_CONFLICT,
            detail="Username or email is already registered.",
        )

    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            user = create_firebase_user(
                username=payload.username,
                display_name=payload.display_name,
                email=payload.email,
                password_hash=get_password_hash(payload.password),
                bio=payload.bio,
                active_prompt_deck=payload.active_prompt_deck,
                vibe_filter_level=payload.vibe_filter_level,
            )
        except FirebaseUserConflictError as exc:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="Username or email is already registered.",
            ) from exc
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not register user in Firebase.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is temporarily unavailable.",
            ) from exc

        # Referral Reward: +100 Flame Coins for both referrer and new user
        if payload.referred_by:
            ref_handle = payload.referred_by.strip().lstrip("@").lower()
            if ref_handle and ref_handle != user.username:
                try:
                    referrer = get_user_by_username(ref_handle)
                    if referrer is not None:
                        from app.services.firebase_user_store import update_admin_user_fields
                        update_admin_user_fields(referrer.id, {"coins_balance": referrer.coins_balance + 100})
                        user = update_admin_user_fields(user.id, {"coins_balance": user.coins_balance + 100})
                except Exception:
                    pass

        token = create_access_token(user.id, {"username": user.username})
        return AuthTokenResponse(
            access_token=token,
            user=build_firebase_user_public_profile(user),
        )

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
    from app.core.rate_limiter import rate_limiter

    ident = payload.username_or_email.strip().lower()
    allowed, retry_after = rate_limiter.check_rate_limit(
        f"login:{ident}", max_requests=10, window_seconds=300
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many login attempts. Please wait {retry_after}s and try again.",
        )
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            user = get_user_by_login(ident)
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not load user from Firebase during login.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is temporarily unavailable.",
            ) from exc

        if not user or not verify_password(payload.password, user.password_hash):
            raise HTTPException(
                status_code=status.HTTP_401_UNAUTHORIZED,
                detail="Invalid username/email or password.",
            )
        if user.is_suspended:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="This account has been suspended by platform administration.",
            )
        token = create_access_token(user.id, {"username": user.username})
        return AuthTokenResponse(
            access_token=token,
            user=build_firebase_user_public_profile(user),
        )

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
async def get_me(
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> UserPublicProfile:
    if isinstance(current_user, FirebaseUser):
        return build_firebase_user_public_profile(current_user)
    return build_user_public_profile(db, current_user)


@router.post("/change-password")
async def change_password(
    payload: PasswordChangeRequest,
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    if not verify_password(payload.current_password, current_user.password_hash):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Current password is incorrect.",
        )
    if isinstance(current_user, FirebaseUser):
        try:
            update_password_hash(
                current_user.id,
                get_password_hash(payload.new_password),
            )
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not update Firebase user password.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase user storage is temporarily unavailable.",
            ) from exc
    else:
        current_user.password_hash = get_password_hash(payload.new_password)
        db.commit()
    return {"updated": True, "message": "Password updated successfully."}


@router.post("/forgot-password")
async def request_password_reset(
    payload: ForgotPasswordRequest,
    db: Session = Depends(get_db),
) -> dict:
    from app.core.rate_limiter import rate_limiter
    from app.services.email_otp_service import send_password_reset_otp

    ident = payload.username_or_email.strip().lower()
    allowed, retry_after = rate_limiter.check_rate_limit(
        f"forgot_pw:{ident}", max_requests=4, window_seconds=600
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Please wait {retry_after}s before requesting another reset code.",
        )

    import os
    if not os.getenv("RESEND_API_KEY", "").strip() and (not settings.SMTP_USER or not settings.SMTP_PASS):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Automated email reset is not configured yet. Please contact Admin Support on the home page.",
        )

    user: User | FirebaseUser | None = None
    if settings.FIREBASE_USER_STORE_ENABLED:
        user = get_user_by_login(ident)
    else:
        user = db.execute(
            select(User).where(or_(User.username == ident, User.email == ident))
        ).scalar_one_or_none()

    generic_resp = {
        "sent": True,
        "message": "If an account with a valid email matches, a 6-digit reset code has been sent.",
    }
    email = getattr(user, "email", "") if user else ""
    if (
        not user
        or not email
        or "@" not in email
        or email.endswith("@que.fm")
        or email.endswith("@voxa.fm")
    ):
        return generic_resp

    try:
        send_password_reset_otp(user.id, email, user.display_name)
    except Exception as exc:
        logger.exception("Could not send password reset email.")
        raise HTTPException(
            status_code=status.HTTP_502_BAD_GATEWAY,
            detail=f"Could not send reset email right now. ({type(exc).__name__})",
        ) from exc

    return generic_resp


@router.post("/reset-password")
async def confirm_password_reset(
    payload: ResetPasswordConfirmRequest,
    db: Session = Depends(get_db),
) -> dict:
    from app.core.rate_limiter import rate_limiter
    from app.services.email_otp_service import verify_password_reset_otp

    ident = payload.username_or_email.strip().lower()
    allowed, retry_after = rate_limiter.check_rate_limit(
        f"reset_pw:{ident}", max_requests=6, window_seconds=600
    )
    if not allowed:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Too many attempts. Please wait {retry_after}s and try again.",
        )

    user: User | FirebaseUser | None = None
    if settings.FIREBASE_USER_STORE_ENABLED:
        user = get_user_by_login(ident)
    else:
        user = db.execute(
            select(User).where(or_(User.username == ident, User.email == ident))
        ).scalar_one_or_none()

    if not user:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Invalid reset code or account.",
        )

    ok, msg = verify_password_reset_otp(user.id, payload.code)
    if not ok:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=msg)

    new_hash = get_password_hash(payload.new_password)
    if isinstance(user, FirebaseUser):
        update_password_hash(user.id, new_hash)
    else:
        user.password_hash = new_hash
        db.commit()

    return {"reset": True, "message": "Password reset successfully! You can now log in."}
