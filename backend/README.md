# World Pulse API (FastAPI)

Email + one-time-code sign-in for World Pulse. Stack from the project brief: Python FastAPI,
PostgreSQL, SQLAlchemy. Email goes out through Brevo's free transactional API.

`Browser → Next.js (/api/auth/*) → FastAPI → PostgreSQL`, and `FastAPI → Brevo → inbox`.

## Endpoints
| Method & path | Body | Success | Errors |
|---|---|---|---|
| `POST /auth/otp/request` | `{ email }` | 200 `{ resend_in_sec, expires_in_sec }`, only after Brevo accepted the email | 422 invalid email · 429 cooldown / hourly limits · 502 email could not be sent · 503 daily cap reached |
| `POST /auth/otp/verify` | `{ email, code }` | 200 `{ email }` + httpOnly `wp_session` cookie | 400 wrong / expired / used / replaced code · 422 not 6 digits · 429 too many attempts |
| `GET /auth/me` | — (cookie) | 200 `{ email }` | 401 no valid session |
| `POST /auth/logout` | — (cookie) | 204, session revoked, cookie cleared | — |
| `GET /health` | — | 200 | — |

No response ever contains a code, and codes are never logged.

## Security rules
- **Codes:** 6 digits from the OS CSPRNG (`secrets`). Only an HMAC-SHA256 of the code (keyed with `WP_SECRET_KEY` and tied to the email) is stored. Codes expire after 5 minutes and work once. Requesting a new code invalidates every earlier one. A code whose email failed to send is never usable.
- **Attempts:** 5 wrong tries kill a code. 15 wrong tries per email per hour, across codes, block that email for an hour.
- **Sending limits:**
  - 60 s resend cooldown.
  - 5 codes per email per hour.
  - 20 per client address per hour, where a real client address is known.
  - 280 per day site-wide, which keeps under Brevo's free 300/day.
- **Sessions:** a random 256-bit token in an `httpOnly`, `SameSite=Lax` cookie (`Secure` in production) lasting 7 days. Only its HMAC is stored, and sign-out revokes it server-side.
- **Client address:** the Next.js `/api` rewrite passes the browser's `X-Forwarded-For` header through unchanged, so that header is never trusted. Behind a proxy you control in deployment, set `WP_CLIENT_IP_HEADER`.
- **Production:** the settings refuse to start with `WP_COOKIE_SECURE=false` or the dev outbox, and `/docs` is off.

## Tables
`users` (email, created, last login) · `otp_codes` (email, code hash, created/expires/sent/consumed/invalidated times, attempts, request address) · `auth_sessions` (user, token hash, created/expires/revoked, user agent). They are created on startup (`init_db`). Migrations (Alembic) can come in when the schema starts changing.

## Run locally (Windows)
1. **PostgreSQL 17** (installed with `winget install PostgreSQL.PostgreSQL.17`) runs as the `postgresql-17` service. It has a `world_pulse` database, a `world_pulse_test` database for the tests, and a `world_pulse` login role.
2. **Python environment:**
   ```powershell
   cd backend
   python -m venv .venv
   .venv\Scripts\python -m pip install -r requirements-dev.txt
   ```
   This uses `pg8000` (pure Python) and SQLAlchemy without its compiled speed-ups, because Windows Smart App Control blocks unsigned compiled modules (`.pyd`) on this PC.
3. **Settings:** copy `.env.example` to `.env` and fill it in. On this PC `.env` already exists, with generated database and secret values.
4. **Start:** from the repo root, `backend\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --port 8000` (or the `world-pulse-api` entry in `.claude/launch.json`). Then run `npm run dev` for the site.
5. **Tests:** `cd backend; .venv\Scripts\python -m pytest`. They run against `world_pulse_test` with a fake mailer, so nothing is sent.

### Local outbox (development only)
With `WP_DEV_OUTBOX_DIR=backend/outbox` (the `world-pulse-api-local-outbox` launch entry), emails are written as JSON files to that git-ignored folder instead of being sent. It is used for automated end-to-end tests without spending the Brevo quota. The setting is refused when `WP_ENV=production`.

## Set up Brevo (you do this; ₹0)
1. Create a free account at https://www.brevo.com. The Free plan needs no card and allows 300 emails/day. Emails carry a small "Sent with Brevo" footer.
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**: use the address the codes should come from, then click the confirmation link Brevo emails you.
3. **SMTP & API → API Keys → Generate a new API key**. Copy it once.
4. In `backend/.env` set `BREVO_API_KEY=…` and `BREVO_SENDER_EMAIL=` (the verified sender). Never put these in the frontend or in Git.
5. Restart the API. Request a code for your own address, and check the spam folder the first time: a free-mail sender address with no own domain can land there.

If sending fails, the site shows "We couldn't send the verification email right now" and the API log shows Brevo's HTTP status (never the code). Typical causes: 401 means a wrong key; 400 means an unverified sender.
