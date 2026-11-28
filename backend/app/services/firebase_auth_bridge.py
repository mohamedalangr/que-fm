from firebase_admin import auth

from app.core.config import settings
from app.services.firebase_admin_app import get_firebase_admin_app


def create_firebase_custom_token(user_id: str, username: str) -> str:
    app = get_firebase_admin_app(
        feature_enabled=settings.FIREBASE_AUTH_BRIDGE_ENABLED
    )
    token = auth.create_custom_token(
        user_id,
        developer_claims={"username": username, "environment": "staging"},
        app=app,
    )
    return token.decode("utf-8") if isinstance(token, bytes) else token
