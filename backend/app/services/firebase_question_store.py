import uuid
from dataclasses import dataclass
from datetime import datetime
from typing import Any, Optional

from firebase_admin import db

from app.core.config import settings
from app.services.firebase_admin_app import get_firebase_admin_app


@dataclass
class FirebaseQuestion:
    id: str
    recipient_id: str
    sender_id: Optional[str]
    is_anonymous: bool
    body: str
    toxicity_score: float
    vibe_label: str
    status: str
    created_at: datetime
    sender_fingerprint: Optional[str] = None
    sender_hint: Optional[str] = None
    prompt_tag: Optional[str] = None
    question_mode: str = "friend"
    poll_option_a: Optional[str] = None
    poll_option_b: Optional[str] = None
    is_super_ask: bool = False
    vibe_reason: Optional[str] = None


def _app():
    return get_firebase_admin_app(feature_enabled=settings.FIREBASE_USER_STORE_ENABLED)


def _decode_question(question_id: str, record: Any) -> Optional[FirebaseQuestion]:
    if not isinstance(record, dict):
        return None
    try:
        created_at = datetime.fromisoformat(
            str(record["created_at"]).replace("Z", "+00:00")
        )
        return FirebaseQuestion(
            id=question_id,
            recipient_id=str(record["recipient_id"]),
            sender_id=record.get("sender_id"),
            is_anonymous=bool(record.get("is_anonymous", True)),
            body=str(record["body"]),
            toxicity_score=float(record.get("toxicity_score", 0)),
            vibe_label=str(record.get("vibe_label", "safe")),
            status=str(record.get("status", "pending")),
            created_at=created_at,
            sender_fingerprint=record.get("sender_fingerprint"),
            sender_hint=record.get("sender_hint"),
            prompt_tag=record.get("prompt_tag"),
            question_mode=str(record.get("question_mode", "friend")),
            poll_option_a=record.get("poll_option_a"),
            poll_option_b=record.get("poll_option_b"),
            is_super_ask=bool(record.get("is_super_ask", False)),
            vibe_reason=record.get("vibe_reason"),
        )
    except (KeyError, TypeError, ValueError) as exc:
        raise ValueError(f"Firebase question record {question_id!r} is invalid.") from exc


def _increment_pending_count(user_id: str, delta: int) -> None:
    reference = db.reference(
        f"/users/{user_id}/pending_inbox_count",
        app=_app(),
    )
    reference.transaction(lambda value: max(0, int(value or 0) + delta))


def spend_user_coins(user_id: str, amount: int) -> bool:
    reference = db.reference(f"/users/{user_id}/coins_balance", app=_app())
    can_spend = False

    def deduct(value: Any) -> Any:
        nonlocal can_spend
        balance = int(value or 0)
        can_spend = balance >= amount
        return balance - amount if can_spend else balance

    reference.transaction(deduct)
    return can_spend


def refund_user_coins(user_id: str, amount: int) -> None:
    reference = db.reference(f"/users/{user_id}/coins_balance", app=_app())
    reference.transaction(lambda value: int(value or 0) + amount)


def is_fingerprint_blocked(user_id: str, fingerprint: str) -> bool:
    return bool(
        db.reference(
            f"/blockedFingerprints/{user_id}/{fingerprint}",
            app=_app(),
        ).get()
    )


def count_fingerprint_questions(user_id: str, fingerprint: str) -> int:
    questions = (
        db.reference(
            f"/questionFingerprintIndex/{user_id}/{fingerprint}",
            app=_app(),
        ).get()
        or {}
    )
    return len(questions) if isinstance(questions, dict) else 0


def list_user_questions(
    user_id: str,
    *,
    status_filter: Optional[str] = None,
    mode_filter: Optional[str] = None,
) -> list[FirebaseQuestion]:
    records = db.reference(f"/userQuestions/{user_id}", app=_app()).get() or {}
    if not isinstance(records, dict):
        raise ValueError("Firebase user inbox has an invalid shape.")
    questions = []
    for question_id, record in records.items():
        question = _decode_question(str(question_id), record)
        if question is None:
            continue
        if status_filter and status_filter != "all" and question.status != status_filter:
            continue
        if mode_filter and mode_filter != "all":
            if mode_filter == "personal" and question.is_anonymous:
                continue
            if mode_filter == "vip" and not question.is_super_ask:
                continue
            if mode_filter not in {"personal", "vip"} and question.question_mode != mode_filter:
                continue
        questions.append(question)
    return sorted(
        questions,
        key=lambda question: (
            question.is_super_ask,
            question.created_at,
        ),
        reverse=True,
    )


def get_question(question_id: str) -> Optional[FirebaseQuestion]:
    record = db.reference(f"/questions/{question_id}", app=_app()).get()
    return _decode_question(question_id, record)


def list_all_questions() -> list[FirebaseQuestion]:
    records = db.reference("/questions", app=_app()).get() or {}
    if not isinstance(records, dict):
        raise ValueError("Firebase questions collection has an invalid shape.")
    questions = [
        question
        for question_id, record in records.items()
        if (question := _decode_question(str(question_id), record)) is not None
    ]
    return sorted(questions, key=lambda question: question.created_at, reverse=True)


def create_question(record: dict[str, Any]) -> FirebaseQuestion:
    question_id = str(record.get("id") or uuid.uuid4())
    recipient_id = str(record["recipient_id"])
    paths: dict[str, Any] = {
        f"questions/{question_id}": record,
        f"userQuestions/{recipient_id}/{question_id}": record,
        f"questionRecipientIndex/{recipient_id}/{question_id}": True,
    }
    fingerprint = record.get("sender_fingerprint")
    if fingerprint:
        paths[
            f"questionFingerprintIndex/{recipient_id}/{fingerprint}/{question_id}"
        ] = True
    db.reference("/", app=_app()).update(paths)
    if record.get("status") == "pending":
        _increment_pending_count(recipient_id, 1)
    question = _decode_question(question_id, record)
    if question is None:
        raise RuntimeError("New Firebase question could not be decoded.")
    return question


def update_question_status(
    question_id: str,
    recipient_id: str,
    new_status: str,
) -> Optional[FirebaseQuestion]:
    reference = db.reference(f"/questions/{question_id}", app=_app())
    if reference.get() is None:
        return None
    prior_status: Optional[str] = None

    def update_record(current: Any) -> Any:
        nonlocal prior_status
        if not isinstance(current, dict) or current.get("recipient_id") != recipient_id:
            return current
        prior_status = str(current.get("status", "pending"))
        if prior_status == new_status:
            return current
        updated = dict(current)
        updated["status"] = new_status
        return updated

    record = reference.transaction(update_record)
    if not isinstance(record, dict) or record.get("recipient_id") != recipient_id:
        return None
    if prior_status != new_status:
        delta = int(new_status == "pending") - int(prior_status == "pending")
        db.reference(
            f"/userQuestions/{recipient_id}/{question_id}",
            app=_app(),
        ).update({"status": new_status})
        if delta:
            _increment_pending_count(recipient_id, delta)
    return _decode_question(question_id, record)


def approve_question(question_id: str) -> Optional[FirebaseQuestion]:
    reference = db.reference(f"/questions/{question_id}", app=_app())
    prior_status: Optional[str] = None

    def approve(current: Any) -> Any:
        nonlocal prior_status
        if not isinstance(current, dict):
            return current
        prior_status = str(current.get("status", "pending"))
        updated = dict(current)
        updated["status"] = "pending"
        updated["vibe_label"] = "safe"
        updated["vibe_reason"] = "Approved by Platform Controller"
        return updated

    record = reference.transaction(approve)
    if not isinstance(record, dict):
        return None
    recipient_id = str(record["recipient_id"])
    db.reference(f"/userQuestions/{recipient_id}/{question_id}", app=_app()).update(
        {
            "status": "pending",
            "vibe_label": "safe",
            "vibe_reason": "Approved by Platform Controller",
        }
    )
    if prior_status != "pending":
        _increment_pending_count(recipient_id, 1)
    return _decode_question(question_id, record)


def delete_question(question_id: str) -> Optional[FirebaseQuestion]:
    question = get_question(question_id)
    if question is None:
        return None
    paths: dict[str, Any] = {
        f"questions/{question_id}": None,
        f"userQuestions/{question.recipient_id}/{question_id}": None,
        f"questionRecipientIndex/{question.recipient_id}/{question_id}": None,
    }
    if question.sender_fingerprint:
        paths[
            f"questionFingerprintIndex/{question.recipient_id}/"
            f"{question.sender_fingerprint}/{question_id}"
        ] = None
    db.reference("/", app=_app()).update(paths)
    if question.status == "pending":
        _increment_pending_count(question.recipient_id, -1)
    return question


def clear_blocked_questions(user_id: str) -> int:
    blocked = list_user_questions(user_id, status_filter="blocked")
    updates: dict[str, Any] = {}
    for question in blocked:
        updates[f"userQuestions/{user_id}/{question.id}"] = None
        updates[f"questionRecipientIndex/{user_id}/{question.id}"] = None
    if updates:
        db.reference("/", app=_app()).update(updates)
    return len(blocked)


def block_fingerprint(
    user_id: str,
    fingerprint: str,
    reason: str,
) -> int:
    db.reference(
        f"/blockedFingerprints/{user_id}/{fingerprint}",
        app=_app(),
    ).set({"reason": reason, "created_at": datetime.now().astimezone().isoformat()})
    matching = [
        question
        for question in list_user_questions(user_id)
        if question.sender_fingerprint == fingerprint
        and question.status == "pending"
    ]
    for question in matching:
        update_question_status(question.id, user_id, "blocked")
    return len(matching)


