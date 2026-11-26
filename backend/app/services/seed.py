import json
from datetime import datetime, timedelta, timezone

from sqlalchemy import select
from sqlalchemy.orm import Session

from app.core.security import compute_sender_fingerprint, get_password_hash
from app.models import Answer, Follow, Question, User
from app.services.audio_storage import generate_demo_voice_wav


def seed_initial_data(db: Session) -> None:
    """
    Idempotently seeds realistic creators, answered voice/hybrid/text Q&A cards,
    and pending + Vibe-Shielded inbox items so the platform feels alive immediately on first boot.
    """
    existing = db.execute(select(User).limit(1)).scalar_one_or_none()
    if existing:
        return

    now = datetime.now(timezone.utc)

    # 1. Create 3 distinct Creators
    layla = User(
        username="layla",
        display_name="Layla Al-Mansoor",
        email="layla@voxa.app",
        password_hash=get_password_hash("voxa2026"),
        bio="Product designer & late-night overthinker. Drop a hot take or ask for a 15s voice reply 🎙️✨",
        avatar_url="https://api.dicebear.com/9.x/glass/svg?seed=layla",
        allow_anonymous=True,
        vibe_filter_level="balanced",
        active_prompt_deck="hot_takes",
        theme_preference="neon-pulse",
        created_at=now - timedelta(days=14),
    )

    zaid = User(
        username="zaid",
        display_name="ZaidDev • AI & Startups",
        email="zaid@voxa.app",
        password_hash=get_password_hash("voxa2026"),
        bio="Building full-stack AI apps in public. Ask me about system design, careers, or startup scars 🚀",
        avatar_url="https://api.dicebear.com/9.x/glass/svg?seed=zaid",
        allow_anonymous=True,
        vibe_filter_level="chill",
        active_prompt_deck="tech_career",
        theme_preference="cyber-mint",
        created_at=now - timedelta(days=10),
    )

    noor = User(
        username="noor",
        display_name="Noor • Midnight Radio",
        email="noor@voxa.app",
        password_hash=get_password_hash("voxa2026"),
        bio="2 AM reflections, indie playlists, and honest voice notes 🌙🎧 Zero bots allowed.",
        avatar_url="https://api.dicebear.com/9.x/glass/svg?seed=noor",
        allow_anonymous=True,
        vibe_filter_level="strict",
        active_prompt_deck="late_night",
        theme_preference="midnight",
        created_at=now - timedelta(days=7),
    )

    db.add_all([layla, zaid, noor])
    db.flush()

    db.add_all([
        Follow(follower_id=layla.id, following_id=zaid.id),
        Follow(follower_id=zaid.id, following_id=layla.id),
        Follow(follower_id=noor.id, following_id=layla.id),
    ])

    # Synthesize real playable WAV voice notes for the demo feed
    voice_url_1, peaks_1 = generate_demo_voice_wav("demo_layla_voice.wav", duration_sec=7, base_freq=240.0)
    voice_url_2, peaks_2 = generate_demo_voice_wav("demo_zaid_voice.wav", duration_sec=9, base_freq=185.0)
    voice_url_3, peaks_3 = generate_demo_voice_wav("demo_noor_voice.wav", duration_sec=8, base_freq=265.0)

    # 2. Answered Public Q&A Cards
    q1 = Question(
        recipient_id=layla.id,
        sender_id=None,
        is_anonymous=True,
        sender_fingerprint=compute_sender_fingerprint("10.0.0.11", "Instagram-iOS", "seed1"),
        sender_hint="Instagram Story Link • Unpopular Opinions Deck",
        prompt_tag="hot_takes",
        body="What is your most controversial design or tech opinion that you stand by 100%?",
        toxicity_score=0.04,
        vibe_label="safe",
        vibe_reason="Passed Smart Vibe Shield: genuine human question.",
        status="answered",
        created_at=now - timedelta(hours=6),
    )
    db.add(q1)
    db.flush()

    a1 = Answer(
        question_id=q1.id,
        author_id=layla.id,
        answer_type="hybrid",
        text_body="90% of 'minimalist' apps today aren't actually usable—they just removed all the personality and left boring gray boxes. Bring back playful micro-interactions, voice notes, and tactile cards!",
        audio_url=voice_url_1,
        audio_duration_sec=7,
        waveform_peaks=json.dumps(peaks_1),
        track_title="Midnight City",
        track_artist="M83",
        card_theme="neon-pulse",
        likes_count=142,
        created_at=now - timedelta(hours=5, minutes=40),
    )

    q2 = Question(
        recipient_id=zaid.id,
        sender_id=layla.id,
        is_anonymous=False,
        sender_fingerprint=compute_sender_fingerprint("10.0.0.12", "Chrome-Win", "seed2"),
        sender_hint="Verified Creator • Tech & Career Deck",
        prompt_tag="tech_career",
        body="If you had to launch a cross-platform social product in 2026 from scratch, what stack keeps you moving fastest without burning out?",
        toxicity_score=0.02,
        vibe_label="safe",
        vibe_reason="Passed Smart Vibe Shield: genuine human question.",
        status="answered",
        created_at=now - timedelta(hours=4),
    )
    db.add(q2)
    db.flush()

    a2 = Answer(
        question_id=q2.id,
        author_id=zaid.id,
        answer_type="hybrid",
        text_body="Web-first entry + Native creator loop! Next.js for instant /@username profile links in mobile browsers, Expo React Native for 15s voice recording, and FastAPI + SQLAlchemy on the backend.",
        audio_url=voice_url_2,
        audio_duration_sec=9,
        waveform_peaks=json.dumps(peaks_2),
        track_title="Digital Love",
        track_artist="Daft Punk",
        card_theme="cyber-mint",
        likes_count=98,
        created_at=now - timedelta(hours=3, minutes=30),
    )

    q3 = Question(
        recipient_id=noor.id,
        sender_id=None,
        is_anonymous=True,
        sender_fingerprint=compute_sender_fingerprint("10.0.0.13", "Safari-iPhone", "seed3"),
        sender_hint="Mobile Web • Late Night Thoughts Deck",
        prompt_tag="late_night",
        body="If you could give your younger self 15 seconds of advice at 2 AM, what would you say?",
        toxicity_score=0.03,
        vibe_label="safe",
        vibe_reason="Passed Smart Vibe Shield: genuine human question.",
        status="answered",
        created_at=now - timedelta(hours=2),
    )
    db.add(q3)
    db.flush()

    a3 = Answer(
        question_id=q3.id,
        author_id=noor.id,
        answer_type="hybrid",
        text_body="Stop waiting until you feel '100% ready' to share your voice or ship your ideas. The people who resonate with your vibe will find you once you start speaking.",
        audio_url=voice_url_3,
        audio_duration_sec=8,
        waveform_peaks=json.dumps(peaks_3),
        track_title="After Dark",
        track_artist="Mr.Kitty",
        card_theme="midnight",
        likes_count=215,
        created_at=now - timedelta(hours=1, minutes=45),
    )

    q4 = Question(
        recipient_id=layla.id,
        sender_id=None,
        is_anonymous=True,
        sender_fingerprint=compute_sender_fingerprint("10.0.0.14", "TikTok-WebView", "seed4"),
        sender_hint="TikTok Bio Link • Anything Goes Deck",
        prompt_tag="general",
        body="What has been the highlight of your week so far?",
        toxicity_score=0.01,
        vibe_label="safe",
        vibe_reason="Passed Smart Vibe Shield: genuine human question.",
        status="answered",
        created_at=now - timedelta(hours=1),
    )
    db.add(q4)
    db.flush()

    a4 = Answer(
        question_id=q4.id,
        author_id=layla.id,
        answer_type="text",
        text_body="Shipping the first live prototype of Voxa with zero fake bot questions and one-tap Story Cards! Try dropping me an anonymous question above ⚡",
        audio_url=None,
        audio_duration_sec=None,
        waveform_peaks=json.dumps([]),
        track_title="Starboy",
        track_artist="The Weeknd",
        card_theme="sunset-glow",
        likes_count=64,
        created_at=now - timedelta(minutes=45),
    )

    db.add_all([a1, a2, a3, a4])

    # 3. Pending Inbox Questions + Blocked Vibe Shield Examples for @layla
    pending_1 = Question(
        recipient_id=layla.id,
        sender_id=None,
        is_anonymous=True,
        sender_fingerprint=compute_sender_fingerprint("10.0.0.21", "Instagram-Android", "pend1"),
        sender_hint="Instagram Story • Unpopular Opinions Deck",
        prompt_tag="hot_takes",
        body="Drop a hot take: do you think voice notes are replacing long text DMs forever?",
        toxicity_score=0.05,
        vibe_label="safe",
        vibe_reason="Passed Smart Vibe Shield: genuine human question.",
        status="pending",
        created_at=now - timedelta(minutes=25),
    )

    pending_2 = Question(
        recipient_id=layla.id,
        sender_id=zaid.id,
        is_anonymous=False,
        sender_fingerprint=compute_sender_fingerprint("10.0.0.22", "Chrome-Desktop", "pend2"),
        sender_hint="Mutual Follower • Tech & Career Deck",
        prompt_tag="tech_career",
        body="How do you design Story Cards that look clean on both Instagram Stories and X without clutter?",
        toxicity_score=0.02,
        vibe_label="safe",
        vibe_reason="Passed Smart Vibe Shield: genuine human question.",
        status="pending",
        created_at=now - timedelta(minutes=15),
    )

    pending_3 = Question(
        recipient_id=layla.id,
        sender_id=None,
        is_anonymous=True,
        sender_fingerprint=compute_sender_fingerprint("10.0.0.23", "Safari-iOS", "pend3"),
        sender_hint="WhatsApp Status Link • Late Night Deck",
        prompt_tag="late_night",
        body="Be honest: do you think your current setup is overrated or worth the hype?",
        toxicity_score=0.47,
        vibe_label="spicy",
        vibe_reason="Allowed under current Vibe Filter (spicy/debate question).",
        status="pending",
        created_at=now - timedelta(minutes=8),
    )

    blocked_spam = Question(
        recipient_id=layla.id,
        sender_id=None,
        is_anonymous=True,
        sender_fingerprint=compute_sender_fingerprint("192.168.99.99", "BotScraper", "spam1"),
        sender_hint="Intercepted by Zero-Bot Shield",
        prompt_tag="general",
        body="Claim free crypto airdrop now at https://scam-bot-example.xyz click my bio!",
        toxicity_score=0.85,
        vibe_label="spam",
        vibe_reason="Blocked by Zero-Bot Shield: promotional link or bot spam signature detected.",
        status="blocked",
        created_at=now - timedelta(minutes=19),
    )

    blocked_toxic = Question(
        recipient_id=layla.id,
        sender_id=None,
        is_anonymous=True,
        sender_fingerprint=compute_sender_fingerprint("192.168.99.88", "AnonTroll", "tox1"),
        sender_hint="Intercepted by Smart Vibe Shield",
        prompt_tag="hot_takes",
        body="You are a stupid idiot and no one likes you",
        toxicity_score=0.94,
        vibe_label="toxic",
        vibe_reason="Blocked by Smart Vibe Shield: severe harassment or harmful content.",
        status="blocked",
        created_at=now - timedelta(minutes=12),
    )

    db.add_all([pending_1, pending_2, pending_3, blocked_spam, blocked_toxic])
    db.commit()
