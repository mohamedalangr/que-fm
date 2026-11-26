# Voxa (`voxa.fm`) — Live Production Deployment Guide

This guide walks you through deploying the complete **Voxa** platform (FastAPI Backend + PostgreSQL Database + Next.js Web App + Mobile PWA) to the internet in under 10 minutes.

---

## 1. Push Your Monorepo to GitHub

From the root of `voxa-platform`:
```bash
git add .
git commit -m "Launch-ready Voxa.fm platform (Backend + Web + Mobile)"
git branch -M main
git remote add origin https://github.com/<your-github-username>/voxa-platform.git
git push -u origin main
```

---

## 2. Deploy the FastAPI Backend & PostgreSQL Database (Render or Railway)

### Option 2A: 1-Click Render Blueprint (`render.yaml` is already included!)
1. Go to [dashboard.render.com](https://dashboard.render.com) and click **New + → Blueprint**.
2. Connect your `voxa-platform` GitHub repository.
3. Render automatically reads `render.yaml` at the root and provisions:
   - `voxa-postgres-db` (Managed PostgreSQL database)
   - `voxa-backend-api` (FastAPI Docker service built from `backend/Dockerfile`)
4. Optional environment variables you can add in Render:
   - `GEMINI_API_KEY`: Your Google Gemini API key (if left empty, Voxa uses its built-in Zero-Bot & Toxicity heuristic engine automatically).
5. Copy your live backend URL (e.g., `https://voxa-backend-api.onrender.com`).
   - Verify it at `https://voxa-backend-api.onrender.com/health` and `/docs`.

### Option 2B: Railway
1. Go to [railway.app](https://railway.app), click **New Project → Deploy from GitHub repo**, and select `voxa-platform`.
2. Set **Root Directory** to `/backend`.
3. Click **+ New → Database → Add PostgreSQL**, and link `DATABASE_URL` to the backend service.

---

## 3. Deploy the Next.js Web App & PWA (Vercel)

1. Go to [vercel.com/new](https://vercel.com/new) and import your `voxa-platform` GitHub repository.
2. Set **Root Directory** to `apps/web`.
3. Under **Environment Variables**, add:
   ```env
   NEXT_PUBLIC_API_URL=https://voxa-backend-api.onrender.com/api/v1
   ```
4. Click **Deploy**.
5. Once deployed, connect your custom domain (e.g., `voxa.fm` or `voxa.app`) in **Vercel → Settings → Domains**.

---

## 4. Mobile App (PWA + Expo iOS / Android)

### Instant Mobile Install (PWA — Zero App Store Wait)
- Any user who opens your live Vercel URL on iOS Safari or Android Chrome can tap **Share → Add to Home Screen** (`apps/web/public/manifest.json` is pre-configured for standalone full-screen mode with `#FF5A36` coral branding).

### Native iOS & Android Build (`apps/mobile`)
1. Open `apps/mobile` and set your live backend URL:
   ```env
   EXPO_PUBLIC_API_URL=https://voxa-backend-api.onrender.com/api/v1
   ```
2. Run locally with Expo Go or build native binaries with EAS:
   ```bash
   npm run dev:mobile
   # Or build for App Store / Google Play:
   npx eas-cli build --platform all
   ```
