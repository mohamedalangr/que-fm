import random
import re
import logging
import uuid
from datetime import datetime, timezone
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from firebase_admin.exceptions import FirebaseError
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.v1.deps import (
    extract_versus_options,
    get_current_user,
    get_optional_current_user,
)
from app.core.config import settings
from app.core.database import get_db
from app.core.events import event_bus
from app.core.rate_limiter import rate_limiter
from app.core.security import compute_sender_fingerprint
from app.models import BlockedFingerprint, Follow, Question, User
from app.schemas import (
    QuestionCreateRequest,
    QuestionInboxItem,
    QuestionSubmittedResponse,
    SenderPreview,
)
from app.services import admin_ops_store
from app.services.vibe_shield import evaluate_question_vibe
from app.services.firebase_admin_app import FirebaseAdminConfigurationError
from app.services.firebase_question_store import (
    FirebaseQuestion,
    block_fingerprint,
    count_fingerprint_questions,
    create_question as create_firebase_question,
    is_fingerprint_blocked,
    list_user_questions,
    clear_blocked_questions as clear_firebase_blocked_questions,
    get_question as get_firebase_question,
    refund_user_coins,
    spend_user_coins,
    update_question_status as update_firebase_question_status,
)
from app.services.firebase_user_store import (
    FirebaseUser,
    get_user_by_id,
    get_user_by_username,
    is_following as is_firebase_following,
    list_users as list_firebase_users,
)

router = APIRouter(prefix="/questions", tags=["Questions & Inbox"])
logger = logging.getLogger(__name__)


def _detect_device_clue(user_agent: str) -> str:
    ua = user_agent.lower()
    if "instagram" in ua:
        return "Instagram Story Link"
    if "tiktok" in ua:
        return "TikTok Bio Link"
    if "whatsapp" in ua:
        return "WhatsApp Status Link"
    if "iphone" in ua or "ipad" in ua or "ios" in ua:
        return "Sent from iPhone"
    if "android" in ua:
        return "Sent from Android"
    return "Sent from Web Browser"


def _build_safe_clues(
    db: Session,
    recipient_id: str,
    sender_id: Optional[str],
    fingerprint: Optional[str],
    sender_hint: Optional[str],
    vibe_label: str,
) -> list[str]:
    """
    Generates free, privacy-safe 'Vibe Clues' for anonymous questions (the ethical alternative to paid hints):
    1. Platform / Source clue (e.g. Sent from iPhone / Web Browser / Instagram Story)
    2. Repeat Asker count (how many times this anonymous fingerprint has asked this creator)
    3. Mutual Follower badge (if a signed-in follower asked anonymously, reveal 'Follows you' without exposing identity!)
    4. Vibe Shield verification badge
    """
    clues: list[str] = []
    if sender_hint:
        clues.append(sender_hint)

    if fingerprint:
        repeat_count = (
            db.execute(
                select(func.count(Question.id)).where(
                    Question.recipient_id == recipient_id,
                    Question.sender_fingerprint == fingerprint,
                )
            ).scalar()
            or 1
        )
        if repeat_count > 1:
            clues.append(f"Repeat Asker ({repeat_count}x)")
        else:
            clues.append("First-time Asker")

    if sender_id:
        follows_creator = db.execute(
            select(Follow).where(
                Follow.follower_id == sender_id,
                Follow.following_id == recipient_id,
            )
        ).scalar_one_or_none()
        if follows_creator:
            clues.append("Follows you")

    clues.append(f"Vibe Shield: {vibe_label.upper()}")
    return clues


def _build_firebase_safe_clues(
    question: FirebaseQuestion,
) -> list[str]:
    clues: list[str] = []
    if question.sender_hint:
        clues.append(question.sender_hint)
    if question.sender_fingerprint:
        repeat_count = count_fingerprint_questions(
            question.recipient_id,
            question.sender_fingerprint,
        )
        if repeat_count > 1:
            clues.append(f"Repeat Asker ({repeat_count}x)")
        else:
            clues.append("First-time Asker")
    if question.sender_id and is_firebase_following(
        question.sender_id, question.recipient_id
    ):
        clues.append("Follows you")
    clues.append(f"Vibe Shield: {question.vibe_label.upper()}")
    return clues


def _firebase_question_item(question: FirebaseQuestion) -> QuestionInboxItem:
    sender_preview = None
    if not question.is_anonymous and question.sender_id:
        sender = get_user_by_id(question.sender_id)
        if sender:
            sender_preview = SenderPreview(
                id=sender.id,
                username=sender.username,
                display_name=sender.display_name,
                avatar_url=sender.avatar_url,
            )
    opt_a, opt_b = extract_versus_options(question)
    return QuestionInboxItem(
        id=question.id,
        recipient_id=question.recipient_id,
        is_anonymous=question.is_anonymous,
        question_mode=question.question_mode,  # type: ignore[arg-type]
        is_super_ask=question.is_super_ask,
        poll_option_a=opt_a,
        poll_option_b=opt_b,
        sender=sender_preview,
        sender_fingerprint_short=(
            question.sender_fingerprint[:10]
            if question.sender_fingerprint
            else None
        ),
        sender_hint=question.sender_hint,
        safe_clues=_build_firebase_safe_clues(question),
        prompt_tag=question.prompt_tag,
        body=question.body,
        toxicity_score=question.toxicity_score,
        vibe_label=question.vibe_label,
        vibe_reason=question.vibe_reason,
        status=question.status,  # type: ignore[arg-type]
        created_at=question.created_at,
    )


def _firebase_question_record(
    *,
    recipient_id: str,
    sender_id: Optional[str],
    is_anonymous: bool,
    question_mode: str,
    is_super_ask: bool,
    poll_option_a: Optional[str],
    poll_option_b: Optional[str],
    sender_fingerprint: Optional[str],
    sender_hint: Optional[str],
    prompt_tag: Optional[str],
    body: str,
    toxicity_score: float,
    vibe_label: str,
    vibe_reason: Optional[str],
    question_status: str,
) -> dict:
    return {
        "id": str(uuid.uuid4()),
        "recipient_id": recipient_id,
        "sender_id": sender_id,
        "is_anonymous": is_anonymous,
        "question_mode": question_mode,
        "is_super_ask": is_super_ask,
        "poll_option_a": poll_option_a,
        "poll_option_b": poll_option_b,
        "sender_fingerprint": sender_fingerprint,
        "sender_hint": sender_hint,
        "prompt_tag": prompt_tag,
        "body": body,
        "toxicity_score": toxicity_score,
        "vibe_label": vibe_label,
        "vibe_reason": vibe_reason,
        "status": question_status,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }


def _submit_firebase_question(
    payload: QuestionCreateRequest,
    request: Request,
    current_user: Optional[User | FirebaseUser],
) -> QuestionSubmittedResponse:
    clean_username = payload.recipient_username.lstrip("@").strip().lower()
    recipient = get_user_by_username(clean_username)
    if not recipient:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail=f"Creator @{clean_username} not found.",
        )

    is_anon = payload.is_anonymous or current_user is None
    if is_anon and not recipient.allow_anonymous:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"@{recipient.username} currently accepts questions from signed-in users only.",
        )

    client_ip = request.client.host if request.client else "127.0.0.1"
    user_agent = request.headers.get("user-agent", "voxa-client")
    fingerprint = compute_sender_fingerprint(
        client_ip,
        user_agent,
        payload.client_device_id or "",
    )
    if is_fingerprint_blocked(recipient.id, fingerprint) or admin_ops_store.is_fingerprint_globally_banned(fingerprint):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are unable to send questions to this profile.",
        )

    allowed_rate, retry_after = rate_limiter.check_rate_limit(f"ask:{fingerprint}")
    if not allowed_rate:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Rate limit reached. Please wait {retry_after}s before sending another question.",
        )

    vibe_eval = evaluate_question_vibe(payload.body, recipient.vibe_filter_level)
    question_status = "pending" if vibe_eval.allowed else "blocked"
    vibe_label = vibe_eval.vibe_label
    vibe_reason = vibe_eval.reason
    vibe_passed = vibe_eval.allowed
    raw_muted = recipient.muted_words or ""
    if vibe_passed and raw_muted.strip():
        body_lower = payload.body.lower()
        for raw_word in raw_muted.split(","):
            word = raw_word.strip().lower()
            if len(word) >= 2 and word in body_lower:
                question_status = "blocked"
                vibe_label = "muted"
                vibe_reason = f"Filtered by creator's muted word: {word}"
                vibe_passed = False
                break

    device_clue = _detect_device_clue(user_agent)
    hint = payload.sender_hint or device_clue
    opt_a = payload.poll_option_a
    opt_b = payload.poll_option_b
    question_mode = payload.question_mode
    if not (opt_a and opt_b) and (
        question_mode == "versus" or " vs " in payload.body.lower()
    ):
        parts = re.split(
            r"\s+vs\.?\s+",
            payload.body,
            maxsplit=1,
            flags=re.IGNORECASE,
        )
        if len(parts) == 2:
            opt_a = parts[0].split(":")[-1].strip(" ?\"'")[:45]
            opt_b = re.split(r"[\—\-\?\!]", parts[1])[0].strip(" ?\"'")[:45]
            question_mode = "versus"

    is_super_ask = payload.is_super_ask
    super_cost = 25
    charged = False
    if is_super_ask and vibe_passed and current_user is not None:
        charged = spend_user_coins(current_user.id, super_cost)
        if not charged:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"You need {super_cost} 🔥 Flame Coins to send a VIP Super Ask.",
            )

    record = _firebase_question_record(
        recipient_id=recipient.id,
        sender_id=current_user.id if current_user else None,
        is_anonymous=is_anon,
        question_mode=question_mode,
        is_super_ask=is_super_ask,
        poll_option_a=opt_a,
        poll_option_b=opt_b,
        sender_fingerprint=fingerprint,
        sender_hint=f"👑 VIP Super Ask • {hint}" if is_super_ask else hint,
        prompt_tag=payload.prompt_tag or "general",
        body=payload.body,
        toxicity_score=vibe_eval.toxicity_score,
        vibe_label=vibe_label,
        vibe_reason=vibe_reason,
        question_status=question_status,
    )
    try:
        question = create_firebase_question(record)
    except Exception:
        if charged and current_user:
            refund_user_coins(current_user.id, super_cost)
        raise

    shoutout_count = 1
    if question_mode == "shoutout" and vibe_passed:
        others = [
            user
            for user in list_firebase_users()
            if user.id != recipient.id
            and user.allow_anonymous
            and (current_user is None or user.id != current_user.id)
        ]
        others.sort(key=lambda user: user.created_at, reverse=True)
        for other in others[:4]:
            shoutout_record = dict(record)
            shoutout_record.update(
                {
                    "id": str(uuid.uuid4()),
                    "recipient_id": other.id,
                    "question_mode": "shoutout",
                    "sender_hint": f"👋 Community Shoutout • {device_clue}",
                }
            )
            create_firebase_question(shoutout_record)
            shoutout_count += 1

    if vibe_passed:
        event_bus.publish(
            recipient.id,
            "new_question",
            {
                "question_id": question.id,
                "body": question.body[:90],
                "is_super_ask": is_super_ask,
                "question_mode": question_mode,
            },
        )
    message = (
        f"👑 VIP Super Ask pinned to the top of @{recipient.username}'s inbox!"
        if is_super_ask and vibe_passed
        else f"👋 Shoutout broadcasted to {shoutout_count} active people nearby!"
        if question_mode == "shoutout" and vibe_passed and shoutout_count > 1
        else f"Delivered to @{recipient.username}'s inbox!"
        if vibe_passed
        else f"Shielded by @{recipient.username}'s Vibe Filter ({vibe_reason})"
    )
    return QuestionSubmittedResponse(
        id=question.id,
        recipient_username=recipient.username,
        status=question.status,  # type: ignore[arg-type]
        vibe_shield_passed=vibe_passed,
        vibe_label=vibe_label,
        toxicity_score=vibe_eval.toxicity_score,
        is_super_ask=is_super_ask,
        shoutout_recipients_count=shoutout_count,
        message=message,
        created_at=question.created_at,
    )


@router.post("", response_model=QuestionSubmittedResponse, status_code=status.HTTP_201_CREATED)
async def submit_question(
    payload: QuestionCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User | FirebaseUser] = Depends(get_optional_current_user),
) -> QuestionSubmittedResponse:
    from app.services import admin_ops_store

    if admin_ops_store.get_feature_flags().get("maintenance_mode") and not bool(
        getattr(current_user, "is_admin", False)
    ):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Que.fm is temporarily in maintenance mode. Please try again shortly.",
        )

    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            return _submit_firebase_question(payload, request, current_user)
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase question storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not submit question to Firebase.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase question storage is temporarily unavailable.",
            ) from exc

    clean_username = payload.recipient_username.lstrip("@").strip().lower()
    recipient = db.execute(select(User).where(User.username == clean_username)).scalar_one_or_none()
    if not recipient:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=f"Creator @{clean_username} not found.")

    is_anon = payload.is_anonymous or (current_user is None)
    if is_anon and not recipient.allow_anonymous:
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail=f"@{recipient.username} currently accepts questions from signed-in users only.",
        )

    client_ip = request.client.host if request.client else "127.0.0.1"
    user_agent = request.headers.get("user-agent", "voxa-client")
    fingerprint = compute_sender_fingerprint(client_ip, user_agent, payload.client_device_id or "")

    is_blocked = db.execute(
        select(BlockedFingerprint).where(
            BlockedFingerprint.user_id == recipient.id,
            BlockedFingerprint.fingerprint == fingerprint,
        )
    ).scalar_one_or_none()
    if is_blocked or admin_ops_store.is_fingerprint_globally_banned(fingerprint):
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="You are unable to send questions to this profile.",
        )

    allowed_rate, retry_after = rate_limiter.check_rate_limit(f"ask:{fingerprint}")
    if not allowed_rate:
        raise HTTPException(
            status_code=status.HTTP_429_TOO_MANY_REQUESTS,
            detail=f"Rate limit reached. Please wait {retry_after}s before sending another question.",
        )

    vibe_eval = evaluate_question_vibe(payload.body, recipient.vibe_filter_level)
    question_status = "pending" if vibe_eval.allowed else "blocked"
    vibe_label = vibe_eval.vibe_label
    vibe_reason = vibe_eval.reason
    vibe_passed = vibe_eval.allowed

    # Check creator-defined custom muted words (Personal Vibe Shield)
    raw_muted = getattr(recipient, "muted_words", None) or ""
    if vibe_passed and raw_muted.strip():
        body_lower = payload.body.lower()
        for raw_w in raw_muted.split(","):
            w = raw_w.strip().lower()
            if len(w) >= 2 and w in body_lower:
                question_status = "blocked"
                vibe_label = "muted"
                vibe_reason = f"Filtered by creator's muted word: {w}"
                vibe_passed = False
                break

    device_clue = _detect_device_clue(user_agent)
    hint = payload.sender_hint or device_clue

    # Parse Versus Poll options if mode == 'versus' or ' vs ' in body
    opt_a = payload.poll_option_a
    opt_b = payload.poll_option_b
    q_mode = payload.question_mode
    if not (opt_a and opt_b) and (q_mode == "versus" or " vs " in payload.body.lower()):
        parts = re.split(r"\s+vs\.?\s+", payload.body, maxsplit=1, flags=re.IGNORECASE)
        if len(parts) == 2:
            opt_a = parts[0].split(":")[-1].strip(" ?\"'")[:45]
            opt_b = re.split(r"[\—\-\?\!]", parts[1])[0].strip(" ?\"'")[:45]
            q_mode = "versus"

    is_super_ask = bool(getattr(payload, "is_super_ask", False))
    if is_super_ask and vibe_passed:
        super_cost = 25
        if current_user is not None:
            asker_bal = int(getattr(current_user, "coins_balance", 150) or 150)
            if asker_bal < super_cost:
                raise HTTPException(
                    status_code=status.HTTP_400_BAD_REQUEST,
                    detail=f"You need {super_cost} 🔥 Flame Coins to send a VIP Super Ask.",
                )
            current_user.coins_balance = asker_bal - super_cost

    question = Question(
        recipient_id=recipient.id,
        sender_id=current_user.id if current_user else None,
        is_anonymous=is_anon,
        question_mode=q_mode,
        is_super_ask=is_super_ask,
        poll_option_a=opt_a,
        poll_option_b=opt_b,
        sender_fingerprint=fingerprint,
        sender_hint=f"👑 VIP Super Ask • {hint}" if is_super_ask else hint,
        prompt_tag=payload.prompt_tag or "general",
        body=payload.body,
        toxicity_score=vibe_eval.toxicity_score,
        vibe_label=vibe_label,
        vibe_reason=vibe_reason,
        status=question_status,
    )
    db.add(question)

    # Feature 3: Community Broadcast Shoutouts ('👋 Ask people')
    # When question_mode == 'shoutout' and passes Vibe Shield, broadcast to up to 5 active community creators!
    shoutout_count = 1
    if q_mode == "shoutout" and vibe_passed:
        other_creators = (
            db.execute(
                select(User)
                .where(User.id != recipient.id, User.allow_anonymous.is_(True))
                .order_by(User.created_at.desc())
                .limit(4)
            )
            .scalars()
            .all()
        )
        for oc in other_creators:
            if current_user and oc.id == current_user.id:
                continue
            db.add(
                Question(
                    recipient_id=oc.id,
                    sender_id=current_user.id if current_user else None,
                    is_anonymous=is_anon,
                    question_mode="shoutout",
                    poll_option_a=opt_a,
                    poll_option_b=opt_b,
                    sender_fingerprint=fingerprint,
                    sender_hint=f"👋 Community Shoutout • {device_clue}",
                    prompt_tag=payload.prompt_tag or "general",
                    body=payload.body,
                    toxicity_score=vibe_eval.toxicity_score,
                    vibe_label=vibe_eval.vibe_label,
                    vibe_reason=vibe_eval.reason,
                    status="pending",
                )
            )
            shoutout_count += 1

    db.commit()
    db.refresh(question)

    if vibe_passed:
        event_bus.publish(
            recipient.id,
            "new_question",
            {
                "question_id": question.id,
                "body": question.body[:90],
                "is_super_ask": is_super_ask,
                "question_mode": q_mode,
            },
        )

    msg = (
        f"👑 VIP Super Ask pinned to the top of @{recipient.username}'s inbox!"
        if (is_super_ask and vibe_passed)
        else f"👋 Shoutout broadcasted to {shoutout_count} active people nearby!"
        if (q_mode == "shoutout" and vibe_passed and shoutout_count > 1)
        else f"Delivered to @{recipient.username}'s inbox!"
        if vibe_passed
        else f"Shielded by @{recipient.username}'s Vibe Filter ({vibe_reason})"
    )

    return QuestionSubmittedResponse(
        id=question.id,
        recipient_username=recipient.username,
        status=question.status,  # type: ignore[arg-type]
        vibe_shield_passed=vibe_passed,
        vibe_label=vibe_label,
        toxicity_score=vibe_eval.toxicity_score,
        is_super_ask=is_super_ask,
        shoutout_recipients_count=shoutout_count,
        message=msg,
        created_at=question.created_at,
    )


@router.get("/inbox", response_model=list[QuestionInboxItem])
async def get_my_inbox(
    status_filter: Optional[str] = Query(default="pending", description="pending, answered, hidden, blocked, or all"),
    mode_filter: Optional[str] = Query(default=None, description="friend, shoutout, versus, or personal"),
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[QuestionInboxItem]:
    if isinstance(current_user, FirebaseUser):
        try:
            questions = list_user_questions(
                current_user.id,
                status_filter=status_filter,
                mode_filter=mode_filter,
            )
            return [_firebase_question_item(question) for question in questions]
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase question storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not load Firebase question inbox.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase question storage is temporarily unavailable.",
            ) from exc

    stmt = (
        select(Question)
        .options(joinedload(Question.sender))
        .where(Question.recipient_id == current_user.id)
    )
    if status_filter and status_filter != "all":
        stmt = stmt.where(Question.status == status_filter)

    if mode_filter and mode_filter != "all":
        if mode_filter == "personal":
            stmt = stmt.where(Question.is_anonymous.is_(False))
        elif mode_filter == "vip":
            stmt = stmt.where(Question.is_super_ask.is_(True))
        else:
            stmt = stmt.where(Question.question_mode == mode_filter)

    stmt = stmt.order_by(Question.is_super_ask.desc(), Question.created_at.desc())
    questions = db.execute(stmt).scalars().all()

    items: list[QuestionInboxItem] = []
    for q in questions:
        sender_preview = None
        if not q.is_anonymous and q.sender:
            sender_preview = SenderPreview(
                id=q.sender.id,
                username=q.sender.username,
                display_name=q.sender.display_name,
                avatar_url=q.sender.avatar_url,
            )

        opt_a, opt_b = extract_versus_options(q)
        safe_clues = _build_safe_clues(
            db=db,
            recipient_id=current_user.id,
            sender_id=q.sender_id,
            fingerprint=q.sender_fingerprint,
            sender_hint=q.sender_hint,
            vibe_label=q.vibe_label,
        )

        items.append(
            QuestionInboxItem(
                id=q.id,
                recipient_id=q.recipient_id,
                is_anonymous=q.is_anonymous,
                question_mode=(getattr(q, "question_mode", "friend") or "friend"),  # type: ignore[arg-type]
                is_super_ask=bool(getattr(q, "is_super_ask", False)),
                poll_option_a=opt_a,
                poll_option_b=opt_b,
                sender=sender_preview,
                sender_fingerprint_short=q.sender_fingerprint[:10] if q.sender_fingerprint else None,
                sender_hint=q.sender_hint,
                safe_clues=safe_clues,
                prompt_tag=q.prompt_tag,
                body=q.body,
                toxicity_score=q.toxicity_score,
                vibe_label=q.vibe_label,
                vibe_reason=q.vibe_reason,
                status=q.status,  # type: ignore[arg-type]
                created_at=q.created_at,
            )
        )
    return items


@router.delete("/inbox/clear-blocked")
async def clear_my_blocked_questions(
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """
    Permanently clears all filtered/blocked spam questions from the creator's inbox.
    """
    if isinstance(current_user, FirebaseUser):
        try:
            count = clear_firebase_blocked_questions(current_user.id)
            return {
                "cleared": True,
                "deleted_count": count,
                "message": f"Cleared {count} filtered spam questions from your inbox.",
            }
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase question storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not clear Firebase blocked questions.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase question storage is temporarily unavailable.",
            ) from exc

    blocked_items = (
        db.execute(
            select(Question).where(
                Question.recipient_id == current_user.id,
                Question.status == "blocked",
            )
        )
        .scalars()
        .all()
    )
    count = len(blocked_items)
    for item in blocked_items:
        db.delete(item)
    db.commit()
    return {
        "cleared": True,
        "deleted_count": count,
        "message": f"Cleared {count} filtered spam questions from your inbox.",
    }


@router.patch("/{question_id}/status")
async def update_question_status(
    question_id: str,
    new_status: str = Query(..., pattern="^(pending|hidden|blocked)$"),
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    if isinstance(current_user, FirebaseUser):
        try:
            question = update_firebase_question_status(
                question_id,
                current_user.id,
                new_status,
            )
            if not question:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Question not found in your inbox.",
                )
            return {"id": question.id, "status": question.status}
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase question storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not update Firebase question status.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase question storage is temporarily unavailable.",
            ) from exc

    question = db.execute(
        select(Question).where(Question.id == question_id, Question.recipient_id == current_user.id)
    ).scalar_one_or_none()
    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found in your inbox.")

    question.status = new_status
    db.commit()
    return {"id": question.id, "status": question.status}


@router.post("/{question_id}/block-sender")
async def block_anonymous_sender(
    question_id: str,
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    if isinstance(current_user, FirebaseUser):
        try:
            question = get_firebase_question(question_id)
            if not question or question.recipient_id != current_user.id:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Question not found.",
                )
            fingerprint = question.sender_fingerprint
            if not fingerprint:
                update_firebase_question_status(
                    question.id,
                    current_user.id,
                    "blocked",
                )
                return {"blocked": True, "fingerprint_short": None}
            count = block_fingerprint(
                current_user.id,
                fingerprint,
                f"Blocked from question: {question.body[:60]}",
            )
            return {
                "blocked": True,
                "fingerprint_short": fingerprint[:10],
                "blocked_questions_count": count,
            }
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase question storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not block Firebase question sender.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase question storage is temporarily unavailable.",
            ) from exc

    question = db.execute(
        select(Question).where(Question.id == question_id, Question.recipient_id == current_user.id)
    ).scalar_one_or_none()
    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found.")

    fp = question.sender_fingerprint
    if not fp:
        question.status = "blocked"
        db.commit()
        return {"blocked": True, "fingerprint_short": None}

    existing = db.execute(
        select(BlockedFingerprint).where(
            BlockedFingerprint.user_id == current_user.id,
            BlockedFingerprint.fingerprint == fp,
        )
    ).scalar_one_or_none()

    if not existing:
        db.add(
            BlockedFingerprint(
                user_id=current_user.id,
                fingerprint=fp,
                reason=f"Blocked from question: {question.body[:60]}",
            )
        )

    matching_questions = (
        db.execute(
            select(Question).where(
                Question.recipient_id == current_user.id,
                Question.sender_fingerprint == fp,
            )
        )
        .scalars()
        .all()
    )
    for mq in matching_questions:
        if mq.status == "pending":
            mq.status = "blocked"

    db.commit()
    return {"blocked": True, "fingerprint_short": fp[:10], "blocked_questions_count": len(matching_questions)}


RANDOM_COMMUNITY_PROMPTS = [
    ("If you could teleport anywhere tonight for 2 hours, where would you go?", "late_night", "friend", None, None),
    ("What is a song you never skip no matter how many times you hear it?", "general", "shoutout", None, None),
    ("Voice notes vs Texting — which one shows someone's real personality better?", "hot_takes", "versus", "Voice notes 🎙️", "Texting 💬"),
    ("Coffee vs Matcha — which one wins forever?", "hot_takes", "versus", "Coffee ☕", "Matcha 🍵"),
    ("What is one skill or project you're proud of building recently?", "tech_career", "friend", None, None),
    ("How many times have you fallen in love?", "late_night", "friend", None, None),
    ("Late night owl vs Early morning riser — which side are you on?", "late_night", "versus", "Night Owl 🌙", "Early Riser ☀️"),
]


@router.post("/random", response_model=QuestionInboxItem, status_code=status.HTTP_201_CREATED)
async def receive_random_icebreaker_question(
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QuestionInboxItem:
    if isinstance(current_user, FirebaseUser):
        try:
            existing_bodies = {
                question.body
                for question in list_user_questions(
                    current_user.id,
                    status_filter="pending",
                )
            }
            candidates = [
                prompt
                for prompt in RANDOM_COMMUNITY_PROMPTS
                if prompt[0] not in existing_bodies
            ] or RANDOM_COMMUNITY_PROMPTS
            body, tag, question_mode, opt_a, opt_b = random.choice(candidates)
            record = _firebase_question_record(
                recipient_id=current_user.id,
                sender_id=None,
                is_anonymous=True,
                question_mode=question_mode,
                is_super_ask=False,
                poll_option_a=opt_a,
                poll_option_b=opt_b,
                sender_fingerprint=None,
                sender_hint="🎲 Random Icebreaker • Voxa",
                prompt_tag=tag,
                body=body,
                toxicity_score=0.01,
                vibe_label="safe",
                vibe_reason="Random Icebreaker Prompt",
                question_status="pending",
            )
            question = create_firebase_question(record)
            item = _firebase_question_item(question)
            item.sender_fingerprint_short = "icebreaker"
            return item
        except FirebaseAdminConfigurationError as exc:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase question storage is not configured.",
            ) from exc
        except FirebaseError as exc:
            logger.exception("Could not create Firebase random icebreaker.")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail="Firebase question storage is temporarily unavailable.",
            ) from exc

    existing_bodies = set(
        db.execute(
            select(Question.body).where(Question.recipient_id == current_user.id, Question.status == "pending")
        )
        .scalars()
        .all()
    )
    candidates = [p for p in RANDOM_COMMUNITY_PROMPTS if p[0] not in existing_bodies] or RANDOM_COMMUNITY_PROMPTS
    body, tag, q_mode, opt_a, opt_b = random.choice(candidates)

    q = Question(
        recipient_id=current_user.id,
        sender_id=None,
        is_anonymous=True,
        question_mode=q_mode,
        poll_option_a=opt_a,
        poll_option_b=opt_b,
        sender_hint="🎲 Random Icebreaker • Voxa",
        prompt_tag=tag,
        body=body,
        toxicity_score=0.01,
        vibe_label="safe",
        vibe_reason="Random Icebreaker Prompt",
        status="pending",
    )
    db.add(q)
    db.commit()
    db.refresh(q)

    return QuestionInboxItem(
        id=q.id,
        recipient_id=q.recipient_id,
        is_anonymous=True,
        question_mode=q_mode,  # type: ignore[arg-type]
        poll_option_a=opt_a,
        poll_option_b=opt_b,
        sender=None,
        sender_fingerprint_short="icebreaker",
        sender_hint=q.sender_hint,
        safe_clues=["📍 🎲 Random Icebreaker • Voxa", "🛡️ Vibe Shield: SAFE"],
        prompt_tag=q.prompt_tag,
        body=q.body,
        toxicity_score=q.toxicity_score,
        vibe_label=q.vibe_label,
        vibe_reason=q.vibe_reason,
        status="pending",
        created_at=q.created_at,
    )
