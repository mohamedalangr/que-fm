import uuid
from datetime import datetime, timezone
from typing import Any, Optional

from firebase_admin import db

from app.core.config import settings
from app.services.firebase_admin_app import get_firebase_admin_app
from app.services.firebase_question_store import get_question, update_question_status
from app.services.firebase_user_store import get_user_by_id

DEFAULT_REACTIONS = {"heart": 0, "laugh": 0, "fire": 2, "wow": 0}


def _app():
    return get_firebase_admin_app(feature_enabled=settings.FIREBASE_USER_STORE_ENABLED)


def _record(path: str) -> Any:
    return db.reference(path, app=_app()).get()


def _change_user_record(user_id: str, change: Any) -> dict[str, Any]:
    reference = db.reference(f"/users/{user_id}", app=_app())
    if reference.get() is None:
        raise KeyError("User not found.")
    result = reference.transaction(change)
    if not isinstance(result, dict):
        raise ValueError("Firebase user record has an invalid shape.")
    return result


def _change_user_coins(user_id: str, delta: int, minimum: int = 0) -> Optional[int]:
    updated_balance: Optional[int] = None

    def update(record: Any) -> Any:
        nonlocal updated_balance
        if not isinstance(record, dict):
            return record
        balance = int(record.get("coins_balance", 0))
        if balance + delta < minimum:
            updated_balance = None
            return record
        updated_balance = balance + delta
        updated = dict(record)
        updated["coins_balance"] = updated_balance
        return updated

    _change_user_record(user_id, update)
    return updated_balance


def get_answer_record(answer_id: str) -> Optional[dict[str, Any]]:
    value = _record(f"/answers/{answer_id}")
    return value if isinstance(value, dict) else None


def get_question_answer_id(question_id: str) -> Optional[str]:
    value = _record(f"/questionAnswers/{question_id}")
    return str(value) if value else None


def get_answer_bundle(answer_id: str) -> Optional[dict[str, Any]]:
    answer = get_answer_record(answer_id)
    if answer is None:
        return None
    question_id = str(answer["question_id"])
    question = get_question(question_id)
    author = get_user_by_id(str(answer["author_id"]))
    if question is None or author is None:
        raise ValueError("Firebase answer has a missing question or author.")
    comments = _record(f"/answerComments/{answer_id}") or {}
    if not isinstance(comments, dict):
        raise ValueError("Firebase answer comments have an invalid shape.")
    sender = (
        get_user_by_id(question.sender_id)
        if question.sender_id and not question.is_anonymous
        else None
    )
    pin_id = _record(f"/userPinnedAnswers/{author.id}")
    return {
        "answer": answer,
        "question": question,
        "author": author,
        "sender": sender,
        "comments": comments,
        "is_pinned": pin_id == answer_id,
    }


def _reserve_answer(question_id: str, answer_id: str) -> bool:
    reference = db.reference(f"/questionAnswers/{question_id}", app=_app())
    value = reference.transaction(
        lambda existing: answer_id if existing is None else existing
    )
    return value == answer_id


def _release_answer(question_id: str, answer_id: str) -> None:
    reference = db.reference(f"/questionAnswers/{question_id}", app=_app())
    if reference.get() == answer_id:
        reference.delete()


def _write_answer(answer: dict[str, Any]) -> None:
    answer_id = str(answer["id"])
    author_id = str(answer["author_id"])
    question_id = str(answer["question_id"])
    paths = {
        f"answers/{answer_id}": answer,
        f"userAnswers/{author_id}/{answer_id}": True,
        f"publicFeed/{answer_id}": True,
    }
    db.reference("/", app=_app()).update(paths)
    update_question_status(question_id, author_id, "answered")
    _change_user_record(
        author_id,
        lambda user: {
            **user,
            "answered_count": int(user.get("answered_count", 0)) + 1,
            "voice_answers_count": int(user.get("voice_answers_count", 0))
            + int(bool(answer.get("audio_url"))),
            "coins_balance": int(user.get("coins_balance", 0))
            + int(answer.get("coins_reward", 25)),
            "streak_days": int(user.get("streak_days", 0)) + 1,
        },
    )


def create_answer(
    *,
    question_id: str,
    author_id: str,
    answer_type: str,
    text_body: Optional[str],
    photo_url: Optional[str],
    audio_url: Optional[str],
    audio_duration_sec: Optional[int],
    waveform_peaks: list[float],
    track_title: Optional[str],
    track_artist: Optional[str],
    card_theme: str,
    is_secret: bool,
) -> dict[str, Any]:
    question = get_question(question_id)
    if question is None or question.recipient_id != author_id:
        raise LookupError("Question not found in your inbox.")
    if _record(f"/questionAnswers/{question_id}"):
        raise FileExistsError("This question has already been answered.")

    answer_id = str(uuid.uuid4())
    if not _reserve_answer(question_id, answer_id):
        raise FileExistsError("This question has already been answered.")
    answer = {
        "id": answer_id,
        "question_id": question_id,
        "author_id": author_id,
        "answer_type": answer_type,
        "text_body": text_body,
        "photo_url": photo_url,
        "audio_url": audio_url,
        "audio_duration_sec": audio_duration_sec,
        "waveform_peaks": waveform_peaks,
        "track_title": track_title,
        "track_artist": track_artist,
        "card_theme": card_theme,
        "likes_count": 0,
        "is_secret": is_secret,
        "reactions": dict(DEFAULT_REACTIONS),
        "poll_votes_a": 1,
        "poll_votes_b": 1,
        "created_at": datetime.now(timezone.utc).isoformat(),
        "coins_reward": 25 + (20 if question.is_super_ask else 0),
    }
    try:
        _write_answer(answer)
    except Exception:
        _release_answer(question_id, answer_id)
        raise
    return answer


def create_direct_answer(
    *,
    author_id: str,
    prompt_body: str,
    prompt_tag: str,
    answer_type: str,
    text_body: Optional[str],
    photo_url: Optional[str],
    audio_url: Optional[str],
    audio_duration_sec: Optional[int],
    waveform_peaks: list[float],
) -> dict[str, Any]:
    from app.services.firebase_question_store import create_question

    created_at = datetime.now(timezone.utc).isoformat()
    question_id = str(uuid.uuid4())
    question_record = {
        "id": question_id,
        "recipient_id": author_id,
        "sender_id": None,
        "is_anonymous": True,
        "question_mode": "shoutout",
        "is_super_ask": False,
        "poll_option_a": None,
        "poll_option_b": None,
        "sender_fingerprint": None,
        "sender_hint": "Top Question • Community Wall",
        "prompt_tag": prompt_tag,
        "body": prompt_body,
        "toxicity_score": 0.01,
        "vibe_label": "safe",
        "vibe_reason": "Community Top Question",
        "status": "answered",
        "created_at": created_at,
    }
    question = create_question(question_record)
    answer_id = str(uuid.uuid4())
    answer = {
        "id": answer_id,
        "question_id": question.id,
        "author_id": author_id,
        "answer_type": answer_type,
        "text_body": text_body,
        "photo_url": photo_url,
        "audio_url": audio_url,
        "audio_duration_sec": audio_duration_sec,
        "waveform_peaks": waveform_peaks,
        "track_title": None,
        "track_artist": None,
        "card_theme": "sunset-glow",
        "likes_count": 0,
        "is_secret": False,
        "reactions": dict(DEFAULT_REACTIONS),
        "poll_votes_a": 1,
        "poll_votes_b": 1,
        "created_at": created_at,
        "coins_reward": 25,
    }
    if not _reserve_answer(question.id, answer_id):
        raise FileExistsError("This question has already been answered.")
    try:
        _write_answer(answer)
    except Exception:
        _release_answer(question.id, answer_id)
        raise
    return answer


def list_public_answer_ids(limit: Optional[int] = None) -> list[str]:
    records = _record("/publicFeed") or {}
    if not isinstance(records, dict):
        raise ValueError("Firebase public feed index has an invalid shape.")
    answers = [
        (str(answer_id), get_answer_record(str(answer_id)))
        for answer_id in records
    ]
    answers = [
        (answer_id, answer)
        for answer_id, answer in answers
        if answer is not None
    ]
    answers.sort(
        key=lambda item: str(item[1].get("created_at", "")),
        reverse=True,
    )
    answer_ids = [answer_id for answer_id, _ in answers]
    return answer_ids if limit is None else answer_ids[:limit]


def list_user_answer_ids(user_id: str) -> list[str]:
    records = _record(f"/userAnswers/{user_id}") or {}
    if not isinstance(records, dict):
        raise ValueError("Firebase user answers index has an invalid shape.")
    pinned_answer_id = str(_record(f"/userPinnedAnswers/{user_id}") or "")
    answers = [
        (str(answer_id), get_answer_record(str(answer_id)))
        for answer_id in records
    ]
    answers = [
        (answer_id, answer)
        for answer_id, answer in answers
        if answer is not None
    ]
    answers.sort(
        key=lambda item: (
            item[0] == pinned_answer_id,
            str(item[1].get("created_at", "")),
        ),
        reverse=True,
    )
    return [answer_id for answer_id, _ in answers]


def _mutate_answer(answer_id: str, mutation: Any) -> dict[str, Any]:
    reference = db.reference(f"/answers/{answer_id}", app=_app())
    if reference.get() is None:
        raise LookupError("Answer not found.")
    result = reference.transaction(mutation)
    if not isinstance(result, dict):
        raise ValueError("Firebase answer record has an invalid shape.")
    return result


def _safe_actor_key(raw: str) -> str:
    return "".join(ch if ch.isalnum() or ch in ("-", "_") else "_" for ch in raw)[:120]


def react_to_answer(
    answer_id: str,
    reaction: str,
    actor_key: Optional[str] = None,
    user_id: Optional[str] = None,
) -> dict[str, Any]:
    safe_key = _safe_actor_key(actor_key or user_id or "anonymous")
    reactor_ref = db.reference(f"/answerReactors/{answer_id}/{safe_key}", app=_app())
    existing = reactor_ref.get()
    prev_reaction = (
        str(existing.get("reaction"))
        if isinstance(existing, dict) and existing.get("reaction")
        else None
    )

    if prev_reaction == reaction:
        # Toggle OFF
        reactor_ref.delete()
        next_reaction: Optional[str] = None
        likes_delta = -1
    elif prev_reaction:
        # Switch reaction
        reactor_ref.set(
            {
                "reaction": reaction,
                "user_id": user_id,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        next_reaction = reaction
        likes_delta = 0
    else:
        # New reaction
        reactor_ref.set(
            {
                "reaction": reaction,
                "user_id": user_id,
                "updated_at": datetime.now(timezone.utc).isoformat(),
            }
        )
        next_reaction = reaction
        likes_delta = 1

    def apply_reaction(answer: Any) -> Any:
        if not isinstance(answer, dict):
            return answer
        updated = dict(answer)
        reactions = {**DEFAULT_REACTIONS, **(updated.get("reactions") or {})}
        if prev_reaction:
            reactions[prev_reaction] = max(0, int(reactions.get(prev_reaction, 0)) - 1)
        if next_reaction:
            reactions[next_reaction] = int(reactions.get(next_reaction, 0)) + 1
        updated["likes_count"] = max(0, int(updated.get("likes_count", 0)) + likes_delta)
        updated["reactions"] = reactions
        return updated

    answer = _mutate_answer(answer_id, apply_reaction)
    if likes_delta != 0:
        _change_user_record(
            str(answer["author_id"]),
            lambda user: {
                **user,
                "total_likes_count": max(
                    0, int(user.get("total_likes_count", 0)) + likes_delta
                ),
            },
        )
    return {
        "answer_id": answer_id,
        "likes_count": answer["likes_count"],
        "reactions": answer.get("reactions", DEFAULT_REACTIONS),
        "user_reaction": next_reaction,
    }


def like_answer(
    answer_id: str,
    actor_key: Optional[str] = None,
    user_id: Optional[str] = None,
) -> dict[str, Any]:
    return react_to_answer(
        answer_id,
        "heart",
        actor_key=actor_key,
        user_id=user_id,
    )


def list_answer_reactors(answer_id: str) -> list[dict[str, Any]]:
    raw = _record(f"/answerReactors/{answer_id}") or {}
    if not isinstance(raw, dict):
        return []
    reactors: list[dict[str, Any]] = []
    for entry in raw.values():
        if not isinstance(entry, dict):
            continue
        uid = entry.get("user_id")
        reaction = str(entry.get("reaction") or "heart")
        updated_at = str(entry.get("updated_at") or "")
        if uid:
            user = get_user_by_id(str(uid))
            if user:
                reactors.append(
                    {
                        "user_id": user.id,
                        "username": user.username,
                        "display_name": user.display_name,
                        "avatar_url": user.avatar_url,
                        "is_verified": bool(user.is_verified),
                        "reaction": reaction,
                        "updated_at": updated_at,
                    }
                )
    reactors.sort(key=lambda r: r.get("updated_at", ""), reverse=True)
    return reactors


def vote_on_answer(
    answer_id: str,
    option: str,
    actor_key: Optional[str] = None,
) -> dict[str, Any]:
    prev_option: Optional[str] = None
    if actor_key:
        safe_key = _safe_actor_key(actor_key)
        vote_ref = db.reference(f"/answerPollVotes/{answer_id}/{safe_key}", app=_app())
        existing = vote_ref.get()
        if existing in ("a", "b"):
            prev_option = str(existing)
        if prev_option == option:
            # Already voted for this option — return current totals without inflating
            answer = get_answer_record(answer_id)
            if answer is None:
                raise LookupError("Answer not found.")
            votes_a = int(answer.get("poll_votes_a", 1))
            votes_b = int(answer.get("poll_votes_b", 1))
            total = max(1, votes_a + votes_b)
            return {
                "answer_id": answer_id,
                "poll_votes_a": votes_a,
                "poll_votes_b": votes_b,
                "percent_a": round((votes_a / total) * 100),
                "percent_b": round((votes_b / total) * 100),
            }
        vote_ref.set(option)

    def apply_vote(answer: Any) -> Any:
        if not isinstance(answer, dict):
            return answer
        updated = dict(answer)
        if prev_option == "a":
            updated["poll_votes_a"] = max(0, int(updated.get("poll_votes_a", 1)) - 1)
        elif prev_option == "b":
            updated["poll_votes_b"] = max(0, int(updated.get("poll_votes_b", 1)) - 1)
        vote_key = "poll_votes_a" if option == "a" else "poll_votes_b"
        updated[vote_key] = int(updated.get(vote_key, 1)) + 1
        return updated

    answer = _mutate_answer(answer_id, apply_vote)
    votes_a = int(answer.get("poll_votes_a", 1))
    votes_b = int(answer.get("poll_votes_b", 1))
    total = max(1, votes_a + votes_b)
    return {
        "answer_id": answer_id,
        "poll_votes_a": votes_a,
        "poll_votes_b": votes_b,
        "percent_a": round((votes_a / total) * 100),
        "percent_b": round((votes_b / total) * 100),
    }


def toggle_bookmark(user_id: str, answer_id: str) -> bool:
    if get_answer_record(answer_id) is None:
        raise LookupError("Answer not found.")
    reference = db.reference(
        f"/bookmarks/{user_id}/{answer_id}",
        app=_app(),
    )
    saved = reference.transaction(lambda existing: not bool(existing))
    return bool(saved)


def is_bookmarked(user_id: str, answer_id: str) -> bool:
    return bool(_record(f"/bookmarks/{user_id}/{answer_id}"))


def list_bookmarked_answer_ids(user_id: str) -> list[str]:
    records = _record(f"/bookmarks/{user_id}") or {}
    if not isinstance(records, dict):
        raise ValueError("Firebase bookmarks index has an invalid shape.")
    return [
        str(answer_id)
        for answer_id, saved in records.items()
        if saved is True and get_answer_record(str(answer_id)) is not None
    ]


def add_comment(
    *,
    answer_id: str,
    sender_id: Optional[str],
    is_anonymous: bool,
    author_label: str,
    body: str,
) -> dict[str, Any]:
    bundle = get_answer_bundle(answer_id)
    if bundle is None:
        raise LookupError("Answer not found.")
    is_author = sender_id is not None and str(sender_id) == str(bundle["author"].id)
    comment_id = str(uuid.uuid4())
    comment = {
        "id": comment_id,
        "answer_id": answer_id,
        "sender_id": sender_id,
        "is_anonymous": is_anonymous,
        "author_label": author_label,
        "body": body,
        "is_approved": is_author,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    comments_ref = db.reference(f"/answerComments/{answer_id}", app=_app())
    if is_author:
        existing = comments_ref.get() or {}
        if isinstance(existing, dict):
            for cid, cdata in existing.items():
                if isinstance(cdata, dict) and cdata.get("is_approved") is False:
                    comments_ref.child(str(cid)).update({"is_approved": True})
    comments_ref.child(comment_id).set(comment)
    return comment


def approve_comment(
    *,
    answer_id: str,
    comment_id: str,
    author_id: str,
) -> dict[str, Any]:
    bundle = get_answer_bundle(answer_id)
    if bundle is None or str(bundle["author"].id) != str(author_id):
        raise LookupError("Answer not found on your profile.")
    ref = db.reference(f"/answerComments/{answer_id}/{comment_id}", app=_app())
    existing = ref.get()
    if not isinstance(existing, dict):
        raise LookupError("Comment not found.")
    ref.update({"is_approved": True})
    return {**existing, "is_approved": True}


def toggle_pin(user_id: str, answer_id: str) -> bool:
    answer = get_answer_record(answer_id)
    if answer is None or str(answer.get("author_id")) != user_id:
        raise LookupError("Answer not found on your profile.")
    reference = db.reference(f"/userPinnedAnswers/{user_id}", app=_app())
    selected = reference.transaction(
        lambda current: "" if current == answer_id else answer_id
    )
    return selected == answer_id


def unlock_secret_answer(
    answer_id: str,
    viewer_id: Optional[str],
) -> dict[str, Any]:
    bundle = get_answer_bundle(answer_id)
    if bundle is None:
        raise LookupError("Answer not found.")
    cost = 50
    remaining = 100
    charged = False
    if viewer_id:
        balance = _change_user_coins(viewer_id, -cost)
        if balance is None:
            raise ValueError("Insufficient coins.")
        remaining = balance
        charged = True
    try:
        _change_user_coins(bundle["author"].id, 25)
    except Exception:
        if charged and viewer_id:
            _change_user_coins(viewer_id, cost)
        raise
    return {
        "unlocked": True,
        "answer_id": answer_id,
        "remaining_coins": remaining,
    }


def _delete_answer_record(
    answer_id: str,
    answer: dict[str, Any],
    *,
    reset_question: bool,
) -> None:
    author_id = str(answer["author_id"])
    question_id = str(answer["question_id"])
    db.reference("/", app=_app()).update(
        {
            f"answers/{answer_id}": None,
            f"questionAnswers/{question_id}": None,
            f"userAnswers/{author_id}/{answer_id}": None,
            f"publicFeed/{answer_id}": None,
            f"answerComments/{answer_id}": None,
            f"userPinnedAnswers/{author_id}": (
                "" if _record(f"/userPinnedAnswers/{author_id}") == answer_id else None
            ),
        }
    )
    if reset_question:
        update_question_status(question_id, author_id, "pending")
    _change_user_record(
        author_id,
        lambda user: {
            **user,
            "answered_count": max(0, int(user.get("answered_count", 0)) - 1),
            "voice_answers_count": max(
                0,
                int(user.get("voice_answers_count", 0))
                - int(bool(answer.get("audio_url"))),
            ),
            "total_likes_count": max(
                0,
                int(user.get("total_likes_count", 0))
                - int(answer.get("likes_count", 0)),
            ),
        },
    )


def delete_answer(answer_id: str, author_id: str) -> bool:
    answer = get_answer_record(answer_id)
    if answer is None or str(answer.get("author_id")) != author_id:
        return False
    _delete_answer_record(answer_id, answer, reset_question=True)
    return True


def delete_answer_for_admin(answer_id: str) -> bool:
    answer = get_answer_record(answer_id)
    if answer is None:
        return False
    _delete_answer_record(answer_id, answer, reset_question=False)
    return True
