import json
import logging
from datetime import datetime, timedelta, timezone
from typing import Any, Optional

from fastapi import APIRouter, Depends, HTTPException, Query, Request, status
from firebase_admin.exceptions import FirebaseError
from pydantic import BaseModel, Field
from sqlalchemy import or_, select
from sqlalchemy.orm import Session, joinedload

from app.api.v1.deps import (
    build_firebase_qa_card_item,
    build_qa_card_item,
    get_current_user,
    get_optional_current_user,
)
from app.core.config import settings
from app.core.database import get_db
from app.core.events import event_bus
from app.models import Answer, AnswerComment, Bookmark, Follow, Question, User
from app.services.firebase_admin_app import FirebaseAdminConfigurationError
from app.services import firebase_answer_store
from app.services.firebase_question_store import list_user_questions
from app.services.firebase_user_store import (
    FirebaseUser,
    compute_next_streak,
    get_following_ids,
    list_recent_follower_events,
)
from app.schemas import (
    AnswerCommentCreateRequest,
    AnswerCommentItem,
    AnswerCreateRequest,
    DirectPromptAnswerRequest,
    NotificationActivityItem,
    QACardItem,
    TopQuestionCard,
    VibeCheckRequest,
    VibeCheckResponse,
)
from app.services.audio_storage import (
    MediaStorageError,
    save_base64_audio,
    save_base64_image,
)
from app.services.vibe_shield import evaluate_question_vibe

router = APIRouter(tags=["Answers, Audio & Feed"])
logger = logging.getLogger(__name__)


def _firebase_card_or_404(
    answer_id: str,
    viewer_id: Optional[str] = None,
) -> QACardItem:
    bundle = firebase_answer_store.get_answer_bundle(answer_id)
    if bundle is None:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Q&A card not found.",
        )
    return build_firebase_qa_card_item(bundle, viewer_id=viewer_id)


def _firebase_storage_error(exc: Exception, resource: str) -> HTTPException:
    if isinstance(exc, FirebaseAdminConfigurationError):
        return HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail=f"Firebase {resource} storage is not configured.",
        )
    logger.exception("Firebase %s operation failed.", resource, exc_info=exc)
    return HTTPException(
        status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
        detail=f"Firebase {resource} storage is temporarily unavailable.",
    )

TOP_COMMUNITY_QUESTIONS: list[TopQuestionCard] = [
    TopQuestionCard(
        id="tq-1",
        prompt_body="What has life taught you so far?",
        category="Late Night",
        author_name="Marta May",
        author_avatar="https://api.dicebear.com/9.x/glass/svg?seed=marta",
        bg_image="https://images.unsplash.com/photo-1518709268805-4e9042af9f23?auto=format&fit=crop&w=600&q=80",
        answers_count=1420,
    ),
    TopQuestionCard(
        id="tq-2",
        prompt_body="How many times have you fallen in love?",
        category="Personal",
        author_name="Jenny",
        author_avatar="https://api.dicebear.com/9.x/glass/svg?seed=jenny",
        bg_image="https://images.unsplash.com/photo-1509198397868-475647b2a1e5?auto=format&fit=crop&w=600&q=80",
        answers_count=980,
    ),
    TopQuestionCard(
        id="tq-3",
        prompt_body="What is your favorite sound in the world?",
        category="Vibes",
        author_name="Annabelle",
        author_avatar="https://api.dicebear.com/9.x/glass/svg?seed=annabelle",
        bg_image="https://images.unsplash.com/photo-1511671782779-c97d3d27a1d4?auto=format&fit=crop&w=600&q=80",
        answers_count=645,
    ),
    TopQuestionCard(
        id="tq-4",
        prompt_body="If you had one wish right now, what would you wish for?",
        category="Anything Goes",
        author_name="Kate",
        author_avatar="https://api.dicebear.com/9.x/glass/svg?seed=kate",
        bg_image="https://images.unsplash.com/photo-1534447677768-be436bb09401?auto=format&fit=crop&w=600&q=80",
        answers_count=2110,
    ),
]


class Base64AudioUploadRequest(BaseModel):
    audio_base64: str = Field(
        ...,
        max_length=14_000_000,
        description="Base64 or Data-URL encoded audio (webm/wav/m4a)",
    )
    file_ext: str = Field(default="webm", max_length=10)
    duration_sec: int = Field(default=8, ge=1, le=15)


class Base64ImageUploadRequest(BaseModel):
    image_base64: str = Field(
        ...,
        max_length=14_000_000,
        description="Base64 or Data-URL encoded image (png/jpg/webp)",
    )
    file_ext: str = Field(default="png", max_length=10)


@router.post("/uploads/image")
async def upload_image_base64(
    payload: Base64ImageUploadRequest,
    current_user: User | FirebaseUser = Depends(get_current_user),
) -> dict:
    try:
        image_url = save_base64_image(payload.image_base64, payload.file_ext)
        return {
            "image_url": image_url,
            "author_id": current_user.id,
        }
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not decode or save image payload: {exc}",
        ) from exc
    except MediaStorageError as exc:
        logger.exception("Could not store uploaded image.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Media storage is temporarily unavailable.",
        ) from exc


@router.get("/notifications", response_model=list[NotificationActivityItem])
async def get_my_notifications(
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> list[NotificationActivityItem]:
    """
    Aggregates real live notifications for the signed-in user:
    - Pending incoming questions
    - Recent comments on their answers
    - Likes & Flame Coin rewards on their answers
    """
    items: list[NotificationActivityItem] = []
    prefs = getattr(current_user, "notification_prefs", None) or {}
    allow_follow_notif = (
        prefs.get("push_follower", True) if isinstance(prefs, dict) else True
    )

    if isinstance(current_user, FirebaseUser):
        try:
            pending_questions = list_user_questions(
                current_user.id,
                status_filter="pending",
            )[:6]
            for question in pending_questions:
                items.append(
                    NotificationActivityItem(
                        id=f"notif-q-{question.id}",
                        kind="question",
                        title="New question in your inbox",
                        subtitle=f'"{question.body[:70]}"',
                        link="/inbox",
                        created_at=question.created_at,
                    )
                )
            answer_ids = firebase_answer_store.list_user_answer_ids(
                current_user.id
            )[:6]
            for bundle in firebase_answer_store.get_answer_bundles(answer_ids):
                answer = bundle["answer"]
                answer_id = str(answer["id"])
                question = bundle["question"]
                if int(answer.get("likes_count", 0)) > 0:
                    items.append(
                        NotificationActivityItem(
                            id=f"notif-like-{answer_id}",
                            kind="like",
                            title=f"{answer['likes_count']} people liked your answer",
                            subtitle=f'"{question.body[:65]}"',
                            link=f"/q/{answer_id}",
                            created_at=datetime.fromisoformat(
                                str(answer["created_at"]).replace("Z", "+00:00")
                            ),
                        )
                    )
                comments = sorted(
                    bundle["comments"].values(),
                    key=lambda comment: str(comment.get("created_at", "")),
                )
                for comment in comments[-3:]:
                    items.append(
                        NotificationActivityItem(
                            id=f"notif-comment-{comment['id']}",
                            kind="comment",
                            title=f"{comment['author_label']} replied to your answer",
                            subtitle=f'"{comment["body"][:70]}"',
                            link=f"/q/{answer_id}",
                            created_at=datetime.fromisoformat(
                                str(comment["created_at"]).replace("Z", "+00:00")
                            ),
                        )
                    )
            if allow_follow_notif:
                for follower, followed_at in list_recent_follower_events(
                    current_user.id, limit=6
                ):
                    items.append(
                        NotificationActivityItem(
                            id=f"notif-follow-{follower.id}",
                            kind="follow",
                            title=f"@{follower.username} started following you",
                            subtitle=follower.display_name,
                            link=f"/@{follower.username}",
                            created_at=followed_at,
                        )
                    )
            items.sort(key=lambda item: item.created_at, reverse=True)
            return items[:15]
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "notification") from exc

    pending_qs = (
        db.execute(
            select(Question)
            .where(Question.recipient_id == current_user.id, Question.status == "pending")
            .order_by(Question.created_at.desc())
            .limit(6)
        )
        .scalars()
        .all()
    )
    for pq in pending_qs:
        items.append(
            NotificationActivityItem(
                id=f"notif-q-{pq.id}",
                kind="question",
                title="New question in your inbox",
                subtitle=f'"{pq.body[:70]}"',
                link="/inbox",
                created_at=pq.created_at,
            )
        )

    my_answers = (
        db.execute(
            select(Answer)
            .options(joinedload(Answer.question), joinedload(Answer.comments))
            .where(Answer.author_id == current_user.id)
            .order_by(Answer.created_at.desc())
            .limit(6)
        )
        .unique()
        .scalars()
        .all()
    )
    for ans in my_answers:
        if ans.likes_count > 0:
            items.append(
                NotificationActivityItem(
                    id=f"notif-like-{ans.id}",
                    kind="like",
                    title=f"{ans.likes_count} people liked your answer",
                    subtitle=f'"{ans.question.body[:65]}"',
                    link=f"/q/{ans.id}",
                    created_at=ans.created_at,
                )
            )
        for c in ans.comments[-3:]:
            items.append(
                NotificationActivityItem(
                    id=f"notif-comment-{c.id}",
                    kind="comment",
                    title=f"{c.author_label} replied to your answer",
                    subtitle=f'"{c.body[:70]}"',
                    link=f"/q/{ans.id}",
                    created_at=c.created_at,
                )
            )

    if allow_follow_notif:
        recent_follows = db.execute(
            select(Follow, User)
            .join(User, Follow.follower_id == User.id)
            .where(Follow.following_id == current_user.id, User.is_suspended.is_(False))
            .order_by(Follow.created_at.desc())
            .limit(6)
        ).all()
        for follow_row, follower in recent_follows:
            items.append(
                NotificationActivityItem(
                    id=f"notif-follow-{follower.id}",
                    kind="follow",
                    title=f"@{follower.username} started following you",
                    subtitle=follower.display_name,
                    link=f"/@{follower.username}",
                    created_at=follow_row.created_at,
                )
            )

    items.sort(key=lambda x: x.created_at, reverse=True)
    return items[:15]


@router.get("/top-questions", response_model=list[TopQuestionCard])
async def get_top_community_questions() -> list[TopQuestionCard]:
    """Returns the 'Top Questions' horizontal carousel items (from Image 4)."""
    return TOP_COMMUNITY_QUESTIONS


@router.post("/answers/upload-audio")
async def upload_voice_note_base64(
    payload: Base64AudioUploadRequest,
    current_user: User | FirebaseUser = Depends(get_current_user),
) -> dict:
    try:
        audio_url = save_base64_audio(payload.audio_base64, payload.file_ext)
        return {
            "audio_url": audio_url,
            "duration_sec": payload.duration_sec,
            "author_id": current_user.id,
        }
    except ValueError as exc:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Could not decode or save audio payload: {exc}",
        ) from exc
    except MediaStorageError as exc:
        logger.exception("Could not store uploaded audio.")
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Media storage is temporarily unavailable.",
        ) from exc


@router.post("/answers", response_model=QACardItem, status_code=status.HTTP_201_CREATED)
async def create_answer(
    payload: AnswerCreateRequest,
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QACardItem:
    from app.services import admin_ops_store

    if admin_ops_store.get_feature_flags().get("maintenance_mode") and not bool(
        getattr(current_user, "is_admin", False)
    ):
        raise HTTPException(
            status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
            detail="Que.fm is temporarily in maintenance mode. Please try again shortly.",
        )

    if isinstance(current_user, FirebaseUser):
        if not payload.text_body and not payload.audio_url and not payload.photo_url:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="An answer must include text, a photo, or a 15s voice note.",
            )
        peaks = payload.waveform_peaks or [
            0.25, 0.48, 0.72, 0.55, 0.88, 0.64, 0.35, 0.92, 0.78, 0.50, 0.66,
            0.84, 0.42, 0.75, 0.95, 0.61, 0.45, 0.80, 0.68, 0.52, 0.74, 0.89,
            0.40, 0.30,
        ]
        try:
            answer = firebase_answer_store.create_answer(
                question_id=payload.question_id,
                author_id=current_user.id,
                answer_type=payload.answer_type,
                text_body=payload.text_body,
                photo_url=payload.photo_url,
                audio_url=payload.audio_url,
                audio_duration_sec=payload.audio_duration_sec
                or (12 if payload.audio_url else None),
                waveform_peaks=peaks,
                track_title=payload.track_title,
                track_artist=payload.track_artist,
                card_theme=payload.card_theme,
                is_secret=payload.is_secret,
            )
            return _firebase_card_or_404(
                str(answer["id"]),
                viewer_id=current_user.id,
            )
        except LookupError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Question not found in your inbox.",
            ) from exc
        except FileExistsError as exc:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This question has already been answered.",
            ) from exc
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "answer") from exc

    question = db.execute(
        select(Question)
        .options(joinedload(Question.sender))
        .where(Question.id == payload.question_id, Question.recipient_id == current_user.id)
    ).scalar_one_or_none()

    if not question:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Question not found in your inbox.")

    existing_answer = db.execute(select(Answer).where(Answer.question_id == question.id)).scalar_one_or_none()
    if existing_answer:
        raise HTTPException(status_code=status.HTTP_409_CONFLICT, detail="This question has already been answered.")

    if not payload.text_body and not payload.audio_url and not payload.photo_url:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="An answer must include text, a photo, or a 15s voice note.",
        )

    peaks = payload.waveform_peaks or [
        0.25, 0.48, 0.72, 0.55, 0.88, 0.64, 0.35, 0.92, 0.78, 0.50, 0.66, 0.84,
        0.42, 0.75, 0.95, 0.61, 0.45, 0.80, 0.68, 0.52, 0.74, 0.89, 0.40, 0.30,
    ]

    answer = Answer(
        question_id=question.id,
        author_id=current_user.id,
        answer_type=payload.answer_type,
        text_body=payload.text_body,
        photo_url=payload.photo_url,
        audio_url=payload.audio_url,
        audio_duration_sec=payload.audio_duration_sec or (12 if payload.audio_url else None),
        waveform_peaks=json.dumps(peaks),
        track_title=payload.track_title,
        track_artist=payload.track_artist,
        card_theme=payload.card_theme,
        is_secret=payload.is_secret,
    )
    question.status = "answered"

    # Reward +25 flame coins (+20 extra VIP bonus if answering a Super Ask!) and increment Daily Answer Streak (once per day)
    super_bonus = 20 if bool(getattr(question, "is_super_ask", False)) else 0
    current_user.coins_balance = (getattr(current_user, "coins_balance", 150) or 150) + 25 + super_bonus
    now_utc = datetime.now(timezone.utc)
    next_streak, next_date = compute_next_streak(
        int(getattr(current_user, "streak_days", 0) or 0),
        getattr(current_user, "last_streak_date", None),
        now_utc.strftime("%Y-%m-%d"),
        (now_utc - timedelta(days=1)).strftime("%Y-%m-%d"),
    )
    current_user.streak_days = next_streak
    current_user.last_streak_date = next_date

    db.add(answer)
    db.commit()
    db.refresh(answer)

    full_answer = db.execute(
        select(Answer)
        .options(
            joinedload(Answer.question).joinedload(Question.sender),
            joinedload(Answer.author),
            joinedload(Answer.comments),
        )
        .where(Answer.id == answer.id)
    ).unique().scalar_one()

    return build_qa_card_item(db, full_answer)


@router.post("/answers/direct-prompt", response_model=QACardItem, status_code=status.HTTP_201_CREATED)
async def answer_top_question_directly(
    payload: DirectPromptAnswerRequest,
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> QACardItem:
    """
    Allows a user to tap 'Answer' on any Top Question carousel card on the Wall (Image 4)
    and publish their answer immediately.
    """
    if isinstance(current_user, FirebaseUser):
        peaks = payload.waveform_peaks or [
            0.3, 0.55, 0.78, 0.45, 0.9, 0.65, 0.4, 0.85, 0.7, 0.5, 0.75, 0.88,
        ]
        answer_type = (
            "hybrid"
            if payload.audio_url and payload.text_body
            else "voice"
            if payload.audio_url
            else "photo"
            if payload.photo_url and not payload.text_body
            else "text"
        )
        try:
            answer = firebase_answer_store.create_direct_answer(
                author_id=current_user.id,
                prompt_body=payload.prompt_body,
                prompt_tag=payload.prompt_tag,
                answer_type=answer_type,
                text_body=payload.text_body,
                photo_url=payload.photo_url,
                audio_url=payload.audio_url,
                audio_duration_sec=payload.audio_duration_sec,
                waveform_peaks=peaks,
            )
            return _firebase_card_or_404(str(answer["id"]), viewer_id=current_user.id)
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "answer") from exc

    question = Question(
        recipient_id=current_user.id,
        sender_id=None,
        is_anonymous=True,
        question_mode="shoutout",
        sender_hint="Top Question • Community Wall",
        prompt_tag=payload.prompt_tag,
        body=payload.prompt_body,
        toxicity_score=0.01,
        vibe_label="safe",
        vibe_reason="Community Top Question",
        status="answered",
    )
    db.add(question)
    db.flush()

    peaks = payload.waveform_peaks or [
        0.3, 0.55, 0.78, 0.45, 0.9, 0.65, 0.4, 0.85, 0.7, 0.5, 0.75, 0.88,
    ]
    ans_type = "hybrid" if (payload.audio_url and payload.text_body) else ("voice" if payload.audio_url else "text")

    answer = Answer(
        question_id=question.id,
        author_id=current_user.id,
        answer_type=ans_type,
        text_body=payload.text_body,
        photo_url=payload.photo_url,
        audio_url=payload.audio_url,
        audio_duration_sec=payload.audio_duration_sec,
        waveform_peaks=json.dumps(peaks),
        card_theme="sunset-glow",
    )
    current_user.coins_balance = (getattr(current_user, "coins_balance", 150) or 150) + 25

    db.add(answer)
    db.commit()
    db.refresh(answer)

    full_answer = db.execute(
        select(Answer)
        .options(
            joinedload(Answer.question).joinedload(Question.sender),
            joinedload(Answer.author),
            joinedload(Answer.comments),
        )
        .where(Answer.id == answer.id)
    ).unique().scalar_one()

    return build_qa_card_item(db, full_answer)


@router.post("/answers/{answer_id}/comments", response_model=AnswerCommentItem, status_code=status.HTTP_201_CREATED)
async def add_comment_to_answer(
    answer_id: str,
    payload: AnswerCommentCreateRequest,
    db: Session = Depends(get_db),
    current_user: Optional[User | FirebaseUser] = Depends(get_optional_current_user),
) -> AnswerCommentItem:
    """
    Anonymous or signed-in back-and-forth chat thread under any Q&A card (Image 5: 'Chat Anonymously').
    """
    if settings.FIREBASE_USER_STORE_ENABLED:
        vibe = evaluate_question_vibe(payload.body, "balanced")
        if not vibe.allowed:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=vibe.reason,
            )
        if payload.is_anonymous or current_user is None:
            is_anon = True
            sender_id = None
            label = "Anonymous"
        else:
            is_anon = False
            sender_id = current_user.id
            label = f"@{current_user.username}"
        try:
            comment = firebase_answer_store.add_comment(
                answer_id=answer_id,
                sender_id=sender_id,
                is_anonymous=is_anon,
                author_label=label,
                body=payload.body.strip(),
            )
            bundle = firebase_answer_store.get_answer_bundle(answer_id)
            if bundle:
                event_bus.publish(
                    bundle["author"].id,
                    "new_comment",
                    {
                        "answer_id": answer_id,
                        "author_label": label,
                        "body": payload.body[:70],
                    },
                )
            return AnswerCommentItem(**comment)
        except LookupError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Answer not found.",
            ) from exc
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "comment") from exc

    answer = db.execute(select(Answer).where(Answer.id == answer_id)).scalar_one_or_none()
    if not answer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Answer not found.")

    vibe = evaluate_question_vibe(payload.body, "balanced")
    if not vibe.allowed:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail=vibe.reason)

    is_anon = payload.is_anonymous or (current_user is None)
    label = "Anonymous" if is_anon else f"@{current_user.username}"  # type: ignore[union-attr]

    comment = AnswerComment(
        answer_id=answer.id,
        sender_id=None if is_anon else (current_user.id if current_user else None),
        is_anonymous=is_anon,
        author_label=label,
        body=payload.body.strip(),
    )
    db.add(comment)
    db.commit()
    db.refresh(comment)

    event_bus.publish(
        answer.author_id,
        "new_comment",
        {"answer_id": answer.id, "author_label": comment.author_label, "body": comment.body[:70]},
    )

    return AnswerCommentItem(
        id=comment.id,
        answer_id=comment.answer_id,
        is_anonymous=comment.is_anonymous,
        author_label=comment.author_label,
        body=comment.body,
        created_at=comment.created_at,
    )


@router.post("/answers/{answer_id}/comments/{comment_id}/approve", response_model=AnswerCommentItem)
async def approve_answer_comment(
    answer_id: str,
    comment_id: str,
    current_user: User | FirebaseUser = Depends(get_current_user),
) -> AnswerCommentItem:
    if isinstance(current_user, FirebaseUser):
        try:
            updated = firebase_answer_store.approve_comment(
                answer_id=answer_id,
                comment_id=comment_id,
                author_id=current_user.id,
            )
            return AnswerCommentItem(**updated)
        except LookupError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=str(exc),
            ) from exc
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "comment") from exc
    raise HTTPException(
        status_code=status.HTTP_404_NOT_FOUND,
        detail="Comment approval is only available with Firebase storage.",
    )


@router.patch("/answers/{answer_id}/comments/{comment_id}", response_model=AnswerCommentItem)
async def update_answer_comment(
    answer_id: str,
    comment_id: str,
    payload: AnswerCommentCreateRequest,
    db: Session = Depends(get_db),
    current_user: User | FirebaseUser = Depends(get_current_user),
) -> AnswerCommentItem:
    if isinstance(current_user, FirebaseUser):
        try:
            updated = firebase_answer_store.update_comment(
                answer_id=answer_id,
                comment_id=comment_id,
                actor_id=current_user.id,
                body=payload.body,
            )
            return AnswerCommentItem(**updated)
        except LookupError as exc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
        except PermissionError as exc:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "comment") from exc

    comment = db.execute(
        select(AnswerComment).where(
            AnswerComment.id == comment_id,
            AnswerComment.answer_id == answer_id,
        )
    ).scalar_one_or_none()
    if not comment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found.")
    if comment.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You can only edit your own replies.")
    comment.body = payload.body.strip()
    db.commit()
    db.refresh(comment)
    return AnswerCommentItem(
        id=comment.id,
        answer_id=comment.answer_id,
        is_anonymous=comment.is_anonymous,
        author_label=comment.author_label,
        body=comment.body,
        created_at=comment.created_at,
    )


@router.delete("/answers/{answer_id}/comments/{comment_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_answer_comment(
    answer_id: str,
    comment_id: str,
    db: Session = Depends(get_db),
    current_user: User | FirebaseUser = Depends(get_current_user),
) -> None:
    if isinstance(current_user, FirebaseUser):
        try:
            firebase_answer_store.delete_comment(
                answer_id=answer_id,
                comment_id=comment_id,
                actor_id=current_user.id,
            )
            return
        except LookupError as exc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail=str(exc)) from exc
        except PermissionError as exc:
            raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail=str(exc)) from exc
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "comment") from exc

    comment = db.execute(
        select(AnswerComment).where(
            AnswerComment.id == comment_id,
            AnswerComment.answer_id == answer_id,
        )
    ).scalar_one_or_none()
    if not comment:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Comment not found.")
    answer = db.execute(select(Answer).where(Answer.id == answer_id)).scalar_one_or_none()
    is_answer_owner = answer is not None and answer.author_id == current_user.id
    if not is_answer_owner and comment.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="You do not have permission to delete this reply.")
    db.delete(comment)
    db.commit()


def _reaction_actor(
    request: Request,
    current_user: Optional[User | FirebaseUser],
) -> tuple[str, Optional[str]]:
    if current_user is not None:
        return f"u_{current_user.id}", str(current_user.id)
    xff = request.headers.get("x-forwarded-for", "")
    client_ip = (xff.split(",")[0].strip() if xff else None) or (
        request.client.host if request.client else "unknown"
    )
    return f"ip_{client_ip}", None


@router.post("/answers/{answer_id}/like")
async def like_answer_card(
    answer_id: str,
    request: Request,
    db: Session = Depends(get_db),
    current_user: Optional[User | FirebaseUser] = Depends(get_optional_current_user),
) -> dict:
    actor_key, user_id = _reaction_actor(request, current_user)
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            return firebase_answer_store.like_answer(
                answer_id,
                actor_key=actor_key,
                user_id=user_id,
            )
        except LookupError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Answer card not found.",
            ) from exc
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "answer") from exc

    answer = db.execute(select(Answer).where(Answer.id == answer_id)).scalar_one_or_none()
    if not answer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Answer card not found.")
    answer.likes_count += 1
    db.commit()
    return {"answer_id": answer.id, "likes_count": answer.likes_count, "user_reaction": "heart"}


@router.post("/answers/{answer_id}/react")
async def react_to_answer_card(
    answer_id: str,
    request: Request,
    reaction: str = Query(..., pattern="^(heart|laugh|fire|wow)$"),
    db: Session = Depends(get_db),
    current_user: Optional[User | FirebaseUser] = Depends(get_optional_current_user),
) -> dict:
    """
    Quick Emoji Reactions ('heart', 'laugh', 'fire', 'wow') on Q&A cards.
    Enforces 1 reaction per user per answer (toggle off or switch).
    """
    actor_key, user_id = _reaction_actor(request, current_user)
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            return firebase_answer_store.react_to_answer(
                answer_id,
                reaction,
                actor_key=actor_key,
                user_id=user_id,
            )
        except LookupError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Answer card not found.",
            ) from exc
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "answer") from exc

    answer = db.execute(select(Answer).where(Answer.id == answer_id)).scalar_one_or_none()
    if not answer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Answer card not found.")

    counts = {"heart": int(answer.likes_count or 0), "laugh": 0, "fire": 2, "wow": 0}
    raw = getattr(answer, "reactions_json", None)
    if raw:
        try:
            loaded = json.loads(raw)
            if isinstance(loaded, dict):
                for k in ("heart", "laugh", "fire", "wow"):
                    if k in loaded:
                        counts[k] = int(loaded[k])
        except Exception:
            pass

    counts[reaction] = counts.get(reaction, 0) + 1
    answer.likes_count += 1
    counts["heart"] = max(counts["heart"], int(answer.likes_count))
    answer.reactions_json = json.dumps(counts)

    db.commit()
    return {
        "answer_id": answer.id,
        "likes_count": answer.likes_count,
        "reactions": counts,
        "user_reaction": reaction,
    }


@router.get("/answers/{answer_id}/reactors")
async def get_answer_reactors(
    answer_id: str,
) -> list[dict]:
    """
    Returns the list of signed-in users who reacted to this answer.
    """
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            return firebase_answer_store.list_answer_reactors(answer_id)
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "reactors") from exc
    return []


@router.post("/answers/{answer_id}/pin")
async def toggle_pin_answer(
    answer_id: str,
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """
    Feature 3: Pin or unpin a creator's favorite answer to the top of their profile.
    """
    if isinstance(current_user, FirebaseUser):
        try:
            is_pinned = firebase_answer_store.toggle_pin(
                current_user.id,
                answer_id,
            )
            return {"answer_id": answer_id, "is_pinned": is_pinned}
        except LookupError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Answer not found on your profile.",
            ) from exc
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "answer") from exc

    answer = db.execute(
        select(Answer).where(Answer.id == answer_id, Answer.author_id == current_user.id)
    ).scalar_one_or_none()
    if not answer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Answer not found on your profile.")

    new_pinned = not bool(getattr(answer, "is_pinned", False))
    if new_pinned:
        # Unpin other answers by this author so there is 1 clean featured pinned answer at the top
        other_answers = (
            db.execute(select(Answer).where(Answer.author_id == current_user.id)).scalars().all()
        )
        for oa in other_answers:
            oa.is_pinned = False

    answer.is_pinned = new_pinned
    db.commit()
    return {"answer_id": answer.id, "is_pinned": answer.is_pinned}


@router.post("/answers/{answer_id}/unlock-secret")
async def unlock_secret_answer_with_coins(
    answer_id: str,
    db: Session = Depends(get_db),
    current_user: Optional[User | FirebaseUser] = Depends(get_optional_current_user),
) -> dict:
    """
    Feature 1: Spend 50 Flame Coins (🔥) to unlock a blurred '🙈 Secret Answer' (Reference Image 6),
    and transfer +25 bonus coins to the answer's creator!
    """
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            return firebase_answer_store.unlock_secret_answer(
                answer_id,
                current_user.id if current_user else None,
            )
        except LookupError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Answer not found.",
            ) from exc
        except ValueError as exc:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"You need 50 🔥 Flame Coins to unlock this Secret Answer. {exc}",
            ) from exc
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "answer") from exc

    answer = db.execute(
        select(Answer).options(joinedload(Answer.author)).where(Answer.id == answer_id)
    ).scalar_one_or_none()
    if not answer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Answer not found.")

    cost = 50
    remaining_coins = 100
    if current_user:
        bal = int(getattr(current_user, "coins_balance", 150) or 150)
        if bal < cost:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"You need {cost} 🔥 Flame Coins to unlock this Secret Answer. Answer a question to earn +25 🔥!",
            )
        current_user.coins_balance = bal - cost
        remaining_coins = current_user.coins_balance

    if answer.author:
        answer.author.coins_balance = (getattr(answer.author, "coins_balance", 150) or 150) + 25

    db.commit()
    return {
        "unlocked": True,
        "answer_id": answer.id,
        "remaining_coins": remaining_coins,
    }


@router.post("/answers/{answer_id}/tip")
async def tip_answer_with_coins(
    answer_id: str,
    payload: dict[str, int],
    db: Session = Depends(get_db),
    current_user: User | FirebaseUser = Depends(get_current_user),
) -> dict[str, Any]:
    amount = int(payload.get("amount", 0) or 0)
    if amount < 1 or amount > 10000:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Coin amount must be between 1 and 10,000.",
        )

    if isinstance(current_user, FirebaseUser):
        bundle = firebase_answer_store.get_answer_bundle(answer_id)
        if bundle is None:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Answer not found.")
        author_id = str(bundle["author"].id)
        if author_id == str(current_user.id):
            raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot tip your own answer.")
        sender_bal = int(getattr(current_user, "coins_balance", 0) or 0)
        if sender_bal < amount:
            raise HTTPException(
                status_code=status.HTTP_402_PAYMENT_REQUIRED,
                detail=f"Not enough coins (you have {sender_bal}).",
            )
        from app.services import firebase_user_store
        firebase_user_store.adjust_coins(current_user.id, -amount)
        firebase_user_store.adjust_coins(author_id, amount)
        await live_events.publish(
            author_id,
            "new_tip",
            {
                "answer_id": answer_id,
                "from_username": current_user.username,
                "amount": amount,
            },
        )
        return {
            "answer_id": answer_id,
            "amount": amount,
            "remaining_coins": sender_bal - amount,
        }

    answer = db.execute(
        select(Answer).options(joinedload(Answer.author)).where(Answer.id == answer_id)
    ).scalar_one_or_none()
    if not answer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Answer not found.")
    if answer.author_id == current_user.id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="You cannot tip your own answer.")
    sender_bal = int(getattr(current_user, "coins_balance", 0) or 0)
    if sender_bal < amount:
        raise HTTPException(
            status_code=status.HTTP_402_PAYMENT_REQUIRED,
            detail=f"Not enough coins (you have {sender_bal}).",
        )
    current_user.coins_balance = sender_bal - amount
    if answer.author:
        answer.author.coins_balance = int(getattr(answer.author, "coins_balance", 0) or 0) + amount
    db.commit()
    await live_events.publish(
        answer.author_id,
        "new_tip",
        {
            "answer_id": answer_id,
            "from_username": current_user.username,
            "amount": amount,
        },
    )
    return {
        "answer_id": answer_id,
        "amount": amount,
        "remaining_coins": current_user.coins_balance,
    }


@router.post("/answers/{answer_id}/vote")
async def vote_on_versus_poll(
    answer_id: str,
    request: Request,
    option: str = Query(..., pattern="^(a|b)$"),
    db: Session = Depends(get_db),
    current_user: Optional[User | FirebaseUser] = Depends(get_optional_current_user),
) -> dict:
    """
    Interactive 1-tap voting on Versus Poll Q&A cards ('Option A vs Option B').
    Enforces 1 vote per user per poll (allowing switching between A and B).
    """
    if settings.FIREBASE_USER_STORE_ENABLED:
        actor_key, _ = _reaction_actor(request, current_user)
        try:
            result = firebase_answer_store.vote_on_answer(
                answer_id,
                option,
                actor_key=actor_key,
            )
            # Publish SSE event for real-time updates
            bundle = firebase_answer_store.get_answer_bundle(answer_id)
            if bundle:
                event_bus.publish(
                    bundle["author"].id,
                    "poll_update",
                    {
                        "answer_id": answer_id,
                        "poll_votes_a": result["poll_votes_a"],
                        "poll_votes_b": result["poll_votes_b"],
                        "percent_a": result["percent_a"],
                        "percent_b": result["percent_b"],
                    },
                )
            return result
        except LookupError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Answer card not found.",
            ) from exc
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "answer") from exc

    answer = db.execute(select(Answer).where(Answer.id == answer_id)).scalar_one_or_none()
    if not answer:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Answer card not found.")

    votes_a = int(getattr(answer, "poll_votes_a", 1) or 1)
    votes_b = int(getattr(answer, "poll_votes_b", 1) or 1)
    if option == "a":
        votes_a += 1
        answer.poll_votes_a = votes_a
    else:
        votes_b += 1
        answer.poll_votes_b = votes_b

    db.commit()
    total = max(1, votes_a + votes_b)
    result = {
        "answer_id": answer.id,
        "poll_votes_a": votes_a,
        "poll_votes_b": votes_b,
        "percent_a": round((votes_a / total) * 100),
        "percent_b": round((votes_b / total) * 100),
    }

    # Publish SSE event for real-time updates
    question = db.execute(select(Question).where(Question.id == answer.question_id)).scalar_one_or_none()
    if question:
        event_bus.publish(
            question.recipient_id,
            "poll_update",
            {
                "answer_id": answer_id,
                "poll_votes_a": votes_a,
                "poll_votes_b": votes_b,
                "percent_a": result["percent_a"],
                "percent_b": result["percent_b"],
            },
        )

    return result


@router.get("/answers/{answer_id}", response_model=QACardItem)
async def get_single_answer_card(
    answer_id: str,
    db: Session = Depends(get_db),
    current_user: Optional[User | FirebaseUser] = Depends(get_optional_current_user),
) -> QACardItem:
    """
    Returns a single Q&A card by ID for individual permalink pages (/q/[answerId]) and OpenGraph previews.
    """
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            return _firebase_card_or_404(
                answer_id,
                viewer_id=current_user.id if current_user else None,
            )
        except HTTPException:
            raise
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "answer") from exc

    ans = (
        db.execute(
            select(Answer)
            .options(
                joinedload(Answer.question).joinedload(Question.sender),
                joinedload(Answer.author),
                joinedload(Answer.comments),
            )
            .where(Answer.id == answer_id)
        )
        .unique()
        .scalar_one_or_none()
    )
    if not ans:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Q&A card not found.")
    return build_qa_card_item(db, ans, viewer_id=current_user.id if current_user else None)


@router.post("/answers/{answer_id}/bookmark")
async def toggle_bookmark_answer(
    answer_id: str,
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    """
    Save or unsave a favorite Q&A card to the user's personal Bookmarks ('Saved' tab on the Wall).
    """
    if isinstance(current_user, FirebaseUser):
        try:
            bookmarked = firebase_answer_store.toggle_bookmark(
                current_user.id,
                answer_id,
            )
            return {"bookmarked": bookmarked, "answer_id": answer_id}
        except LookupError as exc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Answer card not found.",
            ) from exc
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "bookmark") from exc

    ans = db.execute(select(Answer).where(Answer.id == answer_id)).scalar_one_or_none()
    if not ans:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Answer card not found.")

    existing = db.execute(
        select(Bookmark).where(Bookmark.user_id == current_user.id, Bookmark.answer_id == answer_id)
    ).scalar_one_or_none()

    if existing:
        db.delete(existing)
        db.commit()
        return {"bookmarked": False, "answer_id": answer_id}

    db.add(Bookmark(user_id=current_user.id, answer_id=answer_id))
    db.commit()
    return {"bookmarked": True, "answer_id": answer_id}


@router.delete("/answers/{answer_id}")
async def delete_my_answer(
    answer_id: str,
    current_user: User | FirebaseUser = Depends(get_current_user),
    db: Session = Depends(get_db),
) -> dict:
    if isinstance(current_user, FirebaseUser):
        try:
            deleted = firebase_answer_store.delete_answer(
                answer_id,
                current_user.id,
            )
            if not deleted:
                raise HTTPException(
                    status_code=status.HTTP_404_NOT_FOUND,
                    detail="Answer not found or you do not have permission to delete it.",
                )
            return {"deleted": True, "answer_id": answer_id}
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "answer") from exc

    answer = db.execute(
        select(Answer).where(Answer.id == answer_id, Answer.author_id == current_user.id)
    ).scalar_one_or_none()
    if not answer:
        raise HTTPException(
            status_code=status.HTTP_404_NOT_FOUND,
            detail="Answer not found or you do not have permission to delete it.",
        )
    db.delete(answer)
    db.commit()
    return {"deleted": True, "answer_id": answer_id}


@router.get("/feed", response_model=list[QACardItem])
async def get_public_feed(
    tab: str = Query(default="discover", description="discover, voice, following, or saved"),
    prompt_tag: Optional[str] = Query(default=None, max_length=64),
    q: Optional[str] = Query(default=None, max_length=120, description="Optional search or hashtag filter"),
    limit: int = Query(default=30, ge=1, le=100),
    offset: int = Query(default=0, ge=0, le=5000),
    db: Session = Depends(get_db),
    current_user: Optional[User | FirebaseUser] = Depends(get_optional_current_user),
) -> list[QACardItem]:
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            if tab == "saved":
                if not current_user:
                    return []
                answer_ids = firebase_answer_store.list_bookmarked_answer_ids(
                    current_user.id
                )
            elif tab == "following":
                if not current_user:
                    return []
                followed_ids = get_following_ids(current_user.id)
                answer_ids = [
                    answer_id
                    for author_id in followed_ids
                    for answer_id in firebase_answer_store.list_user_answer_ids(
                        author_id
                    )
                ]
            else:
                answer_ids = firebase_answer_store.list_public_answer_ids()

            has_search = bool(q and q.strip())
            has_tag = bool(prompt_tag and prompt_tag != "all")
            if tab == "discover" and not has_search and not has_tag:
                target_ids = answer_ids[offset : offset + limit]
                bundles = firebase_answer_store.get_answer_bundles(target_ids)
            else:
                bundles = firebase_answer_store.get_answer_bundles(answer_ids)

            viewer_id = current_user.id if current_user else None
            bookmarked_ids = (
                firebase_answer_store.get_user_bookmark_set(viewer_id)
                if viewer_id
                else set()
            )
            cards: list[QACardItem] = []
            for bundle in bundles:
                answer = bundle["answer"]
                question = bundle["question"]
                if tab == "voice" and not answer.get("audio_url"):
                    continue
                if has_tag and question.prompt_tag != prompt_tag:
                    continue
                if has_search:
                    term = (q or "").strip().lstrip("#").lower()
                    searchable = " ".join(
                        str(value or "")
                        for value in (
                            question.body,
                            answer.get("text_body"),
                            question.prompt_tag,
                        )
                    ).lower()
                    if term not in searchable:
                        continue
                cards.append(
                    build_firebase_qa_card_item(
                        bundle,
                        viewer_id=viewer_id,
                        bookmarked_ids=bookmarked_ids,
                    )
                )
            def _card_latest_activity(card: QACardItem) -> datetime:
                latest = card.answered_at
                for c in card.comments:
                    if c.is_approved is not False and c.created_at > latest:
                        latest = c.created_at
                return latest

            cards.sort(key=_card_latest_activity, reverse=True)
            if tab == "discover" and not has_search and not has_tag:
                return cards
            return cards[offset : offset + limit]
        except (FirebaseError, FirebaseAdminConfigurationError) as exc:
            raise _firebase_storage_error(exc, "feed") from exc

    stmt = (
        select(Answer)
        .join(Question, Answer.question_id == Question.id)
        .options(
            joinedload(Answer.question).joinedload(Question.sender),
            joinedload(Answer.author),
            joinedload(Answer.comments),
        )
    )

    if tab == "voice":
        stmt = stmt.where(Answer.audio_url.is_not(None))
    elif tab == "saved":
        if not current_user:
            return []
        saved_ids = (
            db.execute(select(Bookmark.answer_id).where(Bookmark.user_id == current_user.id))
            .scalars()
            .all()
        )
        if not saved_ids:
            return []
        stmt = stmt.where(Answer.id.in_(saved_ids))
    elif tab == "following":
        if not current_user:
            return []
        followed_ids = (
            db.execute(
                select(Follow.following_id).where(Follow.follower_id == current_user.id)
            )
            .scalars()
            .all()
        )
        if not followed_ids:
            return []
        stmt = stmt.where(Answer.author_id.in_(followed_ids))

    if prompt_tag and prompt_tag != "all":
        stmt = stmt.where(Question.prompt_tag == prompt_tag)

    if q and q.strip():
        clean_q = f"%{q.strip().lstrip('#').lower()}%"
        stmt = stmt.where(
            or_(
                Question.body.ilike(clean_q),
                Answer.text_body.ilike(clean_q),
                Question.prompt_tag.ilike(clean_q),
            )
        )

    stmt = stmt.order_by(Answer.created_at.desc()).offset(offset).limit(limit)
    answers = db.execute(stmt).unique().scalars().all()
    viewer_id = current_user.id if current_user else None
    return [build_qa_card_item(db, ans, viewer_id=viewer_id) for ans in answers]


@router.post("/moderation/vibe-check", response_model=VibeCheckResponse)
async def preview_vibe_shield(payload: VibeCheckRequest) -> VibeCheckResponse:
    res = evaluate_question_vibe(payload.body, payload.vibe_filter_level)
    return VibeCheckResponse(
        toxicity_score=res.toxicity_score,
        vibe_label=res.vibe_label,
        allowed=res.allowed,
        reason=res.reason,
    )
