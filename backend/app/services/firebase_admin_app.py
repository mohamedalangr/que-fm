import json
import threading

import firebase_admin
from firebase_admin import credentials

from app.core.config import settings

_APP_NAME = "voxa-firebase"
_APP_LOCK = threading.Lock()


class FirebaseAdminConfigurationError(RuntimeError):
    pass


def get_firebase_admin_app(*, feature_enabled: bool = True) -> firebase_admin.App:
    if not feature_enabled:
        raise FirebaseAdminConfigurationError("Firebase feature is disabled.")
    if not settings.FIREBASE_DATABASE_URL:
        raise FirebaseAdminConfigurationError(
            "FIREBASE_DATABASE_URL is not configured."
        )
    if not settings.FIREBASE_PROJECT_ID:
        raise FirebaseAdminConfigurationError(
            "FIREBASE_PROJECT_ID is not configured."
        )
    if not settings.FIREBASE_SERVICE_ACCOUNT_JSON:
        raise FirebaseAdminConfigurationError(
            "FIREBASE_SERVICE_ACCOUNT_JSON is not configured."
        )

    try:
        service_account_info = json.loads(settings.FIREBASE_SERVICE_ACCOUNT_JSON)
    except json.JSONDecodeError as exc:
        raise FirebaseAdminConfigurationError(
            "FIREBASE_SERVICE_ACCOUNT_JSON must contain valid JSON."
        ) from exc
    if not isinstance(service_account_info, dict):
        raise FirebaseAdminConfigurationError(
            "FIREBASE_SERVICE_ACCOUNT_JSON must contain a JSON object."
        )
    if service_account_info.get("project_id") != settings.FIREBASE_PROJECT_ID:
        raise FirebaseAdminConfigurationError(
            "Firebase service account does not match FIREBASE_PROJECT_ID."
        )

    with _APP_LOCK:
        try:
            return firebase_admin.get_app(_APP_NAME)
        except ValueError:
            try:
                credential = credentials.Certificate(service_account_info)
                return firebase_admin.initialize_app(
                    credential,
                    {"databaseURL": settings.FIREBASE_DATABASE_URL},
                    name=_APP_NAME,
                )
            except (ValueError, KeyError) as exc:
                raise FirebaseAdminConfigurationError(
                    "Firebase service account configuration is invalid."
                ) from exc
