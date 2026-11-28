import json
import os
from typing import Generator
from urllib.parse import urlsplit

import httpx
import pytest
from cryptography.hazmat.primitives import serialization
from cryptography.hazmat.primitives.asymmetric import rsa

from app.api.v1.deps import get_current_user, get_optional_current_user
from app.core.config import settings
from app.main import _ensure_firebase_admin_controller, app
from app.services import firebase_user_store
from app.services.firebase_admin_app import _APP_NAME
from app.services.firebase_user_store import get_user_by_username


def _emulator_host() -> str:
    host = os.getenv("FIREBASE_DATABASE_EMULATOR_HOST", "").strip()
    if not host:
        if os.getenv("FIREBASE_EMULATOR_REQUIRED") == "1":
            pytest.fail("FIREBASE_DATABASE_EMULATOR_HOST is required.")
        pytest.skip("Set FIREBASE_DATABASE_EMULATOR_HOST to run Firebase user tests.")
    if urlsplit(f"http://{host}").hostname not in {"localhost", "127.0.0.1", "::1"}:
        pytest.fail("Firebase user tests may only target a local emulator.")
    return host


@pytest.fixture
def firebase_user_emulator(
    monkeypatch: pytest.MonkeyPatch,
) -> Generator[None, None, None]:
    _emulator_host()
    project_id = "demo-voxa-platform"
    private_key = rsa.generate_private_key(public_exponent=65537, key_size=2048)
    private_key_pem = private_key.private_bytes(
        encoding=serialization.Encoding.PEM,
        format=serialization.PrivateFormat.PKCS8,
        encryption_algorithm=serialization.NoEncryption(),
    ).decode("ascii")
    service_account = {
        "type": "service_account",
        "project_id": project_id,
        "private_key_id": "local-emulator-only",
        "private_key": private_key_pem,
        "client_email": "local-emulator@demo-voxa-platform.iam.gserviceaccount.com",
        "client_id": "1",
        "token_uri": "https://oauth2.googleapis.com/token",
        "auth_uri": "https://accounts.google.com/o/oauth2/auth",
        "auth_provider_x509_cert_url": "https://www.googleapis.com/oauth2/v1/certs",
        "client_x509_cert_url": "https://www.googleapis.com/robot/v1/metadata/x509/local-emulator",
    }
    monkeypatch.setattr(settings, "ENVIRONMENT", "test")
    monkeypatch.setattr(settings, "FIREBASE_USER_STORE_ENABLED", True)
    monkeypatch.setattr(settings, "FIREBASE_PROJECT_ID", project_id)
    monkeypatch.setattr(
        settings,
        "FIREBASE_DATABASE_URL",
        "https://demo-voxa-platform-default-rtdb.firebaseio.com",
    )
    monkeypatch.setattr(
        settings,
        "FIREBASE_SERVICE_ACCOUNT_JSON",
        json.dumps(service_account),
    )
    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_optional_current_user, None)
    yield
    app.dependency_overrides.pop(get_current_user, None)
    app.dependency_overrides.pop(get_optional_current_user, None)
    import firebase_admin

    try:
        firebase_admin.delete_app(firebase_admin.get_app(_APP_NAME))
    except ValueError:
        pass


@pytest.mark.asyncio
async def test_register_login_and_profile_round_trip_against_emulator(
    firebase_user_emulator: None,
) -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://testserver",
    ) as client:
        registered = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "firebase_creator",
                "display_name": "Firebase Creator",
                "email": "creator@example.test",
                "password": "secure-password-123",
            },
        )
        assert registered.status_code == 201, registered.text
        token = registered.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        initial_inbox = await client.get(
            "/api/v1/questions/inbox",
            headers=headers,
        )
        assert initial_inbox.status_code == 200
        assert len(initial_inbox.json()) == 3

        submitted_question = await client.post(
            "/api/v1/questions",
            json={
                "recipient_username": "firebase_creator",
                "body": "What is your favorite music to focus with?",
                "is_anonymous": True,
            },
        )
        assert submitted_question.status_code == 201
        assert submitted_question.json()["status"] == "pending"
        question_id = submitted_question.json()["id"]

        inbox = await client.get(
            "/api/v1/questions/inbox",
            headers=headers,
        )
        assert inbox.status_code == 200
        assert len(inbox.json()) == 4
        submitted_item = next(
            item for item in inbox.json() if item["id"] == question_id
        )
        assert submitted_item["body"] == "What is your favorite music to focus with?"

        hidden = await client.patch(
            f"/api/v1/questions/{question_id}/status?new_status=hidden",
            headers=headers,
        )
        assert hidden.status_code == 200
        current_after_hide = await client.get(
            "/api/v1/auth/me",
            headers=headers,
        )
        assert current_after_hide.json()["pending_inbox_count"] == 3

        restored = await client.patch(
            f"/api/v1/questions/{question_id}/status?new_status=pending",
            headers=headers,
        )
        assert restored.status_code == 200

        blocked_question = await client.post(
            "/api/v1/questions",
            json={
                "recipient_username": "firebase_creator",
                "body": "You are worthless and an ugly loser",
                "is_anonymous": True,
                "client_device_id": "blocked-sender",
            },
        )
        assert blocked_question.status_code == 201
        assert blocked_question.json()["status"] == "blocked"
        cleared = await client.delete(
            "/api/v1/questions/inbox/clear-blocked",
            headers=headers,
        )
        assert cleared.status_code == 200
        assert cleared.json()["deleted_count"] == 1

        blocked_sender_question = await client.post(
            "/api/v1/questions",
            json={
                "recipient_username": "firebase_creator",
                "body": "What is a project you are excited about?",
                "is_anonymous": True,
                "client_device_id": "repeat-block-target",
            },
        )
        assert blocked_sender_question.status_code == 201
        blocked_sender = await client.post(
            f"/api/v1/questions/{blocked_sender_question.json()['id']}/block-sender",
            headers=headers,
        )
        assert blocked_sender.status_code == 200
        rejected_sender = await client.post(
            "/api/v1/questions",
            json={
                "recipient_username": "firebase_creator",
                "body": "A second question from the blocked device?",
                "is_anonymous": True,
                "client_device_id": "repeat-block-target",
            },
        )
        assert rejected_sender.status_code == 403

        duplicate = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "firebase_creator_2",
                "display_name": "Another Creator",
                "email": "creator@example.test",
                "password": "secure-password-123",
            },
        )
        assert duplicate.status_code == 409

        duplicate_username = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "FIREBASE_CREATOR",
                "display_name": "Another Creator",
                "email": "creator2@example.test",
                "password": "secure-password-123",
            },
        )
        assert duplicate_username.status_code == 409

        username_check = await client.get(
            "/api/v1/users/check-username/firebase_creator"
        )
        assert username_check.status_code == 200
        assert username_check.json()["available"] is False

        login = await client.post(
            "/api/v1/auth/login",
            json={
                "username_or_email": "FIREBASE_CREATOR",
                "password": "secure-password-123",
            },
        )
        assert login.status_code == 200
        assert login.json()["user"]["id"] == registered.json()["user"]["id"]

        updated = await client.patch(
            "/api/v1/users/me",
            headers=headers,
            json={"display_name": "Updated Creator", "bio": "Stored in RTDB"},
        )
        assert updated.status_code == 200
        assert updated.json()["display_name"] == "Updated Creator"

        rejected_admin_field = await client.patch(
            "/api/v1/users/me",
            headers=headers,
            json={"is_admin": True},
        )
        assert rejected_admin_field.status_code == 422

        answered = await client.post(
            "/api/v1/answers",
            headers=headers,
            json={
                "question_id": question_id,
                "answer_type": "text",
                "text_body": "Music helps me focus.",
                "card_theme": "neon-pulse",
            },
        )
        assert answered.status_code == 201, answered.text
        answer_id = answered.json()["answer_id"]
        assert answered.json()["text_body"] == "Music helps me focus."
        duplicate_answer = await client.post(
            "/api/v1/answers",
            headers=headers,
            json={
                "question_id": question_id,
                "text_body": "A duplicate answer should fail.",
            },
        )
        assert duplicate_answer.status_code == 409

        comment = await client.post(
            f"/api/v1/answers/{answer_id}/comments",
            json={"body": "Nice answer!", "is_anonymous": True},
        )
        assert comment.status_code == 201
        assert comment.json()["author_label"] == "Anonymous"
        like = await client.post(f"/api/v1/answers/{answer_id}/like")
        assert like.status_code == 200
        reaction = await client.post(
            f"/api/v1/answers/{answer_id}/react?reaction=fire"
        )
        assert reaction.status_code == 200
        assert reaction.json()["reactions"]["fire"] == 3

        bookmark = await client.post(
            f"/api/v1/answers/{answer_id}/bookmark",
            headers=headers,
        )
        assert bookmark.status_code == 200
        assert bookmark.json()["bookmarked"] is True
        saved_feed = await client.get(
            "/api/v1/feed?tab=saved",
            headers=headers,
        )
        assert any(item["answer_id"] == answer_id for item in saved_feed.json())
        answer_card = await client.get(
            f"/api/v1/answers/{answer_id}",
            headers=headers,
        )
        assert answer_card.status_code == 200
        assert answer_card.json()["comments"][0]["body"] == "Nice answer!"
        pinned = await client.post(
            f"/api/v1/answers/{answer_id}/pin",
            headers=headers,
        )
        assert pinned.status_code == 200
        assert pinned.json()["is_pinned"] is True
        deleted = await client.delete(
            f"/api/v1/answers/{answer_id}",
            headers=headers,
        )
        assert deleted.status_code == 200
        missing_answer = await client.get(f"/api/v1/answers/{answer_id}")
        assert missing_answer.status_code == 404

        versus_question = next(
            question
            for question in initial_inbox.json()
            if question["question_mode"] == "versus"
        )
        versus_answer = await client.post(
            "/api/v1/answers",
            headers=headers,
            json={
                "question_id": versus_question["id"],
                "text_body": "Early mornings win for me.",
            },
        )
        assert versus_answer.status_code == 201
        vote = await client.post(
            f"/api/v1/answers/{versus_answer.json()['answer_id']}/vote?option=a"
        )
        assert vote.status_code == 200
        assert vote.json()["poll_votes_a"] == 2

        direct_answer = await client.post(
            "/api/v1/answers/direct-prompt",
            headers=headers,
            json={
                "prompt_body": "What is a small thing that made you happy today?",
                "prompt_tag": "late_night",
                "text_body": "A call with a friend.",
            },
        )
        assert direct_answer.status_code == 201

        current = await client.get("/api/v1/auth/me", headers=headers)
        assert current.status_code == 200
        assert current.json()["bio"] == "Stored in RTDB"
        assert current.json()["pending_inbox_count"] == 3

        public_profile = await client.get("/api/v1/users/firebase_creator")
        assert public_profile.status_code == 200
        assert public_profile.json()["profile_views"] == 43

        changed = await client.post(
            "/api/v1/auth/change-password",
            headers=headers,
            json={
                "current_password": "secure-password-123",
                "new_password": "new-secure-password-456",
            },
        )
        assert changed.status_code == 200
        old_password_login = await client.post(
            "/api/v1/auth/login",
            json={
                "username_or_email": "firebase_creator",
                "password": "secure-password-123",
            },
        )
        assert old_password_login.status_code == 401
        new_password_login = await client.post(
            "/api/v1/auth/login",
            json={
                "username_or_email": "firebase_creator",
                "password": "new-secure-password-456",
            },
        )
        assert new_password_login.status_code == 200

    user = get_user_by_username("firebase_creator")
    assert user is not None
    assert user.display_name == "Updated Creator"


@pytest.mark.asyncio
async def test_firebase_admin_routes_manage_moderation_and_users(
    firebase_user_emulator: None,
) -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://testserver",
    ) as client:
        admin_signup = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "firebase_controller",
                "display_name": "Firebase Controller",
                "email": "controller@example.test",
                "password": "secure-password-123",
            },
        )
        assert admin_signup.status_code == 201, admin_signup.text
        admin_id = admin_signup.json()["user"]["id"]
        firebase_user_store.update_admin_user_fields(
            admin_id,
            {"is_admin": True},
        )
        admin_headers = {
            "Authorization": f"Bearer {admin_signup.json()['access_token']}"
        }

        creator_signup = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "firebase_moderated_creator",
                "display_name": "Moderated Creator",
                "email": "moderated@example.test",
                "password": "secure-password-123",
            },
        )
        assert creator_signup.status_code == 201
        creator_id = creator_signup.json()["user"]["id"]
        blocked = await client.post(
            "/api/v1/questions",
            json={
                "recipient_username": "firebase_moderated_creator",
                "body": "You are worthless and an ugly loser",
                "is_anonymous": True,
            },
        )
        assert blocked.status_code == 201
        question_id = blocked.json()["id"]
        assert blocked.json()["status"] == "blocked"

        overview = await client.get(
            "/api/v1/admin/overview",
            headers=admin_headers,
        )
        assert overview.status_code == 200
        assert overview.json()["total_users"] >= 2
        moderation = await client.get(
            "/api/v1/admin/moderation",
            headers=admin_headers,
        )
        assert moderation.status_code == 200
        assert any(
            item["id"] == question_id
            for item in moderation.json()["blocked_questions"]
        )

        approved = await client.patch(
            f"/api/v1/admin/questions/{question_id}/approve",
            headers=admin_headers,
        )
        assert approved.status_code == 200
        inbox = await client.get(
            "/api/v1/questions/inbox",
            headers={
                "Authorization": f"Bearer {creator_signup.json()['access_token']}"
            },
        )
        approved_question = next(
            item for item in inbox.json() if item["id"] == question_id
        )
        assert approved_question["status"] == "pending"

        updated_user = await client.patch(
            f"/api/v1/admin/users/{creator_id}",
            headers=admin_headers,
            json={"coins_balance": 321},
        )
        assert updated_user.status_code == 200
        assert updated_user.json()["coins_balance"] == 321

        deleted = await client.delete(
            f"/api/v1/admin/questions/{question_id}",
            headers=admin_headers,
        )
        assert deleted.status_code == 200


@pytest.mark.asyncio
async def test_firebase_follow_rewards_analytics_and_export_routes(
    firebase_user_emulator: None,
) -> None:
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(
        transport=transport,
        base_url="http://testserver",
    ) as client:
        creator = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "firebase_social_creator",
                "display_name": "Social Creator",
                "email": "social-creator@example.test",
                "password": "secure-password-123",
            },
        )
        follower = await client.post(
            "/api/v1/auth/register",
            json={
                "username": "firebase_social_follower",
                "display_name": "Social Follower",
                "email": "social-follower@example.test",
                "password": "secure-password-123",
            },
        )
        assert creator.status_code == 201
        assert follower.status_code == 201
        creator_headers = {
            "Authorization": f"Bearer {creator.json()['access_token']}"
        }
        follower_headers = {
            "Authorization": f"Bearer {follower.json()['access_token']}"
        }

        follow = await client.post(
            "/api/v1/users/firebase_social_creator/follow",
            headers=follower_headers,
        )
        assert follow.status_code == 200
        assert follow.json()["following"] is True
        following = await client.get(
            "/api/v1/users/me/following",
            headers=follower_headers,
        )
        assert [user["username"] for user in following.json()] == [
            "firebase_social_creator"
        ]
        public_profile = await client.get(
            "/api/v1/users/firebase_social_creator",
            headers=follower_headers,
        )
        assert public_profile.status_code == 200
        assert public_profile.json()["is_followed_by_me"] is True
        assert public_profile.json()["followers_count"] == 1
        private_followers = await client.get(
            "/api/v1/users/firebase_social_creator/followers",
            headers=creator_headers,
        )
        assert private_followers.status_code == 403

        first_claim = await client.post(
            "/api/v1/users/me/daily-claim",
            headers=creator_headers,
        )
        assert first_claim.status_code == 200
        assert first_claim.json()["claimed"] is True
        second_claim = await client.post(
            "/api/v1/users/me/daily-claim",
            headers=creator_headers,
        )
        assert second_claim.status_code == 200
        assert second_claim.json()["claimed"] is False
        boost = await client.post(
            "/api/v1/users/me/boost",
            headers=creator_headers,
        )
        assert boost.status_code == 200
        assert boost.json()["is_boosted"] is True
        analytics = await client.get(
            "/api/v1/users/me/analytics",
            headers=creator_headers,
        )
        assert analytics.status_code == 200
        assert analytics.json()["total_questions_received"] == 3
        archive = await client.get(
            "/api/v1/users/me/export",
            headers=creator_headers,
        )
        assert archive.status_code == 200
        assert archive.json()["answers_count"] == 0


def test_firebase_startup_bootstraps_only_a_controller_account(
    firebase_user_emulator: None,
) -> None:
    _ensure_firebase_admin_controller()
    controller = get_user_by_username("voxa_admin")
    assert controller is not None
    assert controller.is_admin is True
    assert controller.coins_balance == 9999

    _ensure_firebase_admin_controller()
    unchanged_controller = get_user_by_username("voxa_admin")
    assert unchanged_controller is not None
    assert unchanged_controller.id == controller.id
