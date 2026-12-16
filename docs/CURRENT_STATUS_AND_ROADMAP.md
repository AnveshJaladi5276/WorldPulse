# WORLD PULSE — Current Status and Roadmap

_Audit date 2026-12-16, code at `f0ec24f`. Each status rests on the evidence in TESTING_AND_VERIFICATION.md._

## 1. Status table
| Module | Status | Verified evidence | Remaining work |
|---|---|---|---|
| Cinematic intro (spiral, logo hold, L–S dive, login reveal) | **Implemented but not fully tested** | 29 unit tests (timeline, controller, framing, layout); browser checklist with synthetic scrolling (2026-12-10) | Real trackpad, touch and physical-device check; performance profiling |
| Reduced-motion / no-WebGL fallback, Skip intro, Replay | Completed and tested | Browser checklist items 14–15; `/?static` returns 200 | — |
| Sign-in UI (email, six-box code, errors) | Completed and tested | 15 frontend tests; 26/26 headless run (2026-12-11) | — |
| Email OTP backend (hashing, expiry, limits, sessions) | Completed and tested | 25 pytest; 20/20 end to end with the local outbox | — |
| Real email delivery (Brevo) | **Blocked** | `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` are empty in `backend/.env` (checked 2026-12-16) | The user creates a Brevo account, verifies a sender and saves the key; then one real test send |
| `/dashboard` behind a server session | Completed and tested | 307 without a cookie; browser end to end (C3) | — |
| Dev-only `/preview/dashboard` | Completed and tested | Production build output is the not-found page | Not checked under `next start` in this audit |
| 3D Earth background | Implemented but not fully tested | 6 unit tests; headless-Chrome checks | Physical devices; performance |
| Header, navigation, search, mobile menu | Implemented but not fully tested | Logic unit-tested; browser checks at 3 sizes (C2) | Automated UI tests; dedicated back/forward buttons (none today) |
| Home sections | Implemented but not fully tested | As above | Breaking News stays empty until live data arrives |
| Explore | Partially implemented | Search, filters and sort tested | No pagination UI |
| Categories | Implemented but not fully tested | Browser checks; follows API tested | — |
| Archive | Implemented but not fully tested | Date logic tested; browser checks | — |
| Intelligence (events, labels, rule-based briefing) | Implemented but not fully tested | Timeline integrity tested; browser checks | AI analysis (later, after a cost review); a real event-association pipeline |
| Story reader | Implemented but not fully tested | Browser checks; reading rules tested | The ingested-story display has never been seen in a browser |
| My Pulse (saved, history, follows, prefs) synced to the account | Completed and tested | pytest; browser save → server | — |
| Pulse Streak (server-checked) | Implemented but not fully tested | pytest; curl run (early refusal, 3 reads → streak 1) | Atomic counting (race); parallel-tab policy; calendar view beyond the last 7 days |
| Notifications / alerts | **Partially implemented** | Preferences saved | No alert generation or delivery |
| Curated demo dataset and seed | Completed and tested | 73 + 1 frontend tests; seed test; 70 rows in the database | Recheck source links periodically |
| News read API | Completed and tested | pytest; live responses | Full-text search index when the data grows |
| Ingestion endpoint for n8n | **Implemented but not fully tested** | 6 pytest cases; wrong token → 401 live | First real call from an n8n workflow (Phase D) |
| n8n collectors (RSS / GDELT, WP-01…WP-10) | **Not started** | No workflows exist; 0 ingestion runs | Phase D, built by the user |
| Global map (MapLibre) | Not started | — | Phase C follow-up |
| Event connections graph / entities | Planned | Only "related" links (event and topics) | Data model and UI |
| Admin management and audit | Not started | — | Phase C follow-up |
| Light/dark theme with the signature toggle | Not started | A theme switch existed briefly on 2026-12-11 and was removed (black-only, at the user's request) | Needs the user's decision: the brief asks for it, the later request removed it |
| Database migrations | Not started | `create_all` only | Alembic before the first change to an existing table |
| Deployment | Not started | — | Phase E; within the ₹0 policy only |
| CI | Not started | No `.github/` | Optional (GitHub Actions has a free tier) |

## 2. Known issues and technical debt
**Bugs and broken routes.** No failing tests and no known broken routes. `/preview/dashboard` returns 200 in development by design and the not-found page in production. `/api/ingest/*` returning 404 is intentional.

**Incomplete features**
- No live news.
- Empty Breaking News and Notifications.
- No pagination UI in Explore.
- No map, admin, AI, theme toggle, entities or claims.

**Performance**
- The client loads **every** article (in pages of 500) into memory and searches locally. That is fine for 70 stories; it needs server-side paging and search once ingestion adds thousands.
- Large assets: `pulse-sdf.png` is about 1.1 MB, and the desktop Earth textures are about 2.2 MB.
- No bundle or frame-time measurements yet.

**Security**
- Streak completion trusts the browser's visible-seconds figure, capped by real time.
- The same-story-per-day check has no lock or unique constraint, so concurrent completions could both count.
- One shared ingestion token: no per-workflow scope and no rotation procedure.
- No rate limit on the public `/news/*` endpoints.
- No CSRF token. The session cookie is SameSite=Lax and the state-changing endpoints are POST with a JSON body, which covers the usual cases.
- The cookie isn't Secure in local development; production settings enforce it.

**Configuration missing.** `BREVO_API_KEY` and `BREVO_SENDER_EMAIL`.

**Database**
- No migrations.
- The seed runs at every start.
- Removing a curated story from the TypeScript doesn't delete it from the database.
- 4 leftover test accounts (`@example.com`) with their sessions, codes, 1 bookmark and 11 reading logs. Removal waits for the user's permission.

**Code debt**
- `components/dashboard/Dashboard.tsx` is unused (kept on purpose, never deleted without permission).
- `package.json` still describes "Phase A".

**Documentation gaps (older files, now partly outdated)**
- `docs/intro-architecture.md` still mentions the removed `demoClient.ts` and `NEXT_PUBLIC_AUTH_API_URL`.
- `docs/testing.md` "Last run" stops at 2026-12-11.
- `docs/dashboard.md` "My Pulse" section describes `localStorage`, which now applies to the preview only; its "Data sources (C3)" section is current.
- `DEVELOPMENT_STATUS.md` row 6 still says "Demo mode labelled on every step"; row 9 corrects it.

The new documents in this set take precedence.

**Build and routing (2026-12-16).** `npm run build` passes; `/dashboard` is dynamic; the preview page is not-found in production.

## 3. GitHub and version control
- **Repository:** https://github.com/AnveshJaladi5276/WorldPulse. Only branch `main`, tracking `origin/main`.
- **History:** 28 commits, 2026-12-10 → 2026-12-16 (see COMPLETE_PROJECT_DEVELOPMENT_HISTORY.md). All 28 are pushed: `main` equals `origin/main` at `f0ec24f`.
- **Tracked:** 238 files, including 98 news-photo files and 10 Earth textures.
- **Ignored**
  - Dependencies and build output: `node_modules/`, `.next/`
  - Secrets: all `.env*` except `.env.example`
  - Backend: `backend/.venv/`, `backend/outbox/` (5 development emails exist locally), `backend/test.sqlite3`, `__pycache__/`, `.pytest_cache/`
  - Assets and scratch: `assets-source/earth/` (texture originals, about 20 MB), `public/_review/`, `tmp/`
- **Environment files.** `backend/.env` holds the real secrets (database URL, secret key, ingest token) and is confirmed ignored by `.gitignore:11`. `backend/.env.example` is the committed template with empty values.
- **Uncommitted right now:** the eight new `docs/*.md` files and the README update from this audit. Nothing else.

## 4. Running locally
**Required software**
- Node.js 20+ (developed on 24.16) and npm.
- Python 3.12+ (the venv uses 3.14).
- PostgreSQL 17.
- Windows: the backend must stay pure Python (no psycopg) because Smart App Control blocks compiled modules.

**Steps**
1. Install the frontend dependencies: `npm install`.
2. Set up PostgreSQL: create the role `world_pulse` and the databases `world_pulse` and `world_pulse_test`.
3. Set up the backend:
   ```powershell
   cd backend
   python -m venv .venv
   .venv\Scripts\python -m pip install -r requirements-dev.txt
   ```
4. Copy `backend\.env.example` to `backend\.env` and fill in:
   - `DATABASE_URL`;
   - `WP_SECRET_KEY` (≥32 random characters);
   - optionally `WP_INGEST_TOKEN` (≥32 characters);
   - optionally `BREVO_API_KEY` and `BREVO_SENDER_EMAIL`.

   Never commit this file.
5. Start the API from the repo root:
   ```powershell
   backend\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --port 8000
   ```
   It creates the tables and seeds the curated data on start. Without Brevo, use the launch entry `world-pulse-api-local-outbox` (`WP_DEV_OUTBOX_DIR=backend/outbox`); the codes then appear as JSON files in `backend/outbox/`.
6. Start the site: `npm run dev`.

**URLs**

| URL | What it is |
|---|---|
| http://localhost:3000 | Intro |
| http://localhost:3000/?static | Fallback |
| http://localhost:3000/?debug | Intro debug overlay |
| http://localhost:3000/dashboard | The dashboard, after sign-in |
| http://localhost:3000/preview/dashboard | Development only |
| http://127.0.0.1:8000/docs | API docs (development) |

**Ports.** 3000 for Next.js, 8000 for FastAPI, 5432 for PostgreSQL (default).

**Regenerating the seed.** After editing `lib/pulse/data`, run `npm run seed:export`, then restart the API.

**Common issues**
- **"We couldn't send the verification email."** Brevo isn't configured, or the API isn't running. Use the outbox launch entry in development.
- **"Too many codes…"** Hourly limits. Failed sends no longer count, but successful ones do.
- **The dashboard shows "built-in archive" with Retry.** The API on 8000 isn't reachable.
- **pip install fails on Windows with a blocked `.pyd`.** Keep to `requirements.txt` (pure Python).
- **Next.js behaves differently from older versions.** Read `node_modules/next/dist/docs/` (see AGENTS.md).

## 5. Roadmap from here (respecting the brief's order)
| Phase | State | Next steps |
|---|---|---|
| **A** Cinematic intro | Built; feel not human-verified | The user checks it on a real trackpad and phone |
| **B** Transfer to Antigravity | **No evidence in the repo.** Development happened directly in this local folder | The user decides whether Phase B still applies |
| **C** Full-stack site | Core done: design shell, auth, dashboard, news and My Pulse APIs, ingestion contract | Remaining C items from the brief, each after the user's go-ahead: real Brevo test send; Explore pagination and server-side search; streak atomicity fix; global map; event connections; admin and audit; theme decision; Alembic migrations |
| **D** n8n automation (the user builds it) | **Not started** | 1) Install n8n locally (free, self-hosted). 2) Build WP-02 RSS Collector against `docs/n8n-integration.md` with a Header Auth credential. 3) WP-03 GDELT. 4) Normalisation, duplicates and retries (WP-04, 05, 09). 5) Monitoring (WP-10) using `GET /ingest/runs`. AI enrichment (WP-06) only after a cost and quota review (₹0) |
| **E** Integration and verification | Not started | Committed end-to-end browser tests; data-integrity checks on ingested data; security review; performance and responsive checks on devices; deployment investigation within ₹0 |

**Recommended next task.** Configure Brevo and do one real test send, which is the only blocker inside Phase C. Then start Phase D with WP-02, once the user gives the go-ahead.
