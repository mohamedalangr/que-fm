from typing import Optional

from fastapi import APIRouter, Depends, HTTPException, Query, status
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
from app.models import Answer, Question, User
from app.schemas import (
    AdminModerationQuestionItem,
    AdminOverviewResponse,
    AdminUserUpdateRequest,
    QACardItem,
    UserPublicProfile,
)
from app.services import firebase_answer_store, firebase_question_store, firebase_user_store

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
        return build_firebase_user_public_profile(target, viewer_id=admin.id)

    target = db.execute(select(User).where(User.id == user_id)).scalar_one_or_none()
    if not target:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="User not found.")

    data = payload.model_dump(exclude_unset=True)
    for k, v in data.items():
        setattr(target, k, v)
    db.commit()
    db.refresh(target)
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
                    status=question.status,
                    is_super_ask=question.is_super_ask,
                    created_at=question.created_at,
                )
            )
        answer_cards = []
        for answer_id in firebase_answer_store.list_public_answer_ids(limit=20):
            bundle = firebase_answer_store.get_answer_bundle(answer_id)
            if bundle is not None:
                answer_cards.append(
                    build_firebase_qa_card_item(bundle, viewer_id=admin.id)
                )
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


@router.patch(
    "/questions/{question_id}/approve",
    dependencies=[Depends(require_admin)],
)
async def admin_approve_question(
    question_id: str,
    db: Session = Depends(get_db),
) -> dict:
    if settings.FIREBASE_USER_STORE_ENABLED:
        question = firebase_question_store.approve_question(question_id)
        if question is None:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Question not found.",
            )
        return {"approved": True, "question_id": question_id}

    q = db.execute(select(Question).where(Question.id == question_id)).scalar_one_or_none()
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found.")
    q.status = "pending"
    q.vibe_label = "safe"
    q.vibe_reason = "Approved by Platform Controller"
    db.commit()
    return {"approved": True, "question_id": q.id}


@router.delete(
    "/questions/{question_id}",
    dependencies=[Depends(require_admin)],
)
async def admin_delete_question(
    question_id: str,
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
        return {"deleted": True, "question_id": question_id}

    q = db.execute(select(Question).where(Question.id == question_id)).scalar_one_or_none()
    if not q:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found.")
    db.delete(q)
    db.commit()
    return {"deleted": True, "question_id": question_id}


@router.delete(
    "/answers/{answer_id}",
    dependencies=[Depends(require_admin)],
)
async def admin_delete_answer(
    answer_id: str,
    db: Session = Depends(get_db),
) -> dict:
    if settings.FIREBASE_USER_STORE_ENABLED:
        if not firebase_answer_store.delete_answer_for_admin(answer_id):
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Answer not found.",
            )
        return {"deleted": True, "answer_id": answer_id}

    ans = db.execute(select(Answer).where(Answer.id == answer_id)).scalar_one_or_none()
    if not ans:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Answer not found.")
    db.delete(ans)
    db.commit()
    return {"deleted": True, "answer_id": answer_id}
