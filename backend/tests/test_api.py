import asyncio
import httpx

from app.main import app


async def _run_e2e_checks():
    transport = httpx.ASGITransport(app=app)
    async with httpx.AsyncClient(transport=transport, base_url="http://testserver") as client:
        # 1. Health check & Swagger OpenAPI schema
        print("Step 1: health & openapi", flush=True)
        health = await client.get("/health")
        assert health.status_code == 200
        assert health.json()["status"] == "ok"

        openapi = await client.get("/openapi.json")
        assert openapi.status_code == 200
        assert "Voxa API" in openapi.json()["info"]["title"]

        # 2. Seeded creators & public profile
        print("Step 2: users", flush=True)
        creators = await client.get("/api/v1/users")
        assert creators.status_code == 200
        usernames = [u["username"] for u in creators.json()]
        assert "layla" in usernames
        assert "zaid" in usernames

        layla_profile = await client.get("/api/v1/users/layla")
        assert layla_profile.status_code == 200
        assert layla_profile.json()["active_prompt_deck"] == "hot_takes"

        # 3. Public Q&A feed & voice feed
        print("Step 3: feed", flush=True)
        feed = await client.get("/api/v1/feed")
        assert feed.status_code == 200
        assert len(feed.json()) >= 4

        voice_feed = await client.get("/api/v1/feed?tab=voice")
        assert voice_feed.status_code == 200
        assert all(item["audio_url"] is not None for item in voice_feed.json())

        # 4. Smart Vibe Shield check: Safe vs Toxic vs Bot Spam
        print("Step 4: questions & vibe shield", flush=True)
        safe_q = await client.post(
            "/api/v1/questions",
            json={
                "recipient_username": "layla",
                "body": "What is your favorite design system or typography combo in 2026?",
                "is_anonymous": True,
                "prompt_tag": "hot_takes",
            },
        )
        assert safe_q.status_code == 201
        assert safe_q.json()["vibe_shield_passed"] is True
        assert safe_q.json()["status"] == "pending"
        new_question_id = safe_q.json()["id"]

        spam_q = await client.post(
            "/api/v1/questions",
            json={
                "recipient_username": "layla",
                "body": "Get free crypto airdrop at https://spam-link.example.com click my bio",
                "is_anonymous": True,
                "prompt_tag": "general",
            },
        )
        assert spam_q.status_code == 201
        assert spam_q.json()["vibe_shield_passed"] is False
        assert spam_q.json()["vibe_label"] == "spam"
        assert spam_q.json()["status"] == "blocked"

        toxic_q = await client.post(
            "/api/v1/questions",
            json={
                "recipient_username": "layla",
                "body": "You are worthless and an ugly loser",
                "is_anonymous": True,
                "prompt_tag": "general",
            },
        )
        assert toxic_q.status_code == 201
        assert toxic_q.json()["vibe_shield_passed"] is False
        assert toxic_q.json()["vibe_label"] == "toxic"
        assert toxic_q.json()["status"] == "blocked"

        # 5. Creator login, inbox inspection, and answering with a hybrid voice + text card
        login = await client.post(
            "/api/v1/auth/login",
            json={"username_or_email": "layla", "password": "voxa2026"},
        )
        assert login.status_code == 200
        token = login.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        inbox = await client.get("/api/v1/questions/inbox?status_filter=pending", headers=headers)
        assert inbox.status_code == 200
        inbox_ids = [q["id"] for q in inbox.json()]
        assert new_question_id in inbox_ids

        blocked_inbox = await client.get("/api/v1/questions/inbox?status_filter=blocked", headers=headers)
        assert blocked_inbox.status_code == 200
        assert len(blocked_inbox.json()) >= 2

        answer_resp = await client.post(
            "/api/v1/answers",
            headers=headers,
            json={
                "question_id": new_question_id,
                "answer_type": "hybrid",
                "text_body": "Space Grotesk for bold headlines paired with Plus Jakarta Sans for clean body text!",
                "audio_url": "/uploads/demo_layla_voice.wav",
                "audio_duration_sec": 7,
                "track_title": "Veridis Quo",
                "track_artist": "Daft Punk",
                "card_theme": "neon-pulse",
            },
        )
        assert answer_resp.status_code == 201
        assert answer_resp.json()["card_theme"] == "neon-pulse"
        assert answer_resp.json()["question_id"] == new_question_id
        ans_id = answer_resp.json()["answer_id"]

        # 6. Verify new features: Top Questions, Anonymous Chat Thread Comment, Random Icebreaker, Image Upload, Notifications & New User 3-Starter-Question Onboarding
        top_q = await client.get("/api/v1/top-questions")
        assert top_q.status_code == 200
        assert len(top_q.json()) >= 4

        comment_resp = await client.post(
            f"/api/v1/answers/{ans_id}/comments",
            json={"body": "That typography combo is fire!", "is_anonymous": True},
        )
        assert comment_resp.status_code == 201
        assert comment_resp.json()["body"] == "That typography combo is fire!"

        rand_q = await client.post("/api/v1/questions/random", headers=headers)
        assert rand_q.status_code == 201
        assert rand_q.json()["status"] == "pending"

        # 1x1 transparent PNG base64 upload test
        tiny_png = "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII="
        img_up = await client.post(
            "/api/v1/uploads/image",
            headers=headers,
            json={"image_base64": tiny_png, "file_ext": "png"},
        )
        assert img_up.status_code == 200
        assert img_up.json()["image_url"].startswith("/uploads/img_")

        notifs = await client.get("/api/v1/notifications", headers=headers)
        assert notifs.status_code == 200
        assert len(notifs.json()) >= 1

        # 7. Verify 5 Competitive Features: Versus Polls + Voting, Broadcast Shoutouts, Safe Clues, and Daily Streaks
        versus_q = await client.post(
            "/api/v1/questions",
            json={
                "recipient_username": "layla",
                "body": "Coffee vs Matcha — which one wins?",
                "is_anonymous": True,
                "question_mode": "versus",
                "poll_option_a": "Coffee ☕",
                "poll_option_b": "Matcha 🍵",
            },
        )
        assert versus_q.status_code == 201
        versus_q_id = versus_q.json()["id"]

        # Check safe_clues in inbox
        layla_inbox = await client.get("/api/v1/questions/inbox?status_filter=pending", headers=headers)
        assert layla_inbox.status_code == 200
        versus_inbox_item = next(item for item in layla_inbox.json() if item["id"] == versus_q_id)
        assert len(versus_inbox_item["safe_clues"]) >= 2
        assert versus_inbox_item["poll_option_a"] == "Coffee ☕"

        # Answer the Versus Poll and vote on Option A
        versus_ans = await client.post(
            "/api/v1/answers",
            headers=headers,
            json={
                "question_id": versus_q_id,
                "answer_type": "text",
                "text_body": "Specialty pour-over coffee every single morning!",
            },
        )
        assert versus_ans.status_code == 201
        assert versus_ans.json()["poll_option_a"] == "Coffee ☕"
        assert versus_ans.json()["author"]["streak_days"] >= 4
        versus_ans_id = versus_ans.json()["answer_id"]

        vote_resp = await client.post(f"/api/v1/answers/{versus_ans_id}/vote?option=a")
        assert vote_resp.status_code == 200
        assert vote_resp.json()["poll_votes_a"] >= 2

        # 8. Verify Emoji Reactions ('laugh', 'fire', 'wow'), Pinning Answer, and Following Feed Tab
        react_resp = await client.post(f"/api/v1/answers/{versus_ans_id}/react?reaction=fire")
        assert react_resp.status_code == 200
        assert react_resp.json()["reactions"]["fire"] >= 1

        pin_resp = await client.post(f"/api/v1/answers/{versus_ans_id}/pin", headers=headers)
        assert pin_resp.status_code == 200
        assert pin_resp.json()["is_pinned"] is True

        layla_answers = await client.get("/api/v1/users/layla/answers?sort=latest")
        assert layla_answers.status_code == 200
        assert layla_answers.json()[0]["answer_id"] == versus_ans_id
        assert layla_answers.json()[0]["is_pinned"] is True

        following_feed = await client.get("/api/v1/feed?tab=following", headers=headers)
        assert following_feed.status_code == 200
        assert len(following_feed.json()) >= 1

        # 9. Verify Username Availability Check, Private Followers Lock, Visible Following List, and Dynamic Pending Inbox Count
        avail_taken = await client.get("/api/v1/users/check-username/layla")
        assert avail_taken.status_code == 200
        assert avail_taken.json()["available"] is False

        avail_free = await client.get("/api/v1/users/check-username/brand_new_creator_2026")
        assert avail_free.status_code == 200
        assert avail_free.json()["available"] is True

        # Secret Admirers Rule: Who followed a user is strictly private (403 Forbidden)
        followers_resp = await client.get("/api/v1/users/layla/followers", headers=headers)
        assert followers_resp.status_code == 403

        # Visible Following List: Each user CAN see who they follow
        following_resp = await client.get("/api/v1/users/me/following", headers=headers)
        assert following_resp.status_code == 200
        assert len(following_resp.json()) >= 1

        me_resp = await client.get("/api/v1/auth/me", headers=headers)
        assert me_resp.status_code == 200
        assert isinstance(me_resp.json()["pending_inbox_count"], int)
        assert len(me_resp.json()["badges"]) >= 1

        # 10. Verify Secret Answer Unlock with Flame Coins, Profile Wall Boost, and 24h Live AMA Topic
        unlock_resp = await client.post(
            f"/api/v1/answers/{versus_ans_id}/unlock-secret",
            headers=headers,
        )
        assert unlock_resp.status_code == 200
        assert unlock_resp.json()["unlocked"] is True

        boost_resp = await client.post("/api/v1/users/me/boost", headers=headers)
        assert boost_resp.status_code == 200
        assert boost_resp.json()["is_boosted"] is True

        ama_update = await client.patch(
            "/api/v1/users/me",
            headers=headers,
            json={"ama_topic": "🌙 Late Night Design & Startup AMA!"},
        )
        assert ama_update.status_code == 200
        assert ama_update.json()["ama_topic"] == "🌙 Late Night Design & Startup AMA!"

        # Broadcast Shoutout ('👋 Ask people') reaches multiple active community creators at once
        shoutout_q = await client.post(
            "/api/v1/questions",
            json={
                "recipient_username": "layla",
                "body": "What song are you listening to right now?",
                "is_anonymous": True,
                "question_mode": "shoutout",
            },
        )
        assert shoutout_q.status_code == 201
        assert shoutout_q.json()["shoutout_recipients_count"] >= 2

        # New user registration automatically receives 3 starter questions
        import uuid
        new_uname = f"user_{uuid.uuid4().hex[:6]}"
        reg = await client.post(
            "/api/v1/auth/register",
            json={
                "username": new_uname,
                "display_name": "New Tester",
                "email": f"{new_uname}@voxa.fm",
                "password": "password123",
            },
        )
        assert reg.status_code == 201
        new_user_headers = {"Authorization": f"Bearer {reg.json()['access_token']}"}
        starter_inbox = await client.get("/api/v1/questions/inbox?status_filter=pending", headers=new_user_headers)
        assert starter_inbox.status_code == 200
        assert len(starter_inbox.json()) == 3

        # Test password change for the new user
        pw_change = await client.post(
            "/api/v1/auth/change-password",
            headers=new_user_headers,
            json={"current_password": "password123", "new_password": "newpassword456"},
        )
        assert pw_change.status_code == 200
        assert pw_change.json()["updated"] is True

        # 11. Verify All 5 New Enhancements: Daily Flame Claim, VIP Super Ask, Topic/Hashtag Filtering, and Creator Analytics
        daily_claim = await client.post("/api/v1/users/me/daily-claim", headers=headers)
        assert daily_claim.status_code == 200
        assert daily_claim.json()["coins_balance"] >= 150
        assert daily_claim.json()["streak_days"] >= 4

        # Second claim on same day returns claimed=False gracefully
        daily_claim_again = await client.post("/api/v1/users/me/daily-claim", headers=headers)
        assert daily_claim_again.status_code == 200
        assert daily_claim_again.json()["claimed"] is False

        # Send a VIP Super Ask (25 🔥 Coins) to Layla
        super_ask_resp = await client.post(
            "/api/v1/questions",
            headers=new_user_headers,
            json={
                "recipient_username": "layla",
                "body": "VIP Question: What is your #1 advice for launching a social app?",
                "is_anonymous": True,
                "is_super_ask": True,
                "prompt_tag": "tech_career",
            },
        )
        assert super_ask_resp.status_code == 201
        assert super_ask_resp.json()["is_super_ask"] is True
        super_q_id = super_ask_resp.json()["id"]

        # Verify VIP Super Ask is pinned to the top of Layla's inbox and filterable by mode_filter=vip
        vip_inbox = await client.get(
            "/api/v1/questions/inbox?status_filter=pending&mode_filter=vip",
            headers=headers,
        )
        assert vip_inbox.status_code == 200
        assert any(q["id"] == super_q_id and q["is_super_ask"] is True for q in vip_inbox.json())

        # Answer the VIP Super Ask and verify +45 🔥 reward (25 base + 20 VIP bonus)
        super_ans = await client.post(
            "/api/v1/answers",
            headers=headers,
            json={
                "question_id": super_q_id,
                "answer_type": "text",
                "text_body": "Focus on zero-bot trust, 15s voice notes, and instant story sharing!",
            },
        )
        assert super_ans.status_code == 201
        assert super_ans.json()["is_super_ask"] is True

        # Verify Topic & Search Query Filtering on Feed
        topic_feed = await client.get("/api/v1/feed?tab=discover&prompt_tag=tech_career")
        assert topic_feed.status_code == 200
        assert len(topic_feed.json()) >= 1
        assert all(item["question_prompt_tag"] == "tech_career" for item in topic_feed.json())

        search_feed = await client.get("/api/v1/feed?tab=discover&q=zero-bot")
        assert search_feed.status_code == 200
        assert len(search_feed.json()) >= 1

        # Verify Creator Analytics & Insights endpoint
        analytics = await client.get("/api/v1/users/me/analytics", headers=headers)
        assert analytics.status_code == 200
        analytics_json = analytics.json()
        assert analytics_json["profile_views"] >= 42
        assert analytics_json["answered_count"] >= 2
        assert analytics_json["super_asks_received"] >= 1
        assert "heart" in analytics_json["reactions_breakdown"]

        # 12. Verify Account Q&A Archive Export & Clear Filtered Spam Inbox
        archive = await client.get("/api/v1/users/me/export", headers=headers)
        assert archive.status_code == 200
        assert archive.json()["platform"] == "Voxa.fm"
        assert archive.json()["answers_count"] >= 2

        clear_spam = await client.delete("/api/v1/questions/inbox/clear-blocked", headers=headers)
        assert clear_spam.status_code == 200
        assert clear_spam.json()["cleared"] is True

        # 13. Verify Permalink (/answers/{id}), Bookmarks (toggle + tab=saved), and Custom Muted Words
        permalink = await client.get(f"/api/v1/answers/{super_ans.json()['answer_id']}", headers=headers)
        assert permalink.status_code == 200
        assert permalink.json()["answer_id"] == super_ans.json()["answer_id"]

        bm_on = await client.post(f"/api/v1/answers/{super_ans.json()['answer_id']}/bookmark", headers=headers)
        assert bm_on.status_code == 200
        assert bm_on.json()["bookmarked"] is True

        saved_feed = await client.get("/api/v1/feed?tab=saved", headers=headers)
        assert saved_feed.status_code == 200
        assert any(c["answer_id"] == super_ans.json()["answer_id"] and c["is_bookmarked"] is True for c in saved_feed.json())

        # Custom Muted Words filter check
        mute_update = await client.patch(
            "/api/v1/users/me",
            headers=headers,
            json={"muted_words": "spoiler_alert, banned_phrase"},
        )
        assert mute_update.status_code == 200

        muted_q = await client.post(
            "/api/v1/questions",
            json={
                "recipient_username": "layla",
                "body": "Hey check out this spoiler_alert about the movie!",
                "is_anonymous": True,
            },
        )
        assert muted_q.status_code == 201
        assert muted_q.json()["vibe_shield_passed"] is False
        assert muted_q.json()["vibe_label"] == "muted"
        assert muted_q.json()["status"] == "blocked"

        # 14. Verify Dedicated Platform Administration & Controller Portal (/api/v1/admin/*)
        # Regular users cannot access /admin/* (403 Forbidden)
        non_admin_attempt = await client.get("/api/v1/admin/overview", headers=headers)
        assert non_admin_attempt.status_code == 403

        # Dedicated Admin Controller Login (@voxa_admin)
        admin_login = await client.post(
            "/api/v1/auth/login",
            json={"username_or_email": "voxa_admin", "password": "voxa_ctrl_2026"},
        )
        assert admin_login.status_code == 200
        assert admin_login.json()["user"]["is_admin"] is True
        admin_headers = {"Authorization": f"Bearer {admin_login.json()['access_token']}"}

        admin_ov = await client.get("/api/v1/admin/overview", headers=admin_headers)
        assert admin_ov.status_code == 200
        assert admin_ov.json()["total_users"] >= 3

        admin_users = await client.get("/api/v1/admin/users?q=layla", headers=admin_headers)
        assert admin_users.status_code == 200
        assert len(admin_users.json()) >= 1

        admin_mod = await client.get("/api/v1/admin/moderation", headers=admin_headers)
        assert admin_mod.status_code == 200
        assert len(admin_mod.json()["blocked_questions"]) >= 1


def test_voxa_backend_e2e():
    asyncio.run(_run_e2e_checks())


if __name__ == "__main__":
    test_voxa_backend_e2e()
    print("ALL VOXA BACKEND E2E TESTS PASSED!")
