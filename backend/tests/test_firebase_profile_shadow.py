from types import SimpleNamespace
from typing import Any

import httpx
import pytest
from firebase_admin.exceptions import FirebaseError
from pydantic import ValidationError

from app.api.v1 import auth as auth_routes
from app.api.v1 import users as user_routes
from app.api.v1.deps import get_current_user
from app.core.config import Settings, settings
from app.main import app
from app.services.firebase_admin_app import FirebaseAdminConfigurationError
from app.services import firebase_profile_shadow

USER_ID = "f153b15d-09dc-4f90-b2d7-9e7a77224901"
PROFILE_URL = "/api/v1/users/me/staging-profile"


def test_firebase_profile_shadow_cannot_be_enabled_outside_staging() -> None:
    with pytest.raises(ValidationError) as error:
        Settings(
            ENVIRONMENT="production",
            FIREBASE_PROFILE_SHADOW_ENABLED=True,
        )
    assert "only be enabled in staging" in str(error.value)


@pytest.fixture
def staging_profile_auth(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(settings, "ENVIRONMENT", "staging")
    monkeypatch.setattr(settings, "FIREBASE_PROFILE_SHADOW_ENABLED", True)
    monkeypatch.setattr(settings, "FIREBASE_AUTH_BRIDGE_ENABLED", True)
    monkeypatch.setitem(
        app.dependency_overrides,
        get_current_user,
        lambda: SimpleNamespace(id=USER_ID, username="staging-user"),
    )


async def _request(
    method: str,
    path: str = PROFILE_URL,
    **kwargs: Any,
) -> httpx.Response:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://testserver",
    ) as client:
        return await client.request(method, path, **kwargs)


@pytest.mark.asyncio
async def test_profile_shadow_routes_are_hidden_when_disabled(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "FIREBASE_PROFILE_SHADOW_ENABLED", False)
    monkeypatch.setattr(
        user_routes,
        "read_profile_shadow",
        lambda _: pytest.fail("Firebase must not be accessed while disabled"),
    )

    response = await _request("GET")

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_profile_shadow_routes_are_hidden_in_production(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")

    response = await _request("GET")

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_get_profile_shadow_uses_authenticated_user_id(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[str] = []

    def read(user_id: str) -> dict[str, str]:
        calls.append(user_id)
        return {"display_name": "Staging Name", "bio": "Hello"}

    monkeypatch.setattr(user_routes, "read_profile_shadow", read)

    response = await _request("GET")

    assert response.status_code == 200
    assert response.json() == {
        "user_id": USER_ID,
        "profile": {"display_name": "Staging Name", "bio": "Hello"},
    }
    assert calls == [USER_ID]


@pytest.mark.asyncio
async def test_patch_profile_shadow_only_writes_validated_fields(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[tuple[str, dict[str, Any]]] = []

    def update(user_id: str, fields: dict[str, Any]) -> dict[str, Any]:
        calls.append((user_id, fields))
        return fields

    monkeypatch.setattr(user_routes, "update_profile_shadow", update)

    response = await _request(
        "PATCH",
        json={"display_name": "  New Name  ", "bio": "  Hello  "},
    )

    assert response.status_code == 200
    assert calls == [(USER_ID, {"display_name": "New Name", "bio": "Hello"})]
    assert response.json() == {
        "user_id": USER_ID,
        "profile": {"display_name": "New Name", "bio": "Hello"},
    }


@pytest.mark.asyncio
async def test_patch_profile_shadow_rejects_unknown_or_empty_fields(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        user_routes,
        "update_profile_shadow",
        lambda *_: pytest.fail("Invalid fields must not reach Firebase"),
    )

    unknown_field = await _request(
        "PATCH",
        json={"email": "private@example.test"},
    )
    forged_owner = await _request("PATCH", json={"user_id": "another-user"})
    empty_patch = await _request("PATCH", json={})
    blank_name = await _request("PATCH", json={"display_name": "   "})

    assert unknown_field.status_code == 422
    assert forged_owner.status_code == 422
    assert empty_patch.status_code == 422
    assert blank_name.status_code == 422


def test_read_profile_shadow_filters_non_profile_fields(
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    class FakeReference:
        def get(self) -> dict[str, str]:
            return {
                "display_name": "Staging Name",
                "email": "private@example.test",
                "is_admin": "true",
            }

    monkeypatch.setattr(
        firebase_profile_shadow,
        "_profile_reference",
        lambda user_id: FakeReference(),
    )

    profile = firebase_profile_shadow.read_profile_shadow(USER_ID)

    assert profile == {"display_name": "Staging Name"}


@pytest.mark.asyncio
async def test_profile_shadow_reports_missing_admin_credentials(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "FIREBASE_DATABASE_URL", "https://example.test")
    monkeypatch.setattr(settings, "FIREBASE_PROJECT_ID", "voxa-platform")
    monkeypatch.setattr(settings, "FIREBASE_SERVICE_ACCOUNT_JSON", "")

    response = await _request("GET")

    assert response.status_code == 503
    assert response.json()["detail"] == "Staging profile shadow is not configured."


@pytest.mark.asyncio
async def test_profile_shadow_reports_firebase_errors_without_leaking_details(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        user_routes,
        "read_profile_shadow",
        lambda _: (_ for _ in ()).throw(
            FirebaseError("internal", "private backend detail")
        ),
    )

    response = await _request("GET")

    assert response.status_code == 502
    assert response.json()["detail"] == (
        "Staging profile shadow is temporarily unavailable."
    )
    assert "private backend detail" not in response.text


@pytest.mark.asyncio
async def test_profile_shadow_requires_existing_api_authentication(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delitem(app.dependency_overrides, get_current_user)

    response = await _request("GET")

    assert response.status_code == 401


@pytest.mark.asyncio
async def test_firebase_custom_token_uses_authenticated_account(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    calls: list[tuple[str, str]] = []

    def create_token(user_id: str, username: str) -> str:
        calls.append((user_id, username))
        return "firebase-custom-token"

    monkeypatch.setattr(auth_routes, "create_firebase_custom_token", create_token)

    response = await _request("POST", "/api/v1/auth/firebase-custom-token")

    assert response.status_code == 200
    assert calls == [(USER_ID, "staging-user")]
    assert response.json() == {
        "custom_token": "firebase-custom-token",
        "token_type": "firebase-custom-token",
    }


@pytest.mark.asyncio
async def test_firebase_custom_token_route_is_hidden_when_disabled(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "FIREBASE_AUTH_BRIDGE_ENABLED", False)
    monkeypatch.setattr(
        auth_routes,
        "create_firebase_custom_token",
        lambda *_: pytest.fail("Firebase must not be accessed while disabled"),
    )

    response = await _request("POST", "/api/v1/auth/firebase-custom-token")

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_firebase_custom_token_route_is_hidden_in_production(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(settings, "ENVIRONMENT", "production")

    response = await _request("POST", "/api/v1/auth/firebase-custom-token")

    assert response.status_code == 404


@pytest.mark.asyncio
async def test_firebase_custom_token_requires_existing_api_authentication(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.delitem(app.dependency_overrides, get_current_user)

    response = await _request("POST", "/api/v1/auth/firebase-custom-token")

    assert response.status_code == 401


@pytest.mark.asyncio
async def test_firebase_custom_token_reports_missing_credentials(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        auth_routes,
        "create_firebase_custom_token",
        lambda *_: (_ for _ in ()).throw(
            FirebaseAdminConfigurationError("secret details")
        ),
    )

    response = await _request("POST", "/api/v1/auth/firebase-custom-token")

    assert response.status_code == 503
    assert "secret details" not in response.text


@pytest.mark.asyncio
async def test_firebase_custom_token_does_not_leak_firebase_errors(
    staging_profile_auth: None,
    monkeypatch: pytest.MonkeyPatch,
) -> None:
    monkeypatch.setattr(
        auth_routes,
        "create_firebase_custom_token",
        lambda *_: (_ for _ in ()).throw(
            FirebaseError("internal", "private token signing detail")
        ),
    )

    response = await _request("POST", "/api/v1/auth/firebase-custom-token")

    assert response.status_code == 502
    assert "private token signing detail" not in response.text
