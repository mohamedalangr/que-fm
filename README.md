# Que.fm — Ask. Voice. Repeat. Anonymously.

**Que.fm** is a modern, full-stack social Q&A and 15-second voice-card platform built for **Web (Next.js 15)**, **Mobile (Expo React Native Android)**, and **Serverless API (FastAPI + Firebase RTDB + Cloudinary)**.

- **Live Web App**: https://que-fm.vercel.app
- **Android App (.apk)**: [Download Latest Release](https://github.com/mohamedalangr/que-fm/releases/latest)
- **Policies & Guidelines**: https://que-fm.vercel.app/policies

---

## Core Features
- **Anonymous & Public Q&A**: Send anonymous or open questions, Versus Polls, and VIP Super Asks (`25 🔥`).
- **15-Second Voice Notes & Story Cards**: Reply with rich text, photos, or 15s voice notes with animated waveforms and 1-tap 9:16 PNG Story Card export.
- **Smart Vibe Shield (EN + Arabic + Franco-Arabic)**: Automated anti-bot and harassment filter (`chill`, `balanced`, `strict`) plus Firebase-backed sliding-window rate limiting.
- **Verified Profile Badges (`✓`)**: 4-milestone eligibility progress gate + Admin Controller approval queue.
- **Bilingual English & Arabic (`IBM Plex Sans Arabic`)**: Native RTL support and cohesive Warm Cream Light Mode + Midnight Ink Dark Mode.
- **Google & Facebook Social Login + 6-Digit Email OTP Verification**: Fast frictionless signup with optional in-profile email verification.
- **Executive Admin Controller (`/ctrl-admin`)**: Sidebar dashboard with 7-day analytics, User Inspector, Verification Queue, Guest/User Support Inquiries (`VOXA-XXXX` tracker), Reported Content Queue, Weekly Hot Take Challenge editor, 1-Click DB JSON Backup, and Audit Log.

---

## Monorepo Structure
```text
├── apps/
│   ├── web/        # Next.js 15 App Router (Tailwind CSS, PWA, Dark Mode, RTL)
│   └── mobile/     # Expo SDK 52 React Native (Android APK, AsyncStorage, Haptics)
├── backend/        # FastAPI (Firebase RTDB production store, SQLite local dev, Cloudinary)
└── packages/
    └── shared/     # Shared TypeScript SDK & types
```

---

## Local Development
```bash
# 1. Install JS workspaces
npm install --legacy-peer-deps

# 2. Start Backend (http://localhost:8000)
PYTHONPATH=backend python -m uvicorn app.main:app --reload --port 8000

# 3. Start Web App (http://localhost:3000)
npm run dev:web
```
