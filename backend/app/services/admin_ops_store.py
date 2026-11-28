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


def _rtdb_ref(path: str):
    app = get_firebase_admin_app()
    return firebase_db.reference(path, app=app)


def get_announcement() -> dict[str, Any]:
    if settings.FIREBASE_USER_STORE_ENABLED:
        try:
            raw = _rtdb_ref("admin_config/announcement").get()
            if isinstance(raw, dict):
                return {
                    "active": bool(raw.get("active", False)),
                    "message": str(raw.get("message", "") or ""),
                    "updated_by": str(raw.get("updated_by", "") or ""),
                    "updated_at": str(raw.get("updated_at", "") or ""),
                }
        except Exception:
            pass
        return dict(_LOCAL_ANNOUNCEMENT)
    return dict(_LOCAL_ANNOUNCEMENT)


def set_announcement(active: bool, message: str, updated_by: str) -> dict[str, Any]:
    payload = {
        "active": bool(active),
        "message": message.strip()[:240],
        "updated_by": updated_by,
        "updated_at": datetime.now(timezone.utc).isoformat(),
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
