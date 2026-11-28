# Voxa (`voxa.fm`) — Social Q&A, 15s Voice Notes & Story Cards Platform

**Voxa.fm** is a modern, cross-platform social Q&A and voice-card platform inspired by ASKfm—rebuilt for 2026 with a **Zero-Bot Smart Vibe Shield**, **15-Second Voice & Photo Replies**, **Interactive Versus Polls**, **Community Broadcast Shoutouts**, **Free Safe Sender Hints**, **One-Tap 9:16 Story Cards**, and **English + Arabic (`EN | عربي`) RTL/LTR support**.

---

## 1. Quick Start on Localhost

### Start the FastAPI Backend (`http://localhost:8000`)
```powershell
$env:PYTHONPATH="backend"
python -m uvicorn app.main:app --host 0.0.0.0 --port 8000
```
- Interactive Swagger API Docs: [http://localhost:8000/docs](http://localhost:8000/docs)
- Health Check: [http://localhost:8000/health](http://localhost:8000/health)

### Start the Next.js Web Application (`http://localhost:3000`)
```powershell
npm run dev:web
```

### Run the Automated End-to-End Backend Test Suite
```powershell
$env:PYTHONPATH="backend"
pytest backend/tests/test_api.py -v
```

---

## 2. Live Application Routes (`http://localhost:3000`)

| Route | Description |
| :--- | :--- |
| **`/`** | **Standalone Landing Page** — Claim your `voxa.fm/@username` link, switch `EN \| عربي`, and enter Sign Up or Log In (no app bars). |
| **`/signup`** | **Standalone Sign Up Page** — Creates your profile and automatically seeds your inbox with **3 starter questions + 150 🔥 Flame Coins**. |
| **`/login`** | **Standalone Log In Page** — Sign in with username/email + password (or 1-click demo accounts `@layla`, `@zaid`, `@noor` with password `voxa2026`). |
| **`/wall`** | **Community Wall** — Top Questions horizontal carousel with instant `[ Answer ]` buttons, **Top Creators Streak Leaderboard (`🔥 3d`)**, and **`All \| Voice \| Following`** feed tabs. |
| **`/inbox`** | **Creator Inbox** — `"You have X new questions :)"` banner, `[ All \| 👋 Questions \| 💬 Shoutouts \| ❓ Personal \| 🛡️ Filtered ]` tabs, **Free Safe Sender Hints (`👁️`)**, **Random Question Generator (`🎲`)**, **Instagram/WhatsApp Story Link Sticker Kit**, and inline **Text + Photo Upload + 15s Voice Recorder**. |
| **`/@username`** | **Public Q&A Profile** (e.g. `/@layla`) — Cover banner, Avatar + Mood Emoji badge, `● Online` status, **Scannable QR Code Badge Modal**, unified Ask box, **`📌 Pinned Answer`**, **Interactive Versus Polls (`Option A vs Option B`)**, **Emoji Reactions (`❤️ 😂 🔥 😮`)**, and **Anonymous Chat Threads**. |
| **`/settings`** | **Account & Privacy Settings** — Upload real Avatar & Cover photos, choose Mood Emoji, toggle all 11 push/email notification coral switches, update password, or log out. |

---

## 3. Cloud Deployment
See [LAUNCH_GUIDE.md](./LAUNCH_GUIDE.md) for the Firebase-first deployment configuration, emulator verification, and remaining production launch gates for **Render** (FastAPI) and **Vercel** (Next.js Web + Mobile PWA).
