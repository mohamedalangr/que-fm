import random
import re
from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from sqlalchemy import func, select
from sqlalchemy.orm import Session, joinedload

from app.api.v1.deps import extract_versus_options, get_current_user, get_optional_current_user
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
from app.services.vibe_shield import evaluate_question_vibe

router = APIRouter(prefix="/questions", tags=["Questions & Inbox"])


def _detect_device_clue(user_agent: str) -> str:
    ua = user_agent.lower()
    if "instagram" in ua:
        return "📱 Instagram Story Link"
    if "tiktok" in ua:
        return "🎵 TikTok Bio Link"
    if "whatsapp" in ua:
        return "💬 WhatsApp Status Link"
    if "iphone" in ua or "ipad" in ua or "ios" in ua:
        return "🍎 Sent from iPhone"
    if "android" in ua:
        return "🤖 Sent from Android"
    return "💻 Sent from Web Browser"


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
        clues.append(f"📍 {sender_hint}")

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
            clues.append(f"🔁 Repeat Asker ({repeat_count}× questions)")
        else:
            clues.append("✨ First-time Asker")

    if sender_id:
        follows_creator = db.execute(
            select(Follow).where(
                Follow.follower_id == sender_id,
                Follow.following_id == recipient_id,
            )
        ).scalar_one_or_none()
        if follows_creator:
            clues.append("🤝 Mutual Follower (Follows you)")

    clues.append(f"🛡️ Vibe Shield: {vibe_label.upper()}")
    return clues


@router.post("", response_model=QuestionSubmittedResponse, status_code=status.HTTP_201_CREATED)
async def submit_question(
    payload: QuestionCreateRequest,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User] = Depends(get_optional_current_user),
) -> QuestionSubmittedResponse:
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
    if is_blocked:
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[QuestionInboxItem]:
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """
    Permanently clears all filtered/blocked spam questions from the creator's inbox.
    """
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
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
    current_user: User = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QuestionInboxItem:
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
