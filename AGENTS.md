# Voxa (`voxa-platform`) — Agent & Architecture Blueprint

## 1. Product Vision
**Voxa** is a next-generation social Q&A and audio-card platform that reimagines ASKfm for 2026:
- **Zero-Bot Guarantee & Smart Vibe Shield**: Incoming questions pass through an AI moderation & spam gatekeeper (`chill`, `balanced`, `strict`) plus fingerprint rate-limiting before hitting the creator's inbox.
- **Voice + Text + Track Replies**: Creators can answer with rich text, a 15-second voice note (with animated waveform), or a mood/track badge.
- **Themed Prompt Decks**: Creators activate interactive question decks (*Unpopular Opinions*, *Late Night*, *Tech & Career*, *Rate My Setup*) to eliminate writer's block.
- **One-Tap Story Cards**: Every Q&A renders into a sleek shareable card for Instagram Stories, TikTok, WhatsApp Status, and X.

## 2. Monorepo Structure
```text
voxa-platform/
├── AGENTS.md                   # Global architecture & conventions
├── docker-compose.yml          # Optional production-parity Postgres + Redis + MinIO
├── .env.example                # Environment template
├── backend/                    # FastAPI + SQLAlchemy local fallback / Firebase RTDB live store
│   ├── app/
│   │   ├── api/v1/             # Auth, Users, Questions, Answers, Feed, Moderation
│   │   ├── core/               # Config, JWT security, Rate-limiter, Storage adapter
│   │   ├── models/             # SQLAlchemy 2.0 ORM models
│   │   ├── schemas/            # Pydantic v2 schemas
│   │   └── services/           # AI Vibe Shield (Gemini / heuristic fallback), Audio upload
│   ├── uploads/                # Local dev storage for 15s voice notes & avatars
│   └── requirements.txt
├── apps/
│   ├── web/                    # Next.js App Router (Public /@username Q&A, Inbox, Feed, Story Cards)
│   └── mobile/                 # Expo React Native (Creator Inbox, native 15s voice recorder)
└── packages/
    └── shared/                 # Shared TypeScript interfaces, Prompt Decks, API client
```

## 3. Local-First & Production-Ready Runtime Rules
- **Backend Port**: `http://localhost:8000` (Swagger UI at `http://localhost:8000/docs`)
- **Web Port**: `http://localhost:3000`
- **Database**: Local development and SQL-backed tests use SQLite by default. Production requires Firebase Realtime Database through the server-only Admin SDK; production startup skips SQL schema creation and demo seeding.
- **Cache & Rate Limiting**: Anonymous submission limits and live SSE event delivery are process-local today; they are not shared across backend replicas.
- **Media Storage**: Local uploads use `backend/uploads/`; production requires the configured Cloudflare R2 adapter and public media domain. Credentials stay server-side.
