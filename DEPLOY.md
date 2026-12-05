# Macro Pulse Factory — Cloud Deployment Guide (Option B)

Architecture:
- **Control Plane (24/7 Free)**: Render Web Service (`macro-pulse-api` via `render.yaml`)
- **Database (Free Serverless Postgres)**: Neon Postgres (`DATABASE_URL`)
- **Render & Publish Worker**: GitHub Actions (`/.github/workflows/render_video.yml`)
- **Human-in-the-Loop Approval**: Telegram Bot (`POST /api/telegram/webhook`)
- **Publisher**: YouTube Data API v3 (OAuth2 Refresh Token)

---

## 1. Neon Postgres Setup
1. Create a free project at [neon.tech](https://neon.tech).
2. Copy the connection string:
   ```
   postgresql+psycopg://USER:PASSWORD@HOST/neondb?sslmode=require
   ```
   *(Note: Use `postgresql+psycopg://` prefix for SQLAlchemy + `psycopg` v3).*

## 2. YouTube Data API v3 OAuth2 Setup
1. In Google Cloud Console, enable **YouTube Data API v3** and create an **OAuth 2.0 Desktop Client** (`YT_CLIENT_ID` & `YT_CLIENT_SECRET`).
2. Add `YT_CLIENT_ID` and `YT_CLIENT_SECRET` to `backend/.env`.
3. Run locally to complete browser consent and print `YT_REFRESH_TOKEN`:
   ```bash
   cd backend
   .venv/bin/python scripts/yt_oauth_setup.py
   ```

## 3. Telegram Bot Setup
1. Message `@BotFather` on Telegram -> `/newbot` -> save `TELEGRAM_BOT_TOKEN`.
2. Message `@userinfobot` to get your numeric `ADMIN_TELEGRAM_CHAT_ID`.
3. Generate a random string for `TELEGRAM_WEBHOOK_SECRET`.
4. For local polling tests without Render:
   ```bash
   cd backend
   .venv/bin/python scripts/run_telegram_bot.py
   ```
   On Render, `app/main.py` automatically registers `RENDER_EXTERNAL_URL/api/telegram/webhook` on startup.

## 4. GitHub Secrets (`Settings -> Secrets and variables -> Actions`)
Add:
- `DATABASE_URL` (Neon connection string)
- `GEMINI_API_KEY`
- `TELEGRAM_BOT_TOKEN`
- `ADMIN_TELEGRAM_CHAT_ID`
- `YT_CLIENT_ID`, `YT_CLIENT_SECRET`, `YT_REFRESH_TOKEN`, `YT_DEFAULT_PRIVACY` (`private` or `public`)

## 5. Render Blueprint Deploy
1. Connect your GitHub repo in Render -> **New + -> Blueprint** -> select `render.yaml`.
2. Fill in the `sync: false` environment variables (`DATABASE_URL`, `GEMINI_API_KEY`, `TELEGRAM_BOT_TOKEN`, `ADMIN_TELEGRAM_CHAT_ID`, `GITHUB_TOKEN` with `repo`+`workflow` scope, `GITHUB_REPO=Laksharajjha/Macro`, `YT_*`).
3. Deploy `macro-pulse-api` and open `https://<your-render-app>.onrender.com` to access the Studio Dashboard.
