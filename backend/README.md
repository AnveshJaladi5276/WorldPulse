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

### News (public, read only)
| Endpoint | Returns |
|---|---|
| `GET /news/status` | counts of curated and ingested articles, latest publish and ingestion times |
| `GET /news/taxonomy` | regions, countries, categories |
| `GET /news/latest?tz=Area/City` | only reports published today, yesterday or two days ago in that time zone, newest first; never filled with older ones |
| `GET /news/search?q=&from=&to=&dateField=any\|published\|event&year=&monthDay=&limit=&offset=` | the whole database, paged; says when publishers would have to be searched |
| `POST /news/discovery` · `GET /news/discovery/{id}` | ask for missing older news (off until `WP_DISCOVERY_ENABLED`) |
| `GET /news/articles?q=&category=&country=&region=&from=&to=&origin=&sort=newest\|oldest\|significance&limit=&offset=` | `{ total, items }` in the frontend's Story shape. Date filters match any overlap with the story's date span |
| `GET /news/articles/{id}` · `GET /news/events` · `GET /news/events/{id}` | one story · event clusters · one event |

### My Pulse (session cookie required, else 401)
| Endpoint | Body | Notes |
|---|---|---|
| `GET /me/pulse?tz=Area/City` | — | saved, history, follows, counted reads by day, notification prefs, streak |
| `POST /me/bookmarks` | `{ id, saved }` | idempotent |
| `POST /me/follows` | `{ kind: countries\|categories\|topics, value, on }` | max 300 follows |
| `POST /me/prefs` | `{ notify?, timezone? }` | unknown keys ignored, bad time zones become UTC |
| `POST /me/history/clear` | — | hides history; streak days stay |
| `POST /me/reads` | `{ id, timezone }` | records an opening → `{ readId }` (max 500 a day) |
| `POST /me/reads/{readId}/complete` | `{ activeSeconds }` | counts only if ≥10 s passed **on the server** since the opening, `activeSeconds` ≥ 10 and not more than the time that passed, within 6 h. Each story counts once per local day; 3 stories make a streak day |

### Ingestion (automation only — see `docs/n8n-integration.md`)
`POST /ingest/articles`, `GET /ingest/runs`, `GET /ingest/discovery` and `POST /ingest/discovery/{id}`, with `Authorization: Bearer $WP_INGEST_TOKEN`. Not proxied by the website (`/api/ingest` is 404); n8n calls the API directly. With no token set, ingestion is off (503).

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
`users` (email, created, last login) · `otp_codes` (email, code hash, created/expires/sent/consumed/invalidated times, attempts, request address) · `auth_sessions` (user, token hash, created/expires/revoked, user agent).

News (`app/news_models.py`): `regions`, `countries`, `categories`, `sources`, `articles` (date value + precision + first/last possible day; `origin` curated | ingested; canonical URL, published time, author for ingested), `article_countries`, `article_links`, `events` (timeline and key points as JSON), `ingestion_runs`. Personal: `bookmarks`, `follows`, `reading_logs`, `user_prefs`.

The schema is managed by Alembic migrations (`migrations/`), applied on startup by `init_db` (a pre-migration database is stamped as the baseline first). The curated records in `app/seed/curated.json` are loaded/updated (`WP_SEED_CURATED`, default on); ingested articles and user data are never touched by the seed. Regenerate the JSON with `npm run seed:export` after editing `lib/pulse/data`. Run migrations by hand with `.venv\Scripts\python -m alembic upgrade head`; back up with `pg_dump` first (`backups/` is git-ignored).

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

## Sign-in codes through Supabase (`WP_AUTH_PROVIDER=supabase`, used on this PC since 2026-12-16)
Supabase Auth creates, emails and checks the code; this API still applies its own limits (cooldown, hourly and daily caps, 5 tries per code, 15 wrong tries per email per hour) and still issues its own `wp_session` cookie. So the sign-in pages, `/dashboard` and `/me/*` are unchanged. The Supabase session returned by a correct code is signed out at once, and nothing from Supabase is stored except the user's email in `users`.

- **Settings** (`backend/.env`): `WP_AUTH_PROVIDER=supabase`, `SUPABASE_URL`, `SUPABASE_PUBLISHABLE_KEY`. Both values are public; no Supabase secret key is used.
- **In the Supabase dashboard** (you do this):
  - **Authentication → Emails → SMTP Settings:** custom SMTP. On this project it is Gmail: host `smtp.gmail.com`, port 465, your Gmail address as sender and username, and a Google App Password.
  - **Sign In / Providers → Email:** enabled, OTP length **6**.
  - **Templates → Magic Link** and **Confirm signup**: include `{{ .Token }}` so the email carries the code.
- **Code:** `app/supabase_otp.py` calls `POST /auth/v1/otp` and `POST /auth/v1/verify`. Tests use a fake Supabase (`tests/test_supabase_otp.py`).
- **Limits:** Supabase's own email limit (30 an hour with custom SMTP, adjustable under Authentication → Rate Limits) and Gmail's (about 500 a day) also apply. If Supabase refuses for a rate limit, the page says to wait a minute.
- **Going back to local codes:** set `WP_AUTH_PROVIDER=local` and restart the API.

## Set up Brevo (you do this; ₹0) — only for `WP_AUTH_PROVIDER=local`
1. Create a free account at https://www.brevo.com. The Free plan needs no card and allows 300 emails/day. Emails carry a small "Sent with Brevo" footer.
2. **Senders, Domains & Dedicated IPs → Senders → Add a sender**: use the address the codes should come from, then click the confirmation link Brevo emails you.
3. **SMTP & API → API Keys → Generate a new API key**. Copy it once.
4. In `backend/.env` set `BREVO_API_KEY=…` and `BREVO_SENDER_EMAIL=` (the verified sender). Never put these in the frontend or in Git.
5. Restart the API. Request a code for your own address, and check the spam folder the first time: a free-mail sender address with no own domain can land there.

If sending fails, the site shows "We couldn't send the verification email right now" and the API log shows Brevo's HTTP status (never the code). Typical causes: 401 means a wrong key; 400 means an unverified sender.

## Hosting on Vercel

Step by step: `docs/VERCEL_DEPLOYMENT.md`.

`vercel.json` (repository root) describes one project with two services: `web` (Next.js) and `api`
(this folder). `/api/*` goes to the API, everything else to the site. The API answers with and
without the `/api` prefix, so n8n uses `https://<site>/api/ingest/articles`.

On Vercel (`VERCEL=1`) starting the API never runs migrations or loads stories, keeps at most five
database connections per copy and requires `WP_DB_CA_CERT`: the database server must prove its identity
(the same as `sslmode=verify-full`), from any computer when the host is Supabase. Prepare the database once per release that
changes the schema or the curated stories, from this folder, with `DATABASE_URL` set to the target
(for Supabase: the **session** pooler, port 5432) and `WP_DB_CA_CERT` set to the path of `prod-ca-2021.crt`:

    .venv\Scripts\python -m app.setup_db

The deployed API itself uses the **transaction** pooler (port 6543). Set `WP_CLIENT_IP_HEADER=x-real-ip`
there, which Vercel overwrites, so the per-network sign-in limit sees each visitor's own address.
Secrets belong in Vercel's environment variables, never in this repository.
