import uuid
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
from pydantic import BaseModel, Field
from sqlalchemy import func, or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.v1.deps import (
    build_firebase_qa_card_item,
    build_firebase_user_public_profile,
    build_qa_card_item,
    build_user_public_profile,
    require_admin,
)
from app.core.config import settings
from app.core.database import get_db
from app.core.security import get_password_hash
from app.models import Answer, Question, User
from app.schemas import (
    AdminModerationQuestionItem,
    AdminOverviewResponse,
    AdminUserUpdateRequest,
    QACardItem,
    UserPublicProfile,
)
from app.services import (
    admin_ops_store,
    email_otp_service,
    firebase_answer_store,
    firebase_question_store,
    firebase_user_store,
)


class AdminAnnouncementPayload(BaseModel):
    active: bool = True
    message: str = Field(default="", max_length=240)
    expires_in_hours: int = Field(default=0, ge=0, le=720)


class AdminBroadcastQuestionPayload(BaseModel):
    body: str = Field(..., min_length=4, max_length=300)
    prompt_tag: str = Field(default="general", max_length=50)
    audience: str = Field(default="all", pattern="^(all|verified|boosted|active_streaks)$")
    is_super_ask: bool = False


class AdminBanFingerprintPayload(BaseModel):
    fingerprint: str = Field(..., min_length=4, max_length=128)
    reason: str = Field(default="Abusive anonymous device", max_length=200)


class AdminResetPasswordPayload(BaseModel):
    new_password: str = Field(..., min_length=6, max_length=128)

router = APIRouter(prefix="/admin", tags=["Platform Administration & Controller"])


@router.get(
    "/overview",
    response_model=AdminOverviewResponse,
    dependencies=[Depends(require_admin)],
)
async def get_admin_overview(
    db: Session = Depends(get_db),
) -> AdminOverviewResponse:
    if settings.FIREBASE_USER_STORE_ENABLED:
        users = firebase_user_store.list_users()
        questions = firebase_question_store.list_all_questions()
        answers = [
            answer
            for answer_id in firebase_answer_store.list_public_answer_ids()
            if (answer := firebase_answer_store.get_answer_record(answer_id)) is not None
        ]
        return AdminOverviewResponse(
            total_users=len(users),
            suspended_users=sum(user.is_suspended for user in users),
            total_questions=len(questions),
            pending_questions=sum(question.status == "pending" for question in questions),
            blocked_questions=sum(question.status == "blocked" for question in questions),
            total_answers=len(answers),
            voice_answers=sum(bool(answer.get("audio_url")) for answer in answers),
            super_asks=sum(question.is_super_ask for question in questions),
            boosted_creators=sum(user.is_boosted for user in users),
        )

    total_users = db.execute(select(func.count(User.id))).scalar() or 0
    suspended_users = db.execute(select(func.count(User.id)).where(User.is_suspended.is_(True))).scalar() or 0
    total_questions = db.execute(select(func.count(Question.id))).scalar() or 0
    pending_questions = db.execute(select(func.count(Question.id)).where(Question.status == "pending")).scalar() or 0
    blocked_questions = db.execute(select(func.count(Question.id)).where(Question.status == "blocked")).scalar() or 0
    total_answers = db.execute(select(func.count(Answer.id))).scalar() or 0
    voice_answers = db.execute(select(func.count(Answer.id)).where(Answer.audio_url.is_not(None))).scalar() or 0
    super_asks = db.execute(select(func.count(Question.id)).where(Question.is_super_ask.is_(True))).scalar() or 0
    boosted_creators = db.execute(select(func.count(User.id)).where(User.is_boosted.is_(True))).scalar() or 0

    return AdminOverviewResponse(
        total_users=int(total_users),
        suspended_users=int(suspended_users),
        total_questions=int(total_questions),
        pending_questions=int(pending_questions),
        blocked_questions=int(blocked_questions),
        total_answers=int(total_answers),
        voice_answers=int(voice_answers),
        super_asks=int(super_asks),
        boosted_creators=int(boosted_creators),
    )


@router.get("/users", response_model=list[UserPublicProfile])
async def admin_list_users(
    q: Optional[str] = Query(default=None),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[UserPublicProfile]:
    if settings.FIREBASE_USER_STORE_ENABLED:
        term = q.strip().lower() if q and q.strip() else None
        users = firebase_user_store.list_users()
        if term:
            users = [
                user
                for user in users
                if term in user.username.lower()
                or term in user.display_name.lower()
                or term in user.email.lower()
            ]
        users.sort(key=lambda user: user.created_at, reverse=True)
        return [
            build_firebase_user_public_profile(user, viewer_id=admin.id)
            for user in users[:100]
        ]

    stmt = select(User)
    if q and q.strip():
        term = f"%{q.strip().lower()}%"
        stmt = stmt.where(or_(User.username.ilike(term), User.display_name.ilike(term), User.email.ilike(term)))
    stmt = stmt.order_by(User.created_at.desc()).limit(100)
    users = db.execute(stmt).scalars().all()
    return [build_user_public_profile(db, u, viewer_id=admin.id) for u in users]


@router.patch("/users/{user_id}", response_model=UserPublicProfile)
async def admin_update_user(
    user_id: str,
    payload: AdminUserUpdateRequest,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> UserPublicProfile:
    if settings.FIREBASE_USER_STORE_ENABLED:
        data = {
            key: value
            for key, value in payload.model_dump(exclude_unset=True).items()
            if value is not None
        }
        try:
            target = (
                firebase_user_store.update_admin_user_fields(user_id, data)
                if data
                else firebase_user_store.get_user_by_id(user_id)
            )
        except KeyError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found.",
            ) from exc
        if target is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found.",
            )
        if data:
            admin_ops_store.record_audit_log(
                admin.username, "update_user", f"@{target.username}", str(data)
            )
        return build_firebase_user_public_profile(target, viewer_id=admin.id)

    target = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(target, k, v)
    db.commit()
    db.refresh(target)
    if data:
        admin_ops_store.record_audit_log(
            admin.username, "update_user", f"@{target.username}", str(data)
        )
    return build_user_public_profile(db, target, viewer_id=admin.id)


@router.get("/moderation")
async def admin_get_moderation_queue(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    if settings.FIREBASE_USER_STORE_ENABLED:
        blocked_questions = [
            question
            for question in firebase_question_store.list_all_questions()
            if question.status == "blocked"
        ][:40]
        blocked_items: list[AdminModerationQuestionItem] = []
        for question in blocked_questions:
            recipient = firebase_user_store.get_user_by_id(question.recipient_id)
            blocked_items.append(
                AdminModerationQuestionItem(
                    id=question.id,
                    recipient_username=recipient.username if recipient else "unknown",
                    body=question.body,
                    vibe_label=question.vibe_label,
                    vibe_reason=question.vibe_reason,
                    sender_fingerprint=question.sender_fingerprint,
                    sender_fingerprint_short=(
                        question.sender_fingerprint[:10]
                        if question.sender_fingerprint
                        else None
                    ),
                    status=question.status,
                    is_super_ask=question.is_super_ask,
                    created_at=question.created_at,
                )
            )
        answer_ids = firebase_answer_store.list_public_answer_ids(limit=20)
        answer_cards = [
            build_firebase_qa_card_item(bundle, viewer_id=admin.id)
            for bundle in firebase_answer_store.get_answer_bundles(answer_ids)
        ]
        return {
            "blocked_questions": blocked_items,
            "recent_answers": answer_cards,
        }

    blocked_qs = (
        db.execute(
            select(Question)
            .options(joinedload(Question.recipient))
            .where(Question.status == "blocked")
            .order_by(Question.created_at.desc())
            .limit(40)
        )
        .scalars()
        .all()
    )
    blocked_items = [
        AdminModerationQuestionItem(
            id=q.id,
            recipient_username=q.recipient.username if q.recipient else "unknown",
            body=q.body,
            vibe_label=q.vibe_label,
            vibe_reason=q.vibe_reason,
            sender_fingerprint=q.sender_fingerprint,
            sender_fingerprint_short=(
                q.sender_fingerprint[:10] if q.sender_fingerprint else None
            ),
            status=q.status,
            is_super_ask=bool(getattr(q, "is_super_ask", False)),
            created_at=q.created_at,
        )
        for q in blocked_qs
    ]

    recent_answers = (
        db.execute(
            select(Answer)
            .options(
                joinedload(Answer.question).joinedload(Question.sender),
                joinedload(Answer.author),
                joinedload(Answer.comments),
            )
            .order_by(Answer.created_at.desc())
            .limit(20)
        )
        .unique()
        .scalars()
        .all()
    )
    answer_cards: list[QACardItem] = [build_qa_card_item(db, a, viewer_id=admin.id) for a in recent_answers]

    return {
        "blocked_questions": blocked_items,
        "recent_answers": answer_cards,
    }


@router.patch("/questions/{question_id}/approve")
async def admin_approve_question(
    question_id: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    if settings.FIREBASE_USER_STORE_ENABLED:
        question = firebase_question_store.approve_question(question_id)
        if question is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Question not found.",
            )
        admin_ops_store.record_audit_log(
            admin.username, "approve_question", question_id, question.body[:70]
        )
        return {"approved": True, "question_id": question_id}

    q = db.execute(select(Question).where(Question.id == question_id)).scalar_one_or_none()
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found.")
    q.status = "pending"
    q.vibe_label = "safe"
    q.vibe_reason = "Approved by Platform Controller"
    db.commit()
    admin_ops_store.record_audit_log(
        admin.username, "approve_question", question_id, q.body[:70]
    )
    return {"approved": True, "question_id": q.id}


@router.delete("/questions/{question_id}")
async def admin_delete_question(
    question_id: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    if settings.FIREBASE_USER_STORE_ENABLED:
        answer_id = firebase_answer_store.get_question_answer_id(question_id)
        if answer_id:
            firebase_answer_store.delete_answer_for_admin(str(answer_id))
        question = firebase_question_store.delete_question(question_id)
        if question is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Question not found.",
            )
        admin_ops_store.record_audit_log(
            admin.username, "delete_question", question_id, question.body[:70]
        )
        return {"deleted": True, "question_id": question_id}

    q = db.execute(select(Question).where(Question.id == question_id)).scalar_one_or_none()
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found.")
    body_preview = q.body[:70]
    db.delete(q)
    db.commit()
    admin_ops_store.record_audit_log(
        admin.username, "delete_question", question_id, body_preview
    )
    return {"deleted": True, "question_id": question_id}


@router.delete("/answers/{answer_id}")
async def admin_delete_answer(
    answer_id: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    if settings.FIREBASE_USER_STORE_ENABLED:
        if not firebase_answer_store.delete_answer_for_admin(answer_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Answer not found.",
            )
        admin_ops_store.record_audit_log(
            admin.username, "delete_answer", answer_id, "Removed Q&A from feed"
        )
        return {"deleted": True, "answer_id": answer_id}

    ans = db.execute(select(Answer).where(Answer.id == answer_id)).scalar_one_or_none()
    if not ans:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Answer not found.")
    db.delete(ans)
    db.commit()
    admin_ops_store.record_audit_log(
        admin.username, "delete_answer", answer_id, "Removed Q&A from feed"
    )
    return {"deleted": True, "answer_id": answer_id}


@router.post("/moderation/purge-blocked")
async def admin_purge_blocked_questions(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    deleted_count = 0
    if settings.FIREBASE_USER_STORE_ENABLED:
        blocked = [
            q for q in firebase_question_store.list_all_questions() if q.status == "blocked"
        ]
        for q in blocked:
            if firebase_question_store.delete_question(q.id):
                deleted_count += 1
    else:
        blocked_sql = (
            db.execute(select(Question).where(Question.status == "blocked"))
            .scalars()
            .all()
        )
        for q in blocked_sql:
            db.delete(q)
            deleted_count += 1
        db.commit()
    admin_ops_store.record_audit_log(
        admin.username, "purge_blocked_spam", f"{deleted_count} questions", "Bulk spam purge"
    )
    return {"deleted_count": deleted_count}


@router.post("/moderation/approve-all-blocked")
async def admin_approve_all_blocked_questions(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    approved_count = 0
    if settings.FIREBASE_USER_STORE_ENABLED:
        blocked = [
            q for q in firebase_question_store.list_all_questions() if q.status == "blocked"
        ]
        for q in blocked:
            if firebase_question_store.approve_question(q.id):
                approved_count += 1
    else:
        blocked_sql = (
            db.execute(select(Question).where(Question.status == "blocked"))
            .scalars()
            .all()
        )
        for q in blocked_sql:
            q.status = "pending"
            q.vibe_label = "safe"
            q.vibe_reason = "Approved by Platform Controller"
            approved_count += 1
        db.commit()
    admin_ops_store.record_audit_log(
        admin.username, "approve_all_blocked", f"{approved_count} questions", "Bulk approve"
    )
    return {"approved_count": approved_count}


@router.get("/banned-fingerprints")
async def admin_list_banned_fingerprints(
    admin: User = Depends(require_admin),
) -> list[dict]:
    return admin_ops_store.list_banned_fingerprints()


@router.post("/banned-fingerprints")
async def admin_ban_fingerprint(
    payload: AdminBanFingerprintPayload,
    admin: User = Depends(require_admin),
) -> dict:
    entry = admin_ops_store.ban_fingerprint_globally(
        payload.fingerprint, payload.reason, admin.username
    )
    admin_ops_store.record_audit_log(
        admin.username,
        "ban_fingerprint",
        entry["fingerprint_short"],
        entry["reason"],
    )
    return entry


@router.delete("/banned-fingerprints/{fingerprint}")
async def admin_unban_fingerprint(
    fingerprint: str,
    admin: User = Depends(require_admin),
) -> dict:
    unbanned = admin_ops_store.unban_fingerprint_globally(fingerprint)
    admin_ops_store.record_audit_log(
        admin.username, "unban_fingerprint", fingerprint[:10], "Removed global device ban"
    )
    return {"unbanned": unbanned, "fingerprint": fingerprint}


def _day_key(dt_val: Any) -> str:
    if isinstance(dt_val, datetime):
        return dt_val.strftime("%Y-%m-%d")
    if isinstance(dt_val, str) and len(dt_val) >= 10:
        return dt_val[:10]
    return ""


@router.get("/analytics")
async def get_admin_analytics(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Returns 7-day activity trends, content mix breakdown, and top 5 creators."""
    today = datetime.now(timezone.utc).date()
    days = [(today - timedelta(days=i)).isoformat() for i in range(6, -1, -1)]
    trends: dict[str, dict[str, Any]] = {
        d: {"date": d, "label": d[5:], "users": 0, "questions": 0, "answers": 0, "blocked": 0}
        for d in days
    }
    content_mix = {"text": 0, "voice": 0, "photo": 0, "secret": 0, "super_ask": 0}
    top_creators: list[dict[str, Any]] = []

    if settings.FIREBASE_USER_STORE_ENABLED:
        users = firebase_user_store.list_users()
        questions = firebase_question_store.list_all_questions()
        answers = [
            a
            for aid in firebase_answer_store.list_public_answer_ids()
            if (a := firebase_answer_store.get_answer_record(aid)) is not None
        ]
        for u in users:
            dk = _day_key(u.created_at)
            if dk in trends:
                trends[dk]["users"] += 1
        for q in questions:
            dk = _day_key(q.created_at)
            if dk in trends:
                trends[dk]["questions"] += 1
                if q.status == "blocked":
                    trends[dk]["blocked"] += 1
            if q.is_super_ask:
                content_mix["super_ask"] += 1
        for a in answers:
            dk = _day_key(a.get("created_at"))
            if dk in trends:
                trends[dk]["answers"] += 1
            if a.get("audio_url"):
                content_mix["voice"] += 1
            elif a.get("photo_url"):
                content_mix["photo"] += 1
            else:
                content_mix["text"] += 1
            if a.get("is_secret"):
                content_mix["secret"] += 1

        profiles = [
            build_firebase_user_public_profile(u, viewer_id=admin.id)
            for u in users
            if not u.is_admin
        ]
        profiles.sort(key=lambda p: (p.total_likes_count, p.answered_count, p.coins_balance), reverse=True)
        top_creators = [
            {
                "username": p.username,
                "display_name": p.display_name,
                "answered_count": p.answered_count,
                "total_likes_count": p.total_likes_count,
                "coins_balance": p.coins_balance,
                "streak_days": p.streak_days,
            }
            for p in profiles[:5]
        ]
    else:
        users_sql = db.execute(select(User)).scalars().all()
        questions_sql = db.execute(select(Question)).scalars().all()
        answers_sql = db.execute(select(Answer)).scalars().all()
        for u in users_sql:
            dk = _day_key(u.created_at)
            if dk in trends:
                trends[dk]["users"] += 1
        for q in questions_sql:
            dk = _day_key(q.created_at)
            if dk in trends:
                trends[dk]["questions"] += 1
                if q.status == "blocked":
                    trends[dk]["blocked"] += 1
            if bool(getattr(q, "is_super_ask", False)):
                content_mix["super_ask"] += 1
        for a in answers_sql:
            dk = _day_key(a.created_at)
            if dk in trends:
                trends[dk]["answers"] += 1
            if a.audio_url:
                content_mix["voice"] += 1
            elif a.photo_url:
                content_mix["photo"] += 1
            else:
                content_mix["text"] += 1
            if bool(getattr(a, "is_secret", False)):
                content_mix["secret"] += 1

        profiles = [
            build_user_public_profile(db, u, viewer_id=admin.id)
            for u in users_sql
            if not bool(getattr(u, "is_admin", False))
        ]
        profiles.sort(key=lambda p: (p.total_likes_count, p.answered_count, p.coins_balance), reverse=True)
        top_creators = [
            {
                "username": p.username,
                "display_name": p.display_name,
                "answered_count": p.answered_count,
                "total_likes_count": p.total_likes_count,
                "coins_balance": p.coins_balance,
                "streak_days": p.streak_days,
            }
            for p in profiles[:5]
        ]

    return {
        "trends_7d": list(trends.values()),
        "content_mix": content_mix,
        "top_creators": top_creators,
    }


@router.get("/announcement")
async def get_global_announcement() -> dict:
    """Public endpoint returning the active global system announcement banner."""
    ann = admin_ops_store.get_announcement()
    if ann.get("active") and ann.get("message"):
        return ann
    flags = admin_ops_store.get_feature_flags()
    if flags.get("maintenance_mode"):
        return {
            "active": True,
            "message": "Que.fm is currently in scheduled maintenance mode — posting is temporarily paused.",
            "updated_by": "que_admin",
            "updated_at": flags.get("updated_at", ""),
        }
    return ann


@router.post("/announcement")
async def update_global_announcement(
    payload: AdminAnnouncementPayload,
    admin: User = Depends(require_admin),
) -> dict:
    saved = admin_ops_store.set_announcement(
        payload.active,
        payload.message,
        admin.username,
        expires_in_hours=payload.expires_in_hours,
    )
    admin_ops_store.record_audit_log(
        admin.username,
        "update_announcement",
        "global_banner",
        f"active={saved['active']} msg={saved['message'][:60]}",
    )
    return saved


@router.post("/broadcast-question")
async def broadcast_official_question(
    payload: AdminBroadcastQuestionPayload,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Sends an official Que.fm prompt directly into targeted active creators' inboxes."""
    delivered = 0

    def _matches_audience(user_obj: Any) -> bool:
        if payload.audience == "verified":
            return bool(getattr(user_obj, "is_verified", False))
        if payload.audience == "boosted":
            return bool(getattr(user_obj, "is_boosted", False))
        if payload.audience == "active_streaks":
            return int(getattr(user_obj, "streak_days", 0) or 0) >= 3
        return True

    if settings.FIREBASE_USER_STORE_ENABLED:
        users = [
            u
            for u in firebase_user_store.list_users()
            if not u.is_admin and not u.is_suspended and _matches_audience(u)
        ]
        now_iso = datetime.now(timezone.utc).isoformat()
        for u in users:
            firebase_question_store.create_question(
                {
                    "id": str(uuid.uuid4()),
                    "recipient_id": u.id,
                    "sender_id": admin.id,
                    "is_anonymous": False,
                    "question_mode": "shoutout",
                    "is_super_ask": payload.is_super_ask,
                    "poll_option_a": None,
                    "poll_option_b": None,
                    "sender_fingerprint": "quefm_official_broadcast",
                    "sender_hint": "Official Que.fm Prompt",
                    "prompt_tag": payload.prompt_tag,
                    "body": payload.body.strip(),
                    "toxicity_score": 0.0,
                    "vibe_label": "safe",
                    "vibe_reason": "Official Platform Broadcast",
                    "status": "pending",
                    "created_at": now_iso,
                }
            )
            delivered += 1
    else:
        users_sql = (
            db.execute(select(User).where(User.is_admin.is_(False), User.is_suspended.is_(False)))
            .scalars()
            .all()
        )
        for u in users_sql:
            if not _matches_audience(u):
                continue
            db.add(
                Question(
                    recipient_id=u.id,
                    sender_id=None,
                    is_anonymous=True,
                    question_mode="shoutout",
                    is_super_ask=payload.is_super_ask,
                    sender_hint="Official Que.fm Prompt",
                    prompt_tag=payload.prompt_tag,
                    body=payload.body.strip(),
                    toxicity_score=0.0,
                    vibe_label="safe",
                    vibe_reason="Official Platform Broadcast",
                    status="pending",
                )
            )
            delivered += 1
        db.commit()

    admin_ops_store.record_audit_log(
        admin.username,
        "broadcast_question",
        f"{delivered} users ({payload.audience})",
        payload.body.strip()[:80],
    )
    return {"delivered_count": delivered, "message": f"Broadcasted official question to {delivered} users ({payload.audience})!"}


@router.get("/audit-logs")
async def get_admin_audit_logs(
    admin: User = Depends(require_admin),
) -> list[dict]:
    return admin_ops_store.list_audit_logs(limit=50)


@router.post("/users/{user_id}/reset-password")
async def admin_reset_user_password(
    user_id: str,
    payload: AdminResetPasswordPayload,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    new_hash = get_password_hash(payload.new_password)
    if settings.FIREBASE_USER_STORE_ENABLED:
        target = firebase_user_store.get_user_by_id(user_id)
        if target is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
        firebase_user_store.update_password_hash(user_id, new_hash)
        admin_ops_store.record_audit_log(admin.username, "reset_password", f"@{target.username}", "Admin password reset")
        return {"reset": True, "username": target.username}

    target_sql = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if not target_sql:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    target_sql.password_hash = new_hash
    db.commit()
    admin_ops_store.record_audit_log(admin.username, "reset_password", f"@{target_sql.username}", "Admin password reset")
    return {"reset": True, "username": target_sql.username}


class AdminVerificationReviewPayload(BaseModel):
    decision: str = Field(..., pattern="^(approve|reject)$")
    admin_note: str = Field(default="", max_length=200)


@router.get("/verification-requests")
async def get_admin_verification_requests(
    status_filter: str = Query(default="all", alias="status"),
    admin: User = Depends(require_admin),
) -> list[dict]:
    return admin_ops_store.list_verification_requests(status_filter=status_filter)


@router.post("/verification-requests/{user_id}/review")
async def review_admin_verification_request(
    user_id: str,
    payload: AdminVerificationReviewPayload,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    approved = payload.decision == "approve"
    if settings.FIREBASE_USER_STORE_ENABLED:
        target = firebase_user_store.get_user_by_id(user_id)
        if target is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
        firebase_user_store.update_admin_user_fields(user_id, {"is_verified": approved})
        target_username = target.username
    else:
        target_sql = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
        if not target_sql:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
        target_sql.is_verified = approved
        db.commit()
        target_username = target_sql.username

    updated_req = admin_ops_store.review_verification_request(
        user_id=user_id,
        decision=payload.decision,
        admin_username=admin.username,
        admin_note=payload.admin_note,
    )
    note_suffix = f" ({payload.admin_note.strip()})" if payload.admin_note.strip() else ""
    inbox_notice = (
        f"Congratulations! Your @{target_username} profile has been awarded the Que.fm Verified Creator badge.{note_suffix}"
        if approved
        else f"Update on your Que.fm Verified Badge request: Not approved yet.{note_suffix}"
    )
    if settings.FIREBASE_USER_STORE_ENABLED:
        firebase_question_store.create_question(
            {
                "id": str(uuid.uuid4()),
                "recipient_id": user_id,
                "sender_id": admin.id,
                "is_anonymous": False,
                "question_mode": "personal",
                "is_super_ask": approved,
                "poll_option_a": None,
                "poll_option_b": None,
                "sender_fingerprint": "quefm_official_note",
                "sender_hint": "Official Que.fm Verification Update",
                "prompt_tag": "general",
                "body": inbox_notice,
                "toxicity_score": 0.0,
                "vibe_label": "safe",
                "vibe_reason": "Verification Review",
                "status": "pending",
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
        )
    else:
        db.add(
            Question(
                recipient_id=user_id,
                sender_id=admin.id,
                is_anonymous=False,
                question_mode="personal",
                is_super_ask=approved,
                sender_hint="Official Que.fm Verification Update",
                prompt_tag="general",
                body=inbox_notice,
                toxicity_score=0.0,
                vibe_label="safe",
                vibe_reason="Verification Review",
                status="pending",
            )
        )
        db.commit()

    admin_ops_store.record_audit_log(
        admin.username,
        "approve_verification" if approved else "reject_verification",
        f"@{target_username}",
        payload.admin_note or ("Verified badge granted" if approved else "Verification request declined"),
    )
    return {"reviewed": True, "is_verified": approved, "request": updated_req}


class PublicSupportInquiryPayload(BaseModel):
    name: str = Field(..., min_length=2, max_length=80)
    email: str = Field(default="", max_length=120)
    topic: str = Field(default="General Question", max_length=60)
    message: str = Field(..., min_length=5, max_length=1000)
    username: str = Field(default="", max_length=50)


class AdminInquiryReplyPayload(BaseModel):
    reply: str = Field(..., min_length=2, max_length=1000)
    status: str = Field(default="replied", pattern="^(replied|resolved)$")


@router.post("/support/inquiries")
async def create_public_support_inquiry(
    payload: PublicSupportInquiryPayload,
) -> dict:
    inquiry = admin_ops_store.create_support_inquiry(
        name=payload.name,
        email=payload.email,
        topic=payload.topic,
        message=payload.message,
        username=payload.username,
    )
    return {"submitted": True, "tracking_code": inquiry["tracking_code"], "inquiry": inquiry}


@router.get("/support/inquiries/track/{tracking_code}")
async def track_public_support_inquiry(tracking_code: str) -> dict:
    inquiry = admin_ops_store.get_support_inquiry(tracking_code)
    if not inquiry:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Inquiry not found. Double-check your tracking code (e.g. QUE-1234).",
        )
    return inquiry


@router.get("/inquiries")
async def list_admin_inquiries(
    status_filter: str = Query(default="all", alias="status"),
    admin: User = Depends(require_admin),
) -> list[dict]:
    return admin_ops_store.list_support_inquiries(status_filter=status_filter)


@router.post("/inquiries/{tracking_code}/reply")
async def reply_admin_inquiry(
    tracking_code: str,
    payload: AdminInquiryReplyPayload,
    admin: User = Depends(require_admin),
) -> dict:
    updated = admin_ops_store.reply_support_inquiry(
        tracking_code=tracking_code,
        admin_username=admin.username,
        reply_text=payload.reply,
        next_status=payload.status,
    )
    if not updated:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Inquiry not found.")
    email_sent = email_otp_service.send_support_reply_email(
        to_email=str(updated.get("email") or ""),
        recipient_name=str(updated.get("name") or ""),
        tracking_code=str(updated["tracking_code"]),
        reply_text=payload.reply,
    )
    admin_ops_store.record_audit_log(
        admin.username,
        "reply_inquiry",
        updated["tracking_code"],
        payload.reply.strip()[:80],
    )
    return {"replied": True, "email_sent": email_sent, "inquiry": updated}


class ContentReportPayload(BaseModel):
    reason: str = Field(default="Inappropriate content", max_length=240)
    reporter: str = Field(default="user", max_length=60)


@router.post("/reports/answers/{answer_id}")
async def report_answer_content(
    answer_id: str,
    payload: ContentReportPayload,
) -> dict:
    report = admin_ops_store.create_answer_report(
        answer_id=answer_id,
        reporter_label=payload.reporter,
        reason=payload.reason,
    )
    return {"reported": True, "report": report}


def _hydrate_content_reports(db: Session) -> list[dict]:
    raw_reports = admin_ops_store.list_content_reports()
    if not raw_reports:
        return []
    hydrated: list[dict] = []
    if settings.FIREBASE_USER_STORE_ENABLED:
        answer_ids = [str(r.get("answer_id") or "") for r in raw_reports if r.get("answer_id")]
        bundles_by_id = {
            str(b["answer"]["id"]): b
            for b in firebase_answer_store.get_answer_bundles(answer_ids)
        }
        for r in raw_reports:
            aid = str(r.get("answer_id") or "")
            bundle = bundles_by_id.get(aid)
            if bundle:
                ans = bundle["answer"]
                q = bundle["question"]
                author = bundle["author"]
                hydrated.append(
                    {
                        **r,
                        "answer_exists": True,
                        "author_id": author.id,
                        "author_username": author.username,
                        "author_is_suspended": bool(author.is_suspended),
                        "question_body": q.body,
                        "answer_body": str(ans.get("text_body") or ""),
                        "audio_url": ans.get("audio_url"),
                        "photo_url": ans.get("photo_url"),
                    }
                )
            else:
                hydrated.append({**r, "answer_exists": False})
        return hydrated

    for r in raw_reports:
        aid = str(r.get("answer_id") or "")
        ans = (
            db.execute(
                select(Answer)
                .options(joinedload(Answer.question), joinedload(Answer.author))
                .where(Answer.id == aid)
            )
            .scalar_one_or_none()
        )
        if ans:
            hydrated.append(
                {
                    **r,
                    "answer_exists": True,
                    "author_id": ans.author.id if ans.author else "",
                    "author_username": ans.author.username if ans.author else "",
                    "author_is_suspended": bool(ans.author.is_suspended) if ans.author else False,
                    "question_body": ans.question.body if ans.question else "",
                    "answer_body": ans.text_body or "",
                    "audio_url": ans.audio_url,
                    "photo_url": ans.photo_url,
                }
            )
        else:
            hydrated.append({**r, "answer_exists": False})
    return hydrated


@router.get("/reports")
async def get_admin_reports(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[dict]:
    return _hydrate_content_reports(db)


@router.delete("/reports/{report_id}")
async def dismiss_admin_report(
    report_id: str,
    admin: User = Depends(require_admin),
) -> dict:
    admin_ops_store.dismiss_content_report(report_id)
    admin_ops_store.record_audit_log(admin.username, "dismiss_report", report_id, "Report dismissed")
    return {"dismissed": True}


@router.get("/backup")
async def export_admin_backup(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    users_count = 0
    users_dump: list[dict] = []
    if settings.FIREBASE_USER_STORE_ENABLED:
        all_users = firebase_user_store.list_users()
        users_count = len(all_users)
        users_dump = [
            {
                "id": u.id,
                "username": u.username,
                "display_name": u.display_name,
                "email": u.email,
                "coins_balance": u.coins_balance,
                "streak_days": u.streak_days,
                "is_verified": u.is_verified,
                "is_admin": u.is_admin,
                "is_suspended": u.is_suspended,
            }
            for u in all_users
        ]
    else:
        all_sql = db.execute(select(User)).scalars().all()
        users_count = len(all_sql)
        users_dump = [
            {
                "id": u.id,
                "username": u.username,
                "display_name": u.display_name,
                "email": u.email,
                "coins_balance": u.coins_balance,
                "is_verified": getattr(u, "is_verified", False),
                "is_admin": u.is_admin,
                "is_suspended": u.is_suspended,
            }
            for u in all_sql
        ]

    admin_ops_store.record_audit_log(admin.username, "export_backup", f"{users_count} users", "Full JSON backup")
    return {
        "exported_at": datetime.now(timezone.utc).isoformat(),
        "exported_by": admin.username,
        "users_count": users_count,
        "users": users_dump,
        "verification_requests": admin_ops_store.list_verification_requests("all"),
        "support_inquiries": admin_ops_store.list_support_inquiries("all"),
        "content_reports": admin_ops_store.list_content_reports(),
        "audit_logs": admin_ops_store.list_audit_logs(limit=100),
    }


class WeeklyChallengePayload(BaseModel):
    active: bool = True
    title: str = Field(default="Weekly Hot Take 🔥", max_length=80)
    prompt: str = Field(..., min_length=5, max_length=240)
    reward_coins: int = Field(default=25, ge=0, le=500)


@router.get("/weekly-challenge")
async def get_public_weekly_challenge() -> dict:
    return admin_ops_store.get_weekly_challenge()


@router.post("/weekly-challenge")
async def update_admin_weekly_challenge(
    payload: WeeklyChallengePayload,
    admin: User = Depends(require_admin),
) -> dict:
    updated = admin_ops_store.set_weekly_challenge(
        active=payload.active,
        title=payload.title,
        prompt=payload.prompt,
        reward_coins=payload.reward_coins,
        updated_by=admin.username,
    )
    admin_ops_store.record_audit_log(
        admin.username, "update_weekly_challenge", updated["title"], updated["prompt"][:80]
    )
    return updated


@router.get("/system-health")
async def get_admin_system_health(
    admin: User = Depends(require_admin),
) -> dict:
    return {
        "environment": settings.ENVIRONMENT,
        "firebase_rtdb": bool(settings.FIREBASE_USER_STORE_ENABLED),
        "firebase_project_id": settings.FIREBASE_PROJECT_ID or "local",
        "media_storage_provider": settings.MEDIA_STORAGE_PROVIDER,
        "smtp_configured": bool(
            getattr(settings, "SMTP_USER", "") and getattr(settings, "SMTP_PASS", "")
        ),
        "cors_origins": settings.cors_origins_list,
        "access_token_expire_days": round(settings.ACCESS_TOKEN_EXPIRE_MINUTES / 1440, 1),
    }


@router.post("/clear-cache")
async def admin_clear_backend_cache(
    admin: User = Depends(require_admin),
) -> dict:
    firebase_user_store._invalidate_users_cache()
    firebase_answer_store.invalidate_answer_cache()
    admin_ops_store.record_audit_log(
        admin.username, "clear_cache", "backend", "Cleared Firebase user & answer bundle caches"
    )
    return {"cleared": True, "message": "Backend user & answer caches cleared."}


@router.get("/answers")
async def admin_list_recent_answers(
    q: str = Query(default="", max_length=120),
    limit: int = Query(default=40, ge=1, le=100),
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> list[dict]:
    items: list[dict] = []
    search = q.strip().lower()
    if settings.FIREBASE_USER_STORE_ENABLED:
        answer_ids = firebase_answer_store.list_public_answer_ids(
            limit=100 if search else limit
        )
        for bundle in firebase_answer_store.get_answer_bundles(answer_ids):
            ans = bundle["answer"]
            question = bundle["question"]
            author = bundle["author"]
            body = str(ans.get("text_body") or "")
            qbody = str(question.body or "")
            if search and not (
                search in body.lower()
                or search in qbody.lower()
                or search in author.username.lower()
            ):
                continue
            items.append(
                {
                    "answer_id": str(ans.get("id") or ""),
                    "author_id": author.id,
                    "author_username": author.username,
                    "author_display_name": author.display_name,
                    "question_body": qbody,
                    "answer_body": body,
                    "answer_type": str(ans.get("answer_type") or "text"),
                    "audio_url": ans.get("audio_url"),
                    "photo_url": ans.get("photo_url"),
                    "is_secret": bool(ans.get("is_secret", False)),
                    "comments_count": len(bundle.get("comments") or {}),
                    "likes_count": int(ans.get("likes_count", 0)),
                    "created_at": str(ans.get("created_at") or ""),
                }
            )
            if len(items) >= limit:
                break
        return items

    rows = (
        db.execute(
            select(Answer)
            .options(
                joinedload(Answer.question),
                joinedload(Answer.author),
                joinedload(Answer.comments),
            )
            .order_by(Answer.created_at.desc())
            .limit(100 if search else limit)
        )
        .unique()
        .scalars()
        .all()
    )
    for ans in rows:
        body = ans.text_body or ""
        qbody = ans.question.body if ans.question else ""
        uname = ans.author.username if ans.author else ""
        if search and not (
            search in body.lower()
            or search in qbody.lower()
            or search in uname.lower()
        ):
            continue
        items.append(
            {
                "answer_id": ans.id,
                "author_id": ans.author.id if ans.author else "",
                "author_username": uname,
                "author_display_name": ans.author.display_name if ans.author else "",
                "question_body": qbody,
                "answer_body": body,
                "answer_type": ans.answer_type,
                "audio_url": ans.audio_url,
                "photo_url": ans.photo_url,
                "is_secret": bool(getattr(ans, "is_secret", False)),
                "comments_count": len(ans.comments or []),
                "likes_count": int(ans.likes_count or 0),
                "created_at": ans.created_at.isoformat(),
            }
        )
        if len(items) >= limit:
            break
    return items


class AdminFeatureFlagsPayload(BaseModel):
    allow_signups: bool = True
    maintenance_mode: bool = False


@router.get("/feature-flags")
async def get_admin_feature_flags(
    admin: User = Depends(require_admin),
) -> dict:
    return admin_ops_store.get_feature_flags()


@router.post("/feature-flags")
async def update_admin_feature_flags(
    payload: AdminFeatureFlagsPayload,
    admin: User = Depends(require_admin),
) -> dict:
    updated = admin_ops_store.set_feature_flags(
        allow_signups=payload.allow_signups,
        maintenance_mode=payload.maintenance_mode,
        updated_by=admin.username,
    )
    admin_ops_store.record_audit_log(
        admin.username,
        "update_feature_flags",
        "system",
        f"allow_signups={updated['allow_signups']}, maintenance_mode={updated['maintenance_mode']}",
    )
    return updated


@router.get("/users/{user_id}/details")
async def admin_get_user_details(
    user_id: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    if settings.FIREBASE_USER_STORE_ENABLED:
        target = firebase_user_store.get_user_by_id(user_id)
        if target is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found.",
            )
        answer_ids = firebase_answer_store.list_user_answer_ids(target.id)[:5]
        bundles = firebase_answer_store.get_answer_bundles(answer_ids)
        recent_answers = [
            {
                "answer_id": str(b["answer"].get("id") or ""),
                "question_body": b["question"].body,
                "answer_body": str(b["answer"].get("text_body") or ""),
                "audio_url": b["answer"].get("audio_url"),
                "photo_url": b["answer"].get("photo_url"),
                "likes_count": int(b["answer"].get("likes_count", 0)),
                "created_at": str(b["answer"].get("created_at") or ""),
            }
            for b in bundles
        ]
        questions = firebase_question_store.list_user_questions(target.id)[:5]
        recent_questions = [
            {
                "id": q.id,
                "body": q.body,
                "status": q.status,
                "vibe_label": q.vibe_label,
                "created_at": q.created_at.isoformat(),
            }
            for q in questions
        ]
        return {
            "email": target.email,
            "vibe_filter_level": target.vibe_filter_level,
            "last_streak_date": target.last_streak_date,
            "recent_answers": recent_answers,
            "recent_questions": recent_questions,
        }

    target_sql = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if not target_sql:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    sql_answers = (
        db.execute(
            select(Answer)
            .options(joinedload(Answer.question))
            .where(Answer.author_id == target_sql.id)
            .order_by(Answer.created_at.desc())
            .limit(5)
        )
        .scalars()
        .all()
    )
    sql_questions = (
        db.execute(
            select(Question)
            .where(Question.recipient_id == target_sql.id)
            .order_by(Question.created_at.desc())
            .limit(5)
        )
        .scalars()
        .all()
    )
    return {
        "email": target_sql.email,
        "vibe_filter_level": target_sql.vibe_filter_level,
        "last_streak_date": getattr(target_sql, "last_streak_date", None),
        "recent_answers": [
            {
                "answer_id": a.id,
                "question_body": a.question.body if a.question else "",
                "answer_body": a.text_body or "",
                "audio_url": a.audio_url,
                "photo_url": a.photo_url,
                "likes_count": int(a.likes_count or 0),
                "created_at": a.created_at.isoformat(),
            }
            for a in sql_answers
        ],
        "recent_questions": [
            {
                "id": q.id,
                "body": q.body,
                "status": q.status,
                "vibe_label": q.vibe_label,
                "created_at": q.created_at.isoformat(),
            }
            for q in sql_questions
        ],
    }


@router.delete("/users/{user_id}")
async def admin_delete_user(
    user_id: str,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    if str(user_id) == str(admin.id):
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="You cannot delete your own administrator account.",
        )
    if settings.FIREBASE_USER_STORE_ENABLED:
        deleted_username = firebase_user_store.delete_user_cascade(user_id)
        if deleted_username is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found.",
            )
        firebase_answer_store.invalidate_answer_cache(None, user_id)
        admin_ops_store.record_audit_log(
            admin.username,
            "delete_user",
            f"@{deleted_username}",
            "Permanently deleted user account and all posts",
        )
        return {"deleted": True, "username": deleted_username}

    target_sql = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if not target_sql:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    deleted_username = target_sql.username
    db.delete(target_sql)
    db.commit()
    admin_ops_store.record_audit_log(
        admin.username,
        "delete_user",
        f"@{deleted_username}",
        "Permanently deleted user account and all posts",
    )
    return {"deleted": True, "username": deleted_username}


class AdminBlockedWordsPayload(BaseModel):
    words: str = Field(default="", max_length=1500)


@router.get("/blocked-words")
async def get_admin_blocked_words(
    admin: User = Depends(require_admin),
) -> dict:
    return admin_ops_store.get_global_blocked_words()


@router.post("/blocked-words")
async def update_admin_blocked_words(
    payload: AdminBlockedWordsPayload,
    admin: User = Depends(require_admin),
) -> dict:
    updated = admin_ops_store.set_global_blocked_words(
        words=payload.words,
        updated_by=admin.username,
    )
    admin_ops_store.record_audit_log(
        admin.username,
        "update_blocked_words",
        "vibe_shield",
        updated["words"][:80] or "(cleared)",
    )
    return updated


@router.get("/bootstrap")
async def admin_bootstrap_dashboard(
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    """Single-round-trip executive bootstrap returning all /ctrl-admin data in one pass."""
    today = datetime.now(timezone.utc).date()
    days = [(today - timedelta(days=i)).isoformat() for i in range(6, -1, -1)]
    trends: dict[str, dict[str, Any]] = {
        d: {"date": d, "label": d[5:], "users": 0, "questions": 0, "answers": 0, "blocked": 0}
        for d in days
    }
    content_mix = {"text": 0, "voice": 0, "photo": 0, "secret": 0, "super_ask": 0}

    if settings.FIREBASE_USER_STORE_ENABLED:
        users = firebase_user_store.list_users()
        user_by_id = {u.id: u for u in users}
        questions = firebase_question_store.list_all_questions()
        answer_ids = firebase_answer_store.list_public_answer_ids()
        answers = [
            a
            for aid in answer_ids
            if (a := firebase_answer_store.get_answer_record(aid)) is not None
        ]

        for u in users:
            dk = _day_key(u.created_at)
            if dk in trends:
                trends[dk]["users"] += 1
        for q in questions:
            dk = _day_key(q.created_at)
            if dk in trends:
                trends[dk]["questions"] += 1
                if q.status == "blocked":
                    trends[dk]["blocked"] += 1
            if q.is_super_ask:
                content_mix["super_ask"] += 1
        for a in answers:
            dk = _day_key(a.get("created_at"))
            if dk in trends:
                trends[dk]["answers"] += 1
            if a.get("audio_url"):
                content_mix["voice"] += 1
            elif a.get("photo_url"):
                content_mix["photo"] += 1
            else:
                content_mix["text"] += 1
            if a.get("is_secret"):
                content_mix["secret"] += 1

        sorted_users = sorted(users, key=lambda u: u.created_at, reverse=True)
        all_profiles = [
            build_firebase_user_public_profile(u, viewer_id=admin.id)
            for u in sorted_users[:100]
        ]
        creator_profiles = [p for p in all_profiles if not p.is_admin]
        creator_profiles.sort(
            key=lambda p: (p.total_likes_count, p.answered_count, p.coins_balance),
            reverse=True,
        )
        top_creators = [
            {
                "username": p.username,
                "display_name": p.display_name,
                "answered_count": p.answered_count,
                "total_likes_count": p.total_likes_count,
                "coins_balance": p.coins_balance,
                "streak_days": p.streak_days,
            }
            for p in creator_profiles[:5]
        ]
        blocked_items = [
            AdminModerationQuestionItem(
                id=q.id,
                recipient_username=(
                    user_by_id[q.recipient_id].username
                    if q.recipient_id in user_by_id
                    else "unknown"
                ),
                body=q.body,
                vibe_label=q.vibe_label,
                vibe_reason=q.vibe_reason,
                sender_fingerprint=q.sender_fingerprint,
                sender_fingerprint_short=(
                    q.sender_fingerprint[:10] if q.sender_fingerprint else None
                ),
                status=q.status,
                is_super_ask=q.is_super_ask,
                created_at=q.created_at,
            )
            for q in questions
            if q.status == "blocked"
        ][:40]

        overview = AdminOverviewResponse(
            total_users=len(users),
            suspended_users=sum(u.is_suspended for u in users),
            total_questions=len(questions),
            pending_questions=sum(q.status == "pending" for q in questions),
            blocked_questions=sum(q.status == "blocked" for q in questions),
            total_answers=len(answers),
            voice_answers=sum(bool(a.get("audio_url")) for a in answers),
            super_asks=sum(q.is_super_ask for q in questions),
            boosted_creators=sum(u.is_boosted for u in users),
        )
    else:
        overview = await get_admin_overview(db=db)
        analytics_res = await get_admin_analytics(admin=admin, db=db)
        all_profiles = await admin_list_users(q=None, admin=admin, db=db)
        mod_res = await admin_get_moderation_queue(admin=admin, db=db)
        blocked_items = mod_res["blocked_questions"]
        return {
            "overview": overview,
            "analytics": analytics_res,
            "users": all_profiles,
            "blocked_questions": blocked_items,
            "announcement": admin_ops_store.get_announcement(),
            "audit_logs": admin_ops_store.list_audit_logs(limit=50),
            "verification_requests": admin_ops_store.list_verification_requests(status_filter="all"),
            "inquiries": admin_ops_store.list_support_inquiries("all"),
            "content_reports": _hydrate_content_reports(db),
            "weekly_challenge": admin_ops_store.get_weekly_challenge(),
            "blocked_words": admin_ops_store.get_global_blocked_words(),
            "banned_fingerprints": admin_ops_store.list_banned_fingerprints(),
        }

    return {
        "overview": overview,
        "analytics": {
            "trends_7d": list(trends.values()),
            "content_mix": content_mix,
            "top_creators": top_creators,
        },
        "users": all_profiles,
        "blocked_questions": blocked_items,
        "announcement": admin_ops_store.get_announcement(),
        "audit_logs": admin_ops_store.list_audit_logs(limit=50),
        "verification_requests": admin_ops_store.list_verification_requests(status_filter="all"),
        "inquiries": admin_ops_store.list_support_inquiries("all"),
        "content_reports": _hydrate_content_reports(db),
        "weekly_challenge": admin_ops_store.get_weekly_challenge(),
        "blocked_words": admin_ops_store.get_global_blocked_words(),
        "banned_fingerprints": admin_ops_store.list_banned_fingerprints(),
    }


class AdminDirectMessagePayload(BaseModel):
    body: str = Field(..., min_length=2, max_length=300)


@router.post("/users/{user_id}/message")
async def admin_send_direct_inbox_note(
    user_id: str,
    payload: AdminDirectMessagePayload,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> dict:
    body_clean = payload.body.strip()
    if settings.FIREBASE_USER_STORE_ENABLED:
        target = firebase_user_store.get_user_by_id(user_id)
        if target is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found.",
            )
        firebase_question_store.create_question(
            {
                "id": str(uuid.uuid4()),
                "recipient_id": target.id,
                "sender_id": admin.id,
                "is_anonymous": False,
                "question_mode": "personal",
                "is_super_ask": True,
                "poll_option_a": None,
                "poll_option_b": None,
                "sender_fingerprint": "quefm_official_note",
                "sender_hint": "Official Que.fm Controller Note",
                "prompt_tag": "general",
                "body": body_clean,
                "toxicity_score": 0.0,
                "vibe_label": "safe",
                "vibe_reason": "Official Admin Note",
                "status": "pending",
                "created_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        admin_ops_store.record_audit_log(
            admin.username,
            "send_official_note",
            f"@{target.username}",
            body_clean[:80],
        )
        return {"sent": True, "username": target.username}

    target_sql = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if not target_sql:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    db.add(
        Question(
            recipient_id=target_sql.id,
            sender_id=admin.id,
            is_anonymous=False,
            question_mode="personal",
            is_super_ask=True,
            sender_hint="Official Que.fm Controller Note",
            prompt_tag="general",
            body=body_clean,
            toxicity_score=0.0,
            vibe_label="safe",
            vibe_reason="Official Admin Note",
            status="pending",
        )
    )
    db.commit()
    admin_ops_store.record_audit_log(
        admin.username,
        "send_official_note",
        f"@{target_sql.username}",
        body_clean[:80],
    )
    return {"sent": True, "username": target_sql.username}


class AdminSanitizeProfilePayload(BaseModel):
    reset_avatar: bool = False
    reset_cover: bool = False
    clear_bio: bool = False


@router.post("/users/{user_id}/sanitize-profile", response_model=UserPublicProfile)
async def admin_sanitize_user_profile(
    user_id: str,
    payload: AdminSanitizeProfilePayload,
    admin: User = Depends(require_admin),
    db: Session = Depends(get_db),
) -> UserPublicProfile:
    if settings.FIREBASE_USER_STORE_ENABLED:
        target = firebase_user_store.get_user_by_id(user_id)
        if target is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="User not found.",
            )
        fields: dict[str, Any] = {}
        if payload.reset_avatar:
            fields["avatar_url"] = f"https://api.dicebear.com/9.x/glass/svg?seed={target.username}"
        if payload.reset_cover:
            fields["cover_url"] = None
        if payload.clear_bio:
            fields["bio"] = ""
        if fields:
            target = firebase_user_store.update_user(target.id, fields)
            admin_ops_store.record_audit_log(
                admin.username,
                "sanitize_profile",
                f"@{target.username}",
                ", ".join(fields.keys()),
            )
        return build_firebase_user_public_profile(target, viewer_id=admin.id)

    target_sql = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if not target_sql:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")
    changed: list[str] = []
    if payload.reset_avatar:
        target_sql.avatar_url = f"https://api.dicebear.com/9.x/glass/svg?seed={target_sql.username}"
        changed.append("avatar_url")
    if payload.reset_cover:
        target_sql.cover_url = None
        changed.append("cover_url")
    if payload.clear_bio:
        target_sql.bio = ""
        changed.append("bio")
    if changed:
        db.commit()
        db.refresh(target_sql)
        admin_ops_store.record_audit_log(
            admin.username,
            "sanitize_profile",
            f"@{target_sql.username}",
            ", ".join(changed),
        )
    return build_user_public_profile(db, target_sql, viewer_id=admin.id)
