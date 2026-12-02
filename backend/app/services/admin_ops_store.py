import time
import uuid
from datetime import datetime, timezone
from typing import Any

from firebase_admin import db as firebase_db

from app.core.config import settings
from app.services.firebase_admin_app import get_firebase_admin_app

_LOCAL_ANNOUNCEMENT: dict[str, Any] = {
    "active": False,
    "message": "",
    "updated_by": "",
    "updated_at": "",
}
_LOCAL_AUDIT_LOGS: list[dict[str, Any]] = []
_LOCAL_VERIFICATION_REQUESTS: dict[str, dict[str, Any]] = {}
_LOCAL_SUPPORT_INQUIRIES: dict[str, dict[str, Any]] = {}
_LOCAL_REPORTS: dict[str, dict[str, Any]] = {}
_LOCAL_WEEKLY_CHALLENGE: dict[str, Any] = {
    "active": True,
    "title": "Weekly Hot Take 🔥",
    "prompt": "What is one unpopular opinion you will defend forever?",
    "reward_coins": 25,
    "updated_by": "que_admin",
    "updated_at": "",
}


def _rtdb_ref(path: str):
    app = get_firebase_admin_app(feature_enabled=settings.FIREBASE_USER_STORE_ENABLED)
    return firebase_db.reference(path, app=app)


def get_announcement() -> dict[str, Any]:
    data = dict(_LOCAL_ANNOUNCEMENT)
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            raw = _rtdb_ref("admin_config/announcement").get()
            if isinstance(raw, dict):
                data = {
                    "active": bool(raw.get("active", False)),
                    "message": str(raw.get("message", "") or ""),
                    "updated_by": str(raw.get("updated_by", "") or ""),
                    "updated_at": str(raw.get("updated_at", "") or ""),
                    "expires_at": str(raw.get("expires_at", "") or ""),
                }
        except Exception:
            pass
    expires_at = str(data.get("expires_at") or "")
    if data.get("active") and expires_at:
        try:
            exp_dt = datetime.fromisoformat(expires_at.replace("Z", "+00:00"))
            if datetime.now(timezone.utc) >= exp_dt:
                data["active"] = False
        except ValueError:
            pass
    return data


def set_announcement(
    active: bool,
    message: str,
    updated_by: str,
    expires_in_hours: int = 0,
) -> dict[str, Any]:
    from datetime import timedelta

    now_utc = datetime.now(timezone.utc)
    expires_at = (
        (now_utc + timedelta(hours=expires_in_hours)).isoformat()
        if active and expires_in_hours > 0
        else ""
    )
    payload = {
        "active": bool(active),
        "message": message.strip()[:240],
        "updated_by": updated_by,
        "updated_at": now_utc.isoformat(),
        "expires_at": expires_at,
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref("admin_config/announcement").set(payload)
    else:
        _LOCAL_ANNOUNCEMENT.update(payload)
    return payload


def record_audit_log(admin_username: str, action: str, target: str, details: str = "") -> dict[str, Any]:
    entry = {
        "id": str(uuid.uuid4()),
        "admin_username": admin_username,
        "action": action,
        "target": target,
        "details": details[:200],
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            _rtdb_ref(f"admin_audit_logs/{entry['id']}").set(entry)
        except Exception:
            pass
    else:
        _LOCAL_AUDIT_LOGS.insert(0, entry)
        del _LOCAL_AUDIT_LOGS[100:]
    return entry


def list_audit_logs(limit: int = 50) -> list[dict[str, Any]]:
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            raw = _rtdb_ref("admin_audit_logs").get()
            if isinstance(raw, dict):
                items = [v for v in raw.values() if isinstance(v, dict)]
                items.sort(key=lambda x: str(x.get("created_at", "")), reverse=True)
                return items[:limit]
        except Exception:
            pass
        return []
    return _LOCAL_AUDIT_LOGS[:limit]


def submit_verification_request(
    user_id: str,
    username: str,
    display_name: str,
    avatar_url: str | None,
    reason: str,
    social_link: str | None = None,
) -> dict[str, Any]:
    now_iso = datetime.now(timezone.utc).isoformat()
    entry = {
        "user_id": user_id,
        "username": username,
        "display_name": display_name,
        "avatar_url": avatar_url or "",
        "reason": reason.strip()[:300],
        "social_link": (social_link or "").strip()[:200],
        "status": "pending",
        "admin_note": "",
        "reviewed_by": "",
        "created_at": now_iso,
        "reviewed_at": "",
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref(f"verification_requests/{user_id}").set(entry)
    else:
        _LOCAL_VERIFICATION_REQUESTS[user_id] = entry
    return entry


def get_verification_request(user_id: str) -> dict[str, Any] | None:
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            raw = _rtdb_ref(f"verification_requests/{user_id}").get()
            if isinstance(raw, dict):
                return raw
        except Exception:
            pass
        return None
    return _LOCAL_VERIFICATION_REQUESTS.get(user_id)


def list_verification_requests(status_filter: str = "all") -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            raw = _rtdb_ref("verification_requests").get()
            if isinstance(raw, dict):
                items = [v for v in raw.values() if isinstance(v, dict)]
        except Exception:
            items = []
    else:
        items = list(_LOCAL_VERIFICATION_REQUESTS.values())

    if status_filter and status_filter != "all":
        items = [x for x in items if str(x.get("status", "")) == status_filter]
    items.sort(key=lambda x: str(x.get("created_at", "")), reverse=True)
    return items


def review_verification_request(
    user_id: str,
    decision: str,
    admin_username: str,
    admin_note: str = "",
) -> dict[str, Any] | None:
    existing = get_verification_request(user_id)
    if not existing:
        return None
    next_status = "approved" if decision == "approve" else "rejected"
    updated = {
        **existing,
        "status": next_status,
        "admin_note": admin_note.strip()[:200],
        "reviewed_by": admin_username,
        "reviewed_at": datetime.now(timezone.utc).isoformat(),
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref(f"verification_requests/{user_id}").set(updated)
    else:
        _LOCAL_VERIFICATION_REQUESTS[user_id] = updated
    return updated


def create_support_inquiry(
    name: str,
    email: str,
    topic: str,
    message: str,
    username: str = "",
) -> dict[str, Any]:
    import random

    code = f"QUE-{random.randint(1000, 9999)}"
    now_iso = datetime.now(timezone.utc).isoformat()
    entry = {
        "tracking_code": code,
        "name": name.strip()[:80] or "Guest",
        "email": email.strip()[:120],
        "username": username.strip()[:50],
        "topic": topic.strip()[:60] or "General",
        "message": message.strip()[:1000],
        "status": "open",
        "admin_reply": "",
        "replied_by": "",
        "created_at": now_iso,
        "replied_at": "",
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref(f"support_inquiries/{code}").set(entry)
    else:
        _LOCAL_SUPPORT_INQUIRIES[code] = entry
    return entry


def get_support_inquiry(tracking_code: str) -> dict[str, Any] | None:
    code = tracking_code.strip().upper()
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            raw = _rtdb_ref(f"support_inquiries/{code}").get()
            if isinstance(raw, dict):
                return raw
        except Exception:
            pass
        return None
    return _LOCAL_SUPPORT_INQUIRIES.get(code)


def list_support_inquiries(status_filter: str = "all") -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            raw = _rtdb_ref("support_inquiries").get()
            if isinstance(raw, dict):
                items = [v for v in raw.values() if isinstance(v, dict)]
        except Exception:
            items = []
    else:
        items = list(_LOCAL_SUPPORT_INQUIRIES.values())

    if status_filter and status_filter != "all":
        items = [x for x in items if str(x.get("status", "")) == status_filter]
    items.sort(key=lambda x: str(x.get("created_at", "")), reverse=True)
    return items


def reply_support_inquiry(
    tracking_code: str,
    admin_username: str,
    reply_text: str,
    next_status: str = "replied",
) -> dict[str, Any] | None:
    existing = get_support_inquiry(tracking_code)
    if not existing:
        return None
    code = str(existing["tracking_code"])
    updated = {
        **existing,
        "status": next_status,
        "admin_reply": reply_text.strip()[:1000],
        "replied_by": admin_username,
        "replied_at": datetime.now(timezone.utc).isoformat(),
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref(f"support_inquiries/{code}").set(updated)
    else:
        _LOCAL_SUPPORT_INQUIRIES[code] = updated
    return updated


def create_answer_report(
    answer_id: str,
    reporter_label: str,
    reason: str = "Inappropriate content",
) -> dict[str, Any]:
    report_id = str(uuid.uuid4())
    entry = {
        "id": report_id,
        "answer_id": answer_id,
        "reporter": reporter_label[:60] or "anonymous",
        "reason": reason.strip()[:240] or "Inappropriate content",
        "status": "open",
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref(f"content_reports/{report_id}").set(entry)
    else:
        _LOCAL_REPORTS[report_id] = entry
    return entry


def list_content_reports() -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            raw = _rtdb_ref("content_reports").get()
            if isinstance(raw, dict):
                items = [v for v in raw.values() if isinstance(v, dict)]
        except Exception:
            items = []
    else:
        items = list(_LOCAL_REPORTS.values())
    items.sort(key=lambda x: str(x.get("created_at", "")), reverse=True)
    return items


def dismiss_content_report(report_id: str) -> bool:
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            _rtdb_ref(f"content_reports/{report_id}").delete()
            return True
        except Exception:
            return False
    return _LOCAL_REPORTS.pop(report_id, None) is not None


def get_weekly_challenge() -> dict[str, Any]:
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            raw = _rtdb_ref("admin_config/weekly_challenge").get()
            if isinstance(raw, dict):
                return {
                    "active": bool(raw.get("active", True)),
                    "title": str(raw.get("title") or "Weekly Hot Take 🔥"),
                    "prompt": str(raw.get("prompt") or _LOCAL_WEEKLY_CHALLENGE["prompt"]),
                    "reward_coins": int(raw.get("reward_coins", 25) or 25),
                    "updated_by": str(raw.get("updated_by") or ""),
                    "updated_at": str(raw.get("updated_at") or ""),
                }
        except Exception:
            pass
    return dict(_LOCAL_WEEKLY_CHALLENGE)


def set_weekly_challenge(
    active: bool,
    title: str,
    prompt: str,
    reward_coins: int,
    updated_by: str,
) -> dict[str, Any]:
    payload = {
        "active": bool(active),
        "title": title.strip()[:80] or "Weekly Hot Take 🔥",
        "prompt": prompt.strip()[:240],
        "reward_coins": max(0, min(500, int(reward_coins))),
        "updated_by": updated_by,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref("admin_config/weekly_challenge").set(payload)
    else:
        _LOCAL_WEEKLY_CHALLENGE.update(payload)
    return payload


_LOCAL_FEATURE_FLAGS: dict[str, Any] = {
    "allow_signups": True,
    "maintenance_mode": False,
    "updated_by": "que_admin",
    "updated_at": "",
}
_FEATURE_FLAGS_CACHE: tuple[float, dict[str, Any]] | None = None
_FEATURE_FLAGS_TTL_SEC = 15.0


def get_feature_flags() -> dict[str, Any]:
    global _FEATURE_FLAGS_CACHE
    now = time.monotonic()
    if (
        _FEATURE_FLAGS_CACHE is not None
        and (now - _FEATURE_FLAGS_CACHE[0]) < _FEATURE_FLAGS_TTL_SEC
    ):
        return dict(_FEATURE_FLAGS_CACHE[1])

    result = dict(_LOCAL_FEATURE_FLAGS)
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            raw = _rtdb_ref("admin_config/feature_flags").get()
            if isinstance(raw, dict):
                result = {
                    "allow_signups": bool(raw.get("allow_signups", True)),
                    "maintenance_mode": bool(raw.get("maintenance_mode", False)),
                    "updated_by": str(raw.get("updated_by") or ""),
                    "updated_at": str(raw.get("updated_at") or ""),
                }
        except Exception:
            pass
    _FEATURE_FLAGS_CACHE = (now, result)
    return dict(result)


def set_feature_flags(
    allow_signups: bool,
    maintenance_mode: bool,
    updated_by: str,
) -> dict[str, Any]:
    global _FEATURE_FLAGS_CACHE
    payload = {
        "allow_signups": bool(allow_signups),
        "maintenance_mode": bool(maintenance_mode),
        "updated_by": updated_by,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref("admin_config/feature_flags").set(payload)
    else:
        _LOCAL_FEATURE_FLAGS.update(payload)
    _FEATURE_FLAGS_CACHE = (time.monotonic(), dict(payload))
    return payload


_LOCAL_BLOCKED_WORDS: dict[str, Any] = {
    "words": "",
    "updated_by": "que_admin",
    "updated_at": "",
}
_BLOCKED_WORDS_CACHE: tuple[float, list[str]] | None = None
_BLOCKED_WORDS_TTL_SEC = 30.0


def get_global_blocked_words() -> dict[str, Any]:
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            raw = _rtdb_ref("admin_config/blocked_words").get()
            if isinstance(raw, dict):
                return {
                    "words": str(raw.get("words") or ""),
                    "updated_by": str(raw.get("updated_by") or ""),
                    "updated_at": str(raw.get("updated_at") or ""),
                }
        except Exception:
            pass
    return dict(_LOCAL_BLOCKED_WORDS)


def get_cached_blocked_words_list() -> list[str]:
    global _BLOCKED_WORDS_CACHE
    now = time.monotonic()
    if (
        _BLOCKED_WORDS_CACHE is not None
        and (now - _BLOCKED_WORDS_CACHE[0]) < _BLOCKED_WORDS_TTL_SEC
    ):
        return _BLOCKED_WORDS_CACHE[1]
    raw_csv = get_global_blocked_words().get("words", "")
    parsed = [
        w.strip().lower()
        for w in str(raw_csv).split(",")
        if len(w.strip()) >= 2
    ]
    _BLOCKED_WORDS_CACHE = (now, parsed)
    return parsed


def set_global_blocked_words(words: str, updated_by: str) -> dict[str, Any]:
    global _BLOCKED_WORDS_CACHE
    cleaned = ", ".join(
        dict.fromkeys(w.strip() for w in words.split(",") if len(w.strip()) >= 2)
    )[:1500]
    payload = {
        "words": cleaned,
        "updated_by": updated_by,
        "updated_at": datetime.now(timezone.utc).isoformat(),
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref("admin_config/blocked_words").set(payload)
    else:
        _LOCAL_BLOCKED_WORDS.update(payload)
    _BLOCKED_WORDS_CACHE = None
    return payload


_LOCAL_BANNED_FINGERPRINTS: dict[str, dict[str, Any]] = {}
_GLOBAL_BANS_CACHE: tuple[float, set[str]] | None = None
_GLOBAL_BANS_TTL_SEC = 30.0


def list_banned_fingerprints() -> list[dict[str, Any]]:
    items: list[dict[str, Any]] = []
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            raw = _rtdb_ref("admin_config/banned_fingerprints").get()
            if isinstance(raw, dict):
                items = [v for v in raw.values() if isinstance(v, dict)]
        except Exception:
            items = []
    else:
        items = list(_LOCAL_BANNED_FINGERPRINTS.values())
    items.sort(key=lambda x: str(x.get("created_at", "")), reverse=True)
    return items


def is_fingerprint_globally_banned(fingerprint: str | None) -> bool:
    global _GLOBAL_BANS_CACHE
    if not fingerprint:
        return False
    now = time.monotonic()
    if (
        _GLOBAL_BANS_CACHE is not None
        and (now - _GLOBAL_BANS_CACHE[0]) < _GLOBAL_BANS_TTL_SEC
    ):
        return fingerprint in _GLOBAL_BANS_CACHE[1]
    banned = {
        str(item.get("fingerprint") or "")
        for item in list_banned_fingerprints()
        if item.get("fingerprint")
    }
    _GLOBAL_BANS_CACHE = (now, banned)
    return fingerprint in banned


def ban_fingerprint_globally(
    fingerprint: str,
    reason: str,
    admin_username: str,
) -> dict[str, Any]:
    global _GLOBAL_BANS_CACHE
    clean_fp = fingerprint.strip()[:128]
    entry = {
        "fingerprint": clean_fp,
        "fingerprint_short": clean_fp[:10],
        "reason": (reason or "Abusive anonymous device").strip()[:200],
        "banned_by": admin_username,
        "created_at": datetime.now(timezone.utc).isoformat(),
    }
    if settings.FIREBASE_USER_STORE_ENABLED:
        _rtdb_ref(f"admin_config/banned_fingerprints/{clean_fp}").set(entry)
    else:
        _LOCAL_BANNED_FINGERPRINTS[clean_fp] = entry
    _GLOBAL_BANS_CACHE = None
    return entry


def unban_fingerprint_globally(fingerprint: str) -> bool:
    global _GLOBAL_BANS_CACHE
    clean_fp = fingerprint.strip()[:128]
    _GLOBAL_BANS_CACHE = None
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            _rtdb_ref(f"admin_config/banned_fingerprints/{clean_fp}").delete()
            return True
        except Exception:
            return False
    return _LOCAL_BANNED_FINGERPRINTS.pop(clean_fp, None) is not None
