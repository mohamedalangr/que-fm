from typing import Any, Optional

from firebase_admin import db

from app.core.config import settings
from app.services.firebase_admin_app import (
    FirebaseAdminConfigurationError,
    get_firebase_admin_app,
)

_PROFILE_FIELDS = {
    "display_name",
    "bio",
    "mood_emoji",
    "location",
    "website_url",
    "hashtags",
}


FirebaseProfileShadowConfigurationError = FirebaseAdminConfigurationError


def _profile_reference(user_id: str) -> Any:
    if not user_id or any(char in user_id for char in ".$#[]/"):
        raise ValueError("Invalid user ID for Firebase profile shadow.")
    app = get_firebase_admin_app(
        feature_enabled=settings.FIREBASE_PROFILE_SHADOW_ENABLED
    )
    return db.reference(f"/stagingProfiles/{user_id}", app=app)


def read_profile_shadow(user_id: str) -> Optional[dict[str, Any]]:
    value = _profile_reference(user_id).get()
    if value is None:
        return None
    if not isinstance(value, dict):
        raise ValueError("Firebase profile shadow data has an invalid shape.")
    return {key: value[key] for key in _PROFILE_FIELDS if key in value}


def update_profile_shadow(user_id: str, fields: dict[str, Any]) -> dict[str, Any]:
    if not fields or not set(fields).issubset(_PROFILE_FIELDS):
        raise ValueError("Invalid fields for Firebase profile shadow.")
    _profile_reference(user_id).update(fields)
    return fields
