from unittest.mock import Mock

import pytest
from pydantic import ValidationError

from app.core.config import Settings, settings
from app.main import Base, engine, init_db_and_seed


def test_non_demo_startup_does_not_create_demo_or_admin_accounts(
    monkeypatch,
) -> None:
    seed_demo = Mock()
    seed_admin = Mock()
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(
        settings,
        "FIREBASE_USER_STORE_ENABLED",
        False,
    )
    create_tables = Mock()
    monkeypatch.setattr(Base.metadata, "create_all", create_tables)
    monkeypatch.setattr("app.main._ensure_new_columns", Mock())
    monkeypatch.setattr("app.main.seed_initial_data", seed_demo)
    monkeypatch.setattr("app.main._ensure_admin_controller", seed_admin)
    firebase_admin = Mock()
    monkeypatch.setattr("app.main._ensure_firebase_admin_controller", firebase_admin)

    init_db_and_seed()

    create_tables.assert_called_once_with(bind=engine)
    seed_demo.assert_not_called()
    seed_admin.assert_not_called()
    firebase_admin.assert_not_called()


def test_firebase_startup_skips_sql_and_bootstraps_controller(
    monkeypatch,
) -> None:
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")
    monkeypatch.setattr(settings, "FIREBASE_USER_STORE_ENABLED", True)
    create_tables = Mock()
    bootstrap_admin = Mock()
    monkeypatch.setattr(Base.metadata, "create_all", create_tables)
    monkeypatch.setattr("app.main._ensure_firebase_admin_controller", bootstrap_admin)

    init_db_and_seed()

    create_tables.assert_not_called()
    bootstrap_admin.assert_called_once_with()


def test_production_settings_require_firebase_storage() -> None:
    production_settings = {
        "ENVIRONMENT": "production",
        "SECRET_KEY": "s" * 48,
        "ADMIN_INITIAL_PASSWORD": "safe-initial-password-123",
        "CORS_ORIGINS": "https://voxa.fm",
        "FIREBASE_PROJECT_ID": "voxa-platform",
        "FIREBASE_DATABASE_URL": (
            "https://voxa-platform-default-rtdb.firebaseio.com"
        ),
        "MEDIA_STORAGE_PROVIDER": "r2",
        "R2_ACCOUNT_ID": "account",
        "R2_ACCESS_KEY_ID": "access",
        "R2_SECRET_ACCESS_KEY": "secret",
        "R2_BUCKET_NAME": "media",
        "R2_PUBLIC_BASE_URL": "https://media.voxa.example",
    }

    with pytest.raises(ValidationError, match="FIREBASE_USER_STORE_ENABLED=true"):
        Settings.model_validate(
            {
                **production_settings,
                "FIREBASE_USER_STORE_ENABLED": False,
            }
        )

    with pytest.raises(ValidationError, match="MEDIA_STORAGE_PROVIDER=r2"):
        Settings.model_validate(
            {
                **production_settings,
                "FIREBASE_USER_STORE_ENABLED": True,
                "FIREBASE_SERVICE_ACCOUNT_JSON": '{"project_id":"voxa-platform"}',
                "MEDIA_STORAGE_PROVIDER": "local",
            }
        )

    configured = Settings.model_validate(
        {
            **production_settings,
            "FIREBASE_USER_STORE_ENABLED": True,
            "FIREBASE_SERVICE_ACCOUNT_JSON": '{"project_id":"voxa-platform"}',
        }
    )
    assert configured.FIREBASE_USER_STORE_ENABLED is True
