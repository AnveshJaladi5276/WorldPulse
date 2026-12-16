# WORLD PULSE — Progress Snapshot

**As of commit `3f114ec` on `main`**
- Repository: `AnveshJaladi5276/WorldPulse`.
- Snapshot taken 2026-12-16, about 07:24 IST.

This is a single-file summary of the whole project. Every figure below was re-checked against the repository, the local database, the running API and a fresh test run at that time. Items not verified are marked **Unverified**. Items that don't exist yet are marked **Planned** or **Not started**.

The detailed references remain in `docs/`:
- `COMPLETE_PROJECT_DEVELOPMENT_HISTORY.md`, `TECHNICAL_ARCHITECTURE.md`, `DATABASE_DOCUMENTATION.md`
- `API_DOCUMENTATION.md`, `FEATURE_INVENTORY.md`, `TESTING_AND_VERIFICATION.md`
- `CURRENT_STATUS_AND_ROADMAP.md`, `AI_DEVELOPER_HANDOFF.md`

---

## 1. At a glance
| Item | Value (verified) |
|---|---|
| Latest commit | `3f114ec`, 2026-12-16 07:22 IST: "Docs: complete project history, architecture, database, API and handoff" |
| Commits on `main` | 29 (2026-12-10 → 2026-12-16) |
| Sync | `main` = `origin/main` (fetched and compared); working tree clean before this file was created |
| Tracked files | 246 |
| Backend tests | **42 passed** (25 auth + 17 news) |
| Frontend tests | **138 passed** (7 files) |
| Lint / typecheck / build | Pass / pass / pass |
| API endpoints | 20 (no admin endpoints) |
| Articles in the database | 70 curated demo stories · **0 ingested** |
| Events | 6 |
| User accounts | 4, all automated-test accounts (`@example.com`); 0 real users |
| Real email delivery | **Blocked**: `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` are empty |
| n8n workflows | **Not started** (0 ingestion runs) |

---

## 2. Project vision
**What it is.** WORLD PULSE ("The World, In Every Pulse.") is a **global news intelligence platform**. Its central idea, from the master brief: *"move from collecting news articles to understanding connected global events."*

**Problems it addresses.** To understand one event today, a reader has to:
- visit many sites;
- compare reports;
- work out whether different headlines describe the same event;
- find background and historical precedent;
- separate evidence from opinion.

WORLD PULSE keeps each publisher's article and link, groups the articles around the event, and adds context: timelines, countries, history and related developments. It labels what is a verified fact, what is reported, and what is analysis.

**Intended users** (brief §8): people who want to understand world affairs, such as students, researchers, professionals and curious readers. They want context, not just a headline feed.

**What it must not become.** A basic RSS reader, a copy of publishers' articles, an AI that invents explanations, or a feed of unverified claims.

**Major modules (brief §9)**
- cinematic opening;
- global dashboard;
- explore;
- news intelligence (events);
- historical archive;
- global map;
- event connections;
- user accounts;
- bookmarks and history;
- Pulse Streak;
- admin;
- automation monitoring.

**User experience**
1. An endless 3D spiral of news photos turns around the PULSE logo.
2. Scrolling up flies into the spiral, holds on the logo, then dives into the gap between **L** and **S**.
3. The sign-in page appears out of that black.
4. Email + one-time code opens the dashboard over a slowly turning 3D Earth.

---

## 3. Development history
### Phase A: cinematic intro (2026-12-10, 18 commits, `803d8ff` → `f700e78`)
| Commit | What and why |
|---|---|
| `803d8ff` | Next.js + TypeScript + Tailwind scaffold. The supplied logo and storyboard were copied, unmodified, to `assets-source/` |
| `ef0cd0f`, `bc5e820` | **Logo pipeline.** The logo is a 1672×941 lossy raster and the camera zooms about 30×, so: a potrace vector trace (98.8% pixel overlap, approved by the user) → signed-distance-field textures, which keep edges sharp and allow depth blur → the L–S gap located at source pixel (940, 425) |
| `0c89726`, `0b8aa62` | Photo search script; the user approved the candidate list before download; **49 Wikimedia Commons photos** with credits (`ASSET_CREDITS.md`) |
| `e7f8441`, `ba0b656` | Helix spiral (three.js + React Three Fiber, custom shaders), scroll-driven ascent, logo at **25% of screen area** (solved per screen shape), zoom into the L–S gap |
| `e661e02` | Endless spiral, fly-in, logo hold, gap dive. A first **demo** OTP login that showed the code on screen, labelled as a demo; removed the next day. Deleted `GalleryPanel.tsx` and `useScrollProgress.ts` (replaced by a virtual-progress controller) |
| `4f6dda4`, `4b0d584`, `1ecdace` | Open-ribbon spiral, logo depth-sorted *inside* the spiral, the supplied transparent PNG adopted as the logo |
| `bcb4602` → `f700e78` | Scroll-direction changes requested by the user, ending at: **only the upward gesture drives the intro; scrolling down does nothing**. The loop speeds up with the scroll |
| `12429d3` | Reduced-motion / no-WebGL static fallback, testing pass, docs |

### Sign-in and real email OTP (2026-12-11, 8 commits)
| Commit | What and why |
|---|---|
| `8a08bca`, `98acadd` | Sign-in redesign (rocket transition, theme selector, starfield, tagline "THE WORLD, IN EVERY PULSE") |
| `415057b` | Rocket replaced by a page turn. **The theme selector was removed (black-only)** at the user's request |
| `a9eb3a2` | Starfield tuning |
| `30146ab` | **Rocket page turn removed** at the user's request. The email → code step is now a short fade |
| `5c19625` | **Real sign-in.** New FastAPI + PostgreSQL 17 backend: hashed 6-digit codes, Brevo mailer, httpOnly server sessions, the `/api/auth/*` proxy, server-checked `/dashboard`. The demo client was deleted. Pure-Python stack (pg8000) because Windows Smart App Control blocks compiled modules |
| `a4d4bb4` | Failed email sends no longer count toward the code limits |

### Phase C: dashboard (2026-12-16, 3 commits)
| Commit | What and why |
|---|---|
| `aaf4e5a` | **C1.** Dev-only `/preview/dashboard` (a 404 in production), and a full-screen realistic Earth (Solar System Scope textures, CC BY 4.0) with day/night, city lights, clouds and atmosphere. Auto-rotates, drag to turn, zoom |
| `f54f315` | **C2.** Header, search, all six views, story reader, streak and the curated dataset (70 real past events, 6 events, source links checked). Device storage only at this stage |
| `f0ec24f` | **C3.** PostgreSQL news model and seed, public news API, token-protected **ingestion endpoint for n8n**, `/me` API (account-saved My Pulse, server-checked reading time), `/dashboard` showing the real dashboard. Collectors were deliberately not built: that is Phase D, the user's work |

### Documentation (2026-12-16)
| Commit | What |
|---|---|
| `3f114ec` | Eight audit documents plus the README update. Documentation only; no code changed (`git diff f0ec24f..3f114ec`: 9 files, all docs/README) |

---

## 4. Completed features (inventory)
Status key:
- ✅ Verified working (automated tests and/or recorded browser or API checks).
- 🟡 Implemented, only partly verified.
- ⛔ Not built / planned.

### Landing page and branding
| Feature | Status | Notes |
|---|---|---|
| Cinematic intro | ✅ 🟡 | Logic unit-tested (29 tests); browser-checked with synthetic scroll. **Real trackpad and phone feel unverified** |
| 3D spiral gallery (49 photos, seamless endless loop) | ✅ | Implemented |
| PULSE logo | ✅ | The supplied PNG on the sign-in; an SDF render of the approved trace in 3D. Not redrawn |
| Scroll control (wheel, touch, ↑/PageUp) | ✅ | A virtual progress; it relaxes back when input stops |
| Reverse scrolling | — | **Replaced by the user's decision:** downward scrolling does nothing |
| Logo zoom and L–S transition | ✅ | Perspective camera dolly with FOV change; depth blur |
| Login reveal | ✅ | DOM overlay faded in by the timeline |
| Replay intro / Skip intro | ✅ | Both present |
| Reduced-motion / no-WebGL fallback (`/?static`) | ✅ | Implemented |
| Light/dark theme with the signature toggle (brief §7.2–7.3) | ⛔ | Built and removed on 2026-12-11; every page is dark-only |

### Authentication
| Feature | Status | Notes |
|---|---|---|
| Email entry and validation | ✅ | Implemented |
| OTP generation | ✅ | 6 digits from the OS CSPRNG; only an HMAC-SHA256 is stored; 5-min expiry; single use; a new code invalidates older ones |
| Limits | ✅ | 60 s resend cooldown; 5 codes per email per hour; 20 per network per hour (trusted address only); 280 per day; 5 wrong tries per code; 15 per email per hour |
| Verification | ✅ | Constant-time compare; row locked during verify |
| Sessions | ✅ | 256-bit token in an httpOnly, SameSite=Lax cookie, Secure in production, 7 days; only its HMAC is stored; logout revokes it |
| Server-side gate | ✅ | `/dashboard` checks `/auth/me`; without a session it returns 307 → `/` (re-checked today) |
| Email delivery | ⛔ Blocked | The Brevo code exists and is tested with a fake client; **the key and sender aren't set**. Development uses a local outbox (`WP_DEV_OUTBOX_DIR`) |
| Demo mode | — | None; it was removed. Codes are never shown or returned |

### Dashboard
| Feature | Status | Notes |
|---|---|---|
| Header, navigation (6 views, URL-hash routes) | 🟡 | Browser back and forward work; **no dedicated back/forward buttons** |
| Global search with suggestions and recent searches | 🟡 | Logic tested |
| Notifications panel | 🟡 | Preferences only; **no alerts generated or delivered** |
| Saved-stories button, profile, sign-out, mobile menu | 🟡 | Sign-out checked end to end |
| Home: Global snapshot (real counts from the loaded data) | 🟡 | Implemented |
| Home: Top headlines | 🟡 | Implemented |
| Home: Breaking news | 🟡 | Lists ingested reports from the last 24 h; **always an honest empty state today** (0 ingested) |
| Home: Trending (topics overall, by country or category, emerging) | 🟡 | Computed from the archive, not real-time activity |
| Home: Regions | 🟡 | 6: Asia, Europe, Africa, North America, South America, Oceania |
| Home: Categories (20) | 🟡 | Implemented |
| Home: "On this day" / "<Month> in history" | 🟡 | Implemented |
| Home: Events teaser | 🟡 | Implemented |
| Home: Streak panel | ✅ | Implemented |
| Explore: search, category, region and country filters, 3 sorts | 🟡 | Logic tested; **no pagination UI** |
| Categories: browse, search, detail, follow/unfollow, related | 🟡 | Implemented |
| Archive: decade → year → month → day, date range, category and country, timeline | 🟡 | Implemented |
| Intelligence: event detail, timeline, key points labelled Verified fact / Reported / Analysis, sources, related events, rule-based daily briefing (**no AI**) | 🟡 | Implemented |
| My Pulse tabs: Overview, Saved, History, Following, Preferences | ✅ 🟡 | Server side tested; save checked in the browser |
| Story reader | 🟡 | Summary only (no article text); photo credit and "Illustrative" label; original-source links; related stories; visible-time tracking. Ingested-story display **never seen in a browser** |
| Responsive layout | 🟡 | Checked at 375, about 800 and 1440 px during C2; not on physical devices |
| 3D Earth background | 🟡 | 6 unit tests; still-image fallback; no auto-rotation with reduced motion. **Decorative only: not a map** |
| Global map / event connections graph / admin | ⛔ | Not built |

### Backend and database
| Item | Status | Notes |
|---|---|---|
| FastAPI app, routers: auth, news, me, ingest, health | ✅ | Implemented |
| 17 PostgreSQL tables (§7) | ✅ | Created by `create_all`; **no migrations** |
| Auth dependency (`deps.current_user`, reusing the session check) | ✅ | 401 without a session |
| Public news API | ✅ | Search (every word, case-insensitive across headline, summary, topics, category, country and source), filters, date-overlap range, sort, `limit` ≤500 / `offset` |
| Ingestion endpoint | ✅ 🟡 | Bearer token (≥32 characters, constant-time compare). ≤100 articles per batch, each validated separately. HTML stripped; summary ≤600 characters. Canonical-URL duplicate detection, including within a batch, so retries are safe. Ledger in `ingestion_runs`. Tested by pytest; **never called by a real n8n workflow** |
| Error handling | ✅ | Plain-language `{"detail"}`; 422 for schema errors; specific 400/401/404/409/429/502/503 |
| Logging | 🟡 | Basic (mailer, uvicorn); no structured logs |

### User features (signed-in, stored on the server)
| Feature | Status |
|---|---|
| Bookmarks | ✅ |
| Reading history (last 100; clearing hides it, streak kept) | ✅ |
| Follows: categories, countries, topics (max 300) | ✅ |
| Reading streak: 3 distinct stories per local day, each read ≥10 s with the tab visible, server-timed | ✅ (known weaknesses in §8) |
| Alert preferences (5 switches) | ✅ saved · ⛔ no delivery |

### News dataset
| Property | Value |
|---|---|
| Curated stories | 70, all labelled "Demo data · not live" |
| Events | 6; 17 stories belong to one |
| Coverage | 1945–2025; 20 categories (all used); 6 regions; 36 countries defined (32 used, including the historical `SU`) |
| Date precision | 64 day · 5 month · 1 year. Uncertain dates are never shown as specific days |
| Sources | 80 links (74 distinct) to Wikipedia and official bodies; 7 source records. Links were checked on 2026-12-16 during C2. **Not rechecked for this snapshot** |
| Images | 41 stories use one of the 49 Commons photos; 23 of them are marked illustrative. Credits in `ASSET_CREDITS.md` |
| Pipeline | TypeScript data → `npm run seed:export` → `backend/app/seed/curated.json` (parity test) → idempotent upsert at API start; ingested rows are never touched |
| Live data | **None** (0 ingested articles) |

---

## 5. Technology stack (installed and used)
| Area | Technology |
|---|---|
| Frontend | Next.js **16.5.1** (App Router, Turbopack), React **19.3**, TypeScript **6**, Tailwind CSS **4**, `next/font` (Archivo, Inter, JetBrains Mono, self-hosted) |
| Animation / 3D | three **0.187**, @react-three/fiber **9**, @react-three/drei **10**, custom GLSL shaders. No GSAP or Lenis |
| Backend | Python **3.14** (venv), FastAPI, uvicorn, pydantic-settings, email-validator, httpx |
| Database | PostgreSQL **17.12** (Windows service), SQLAlchemy 2 (pure Python), pg8000 |
| Authentication | Custom email OTP; HMAC-SHA256 (Python `hmac`, `secrets`); server-side sessions |
| Build tooling | Node **24.16**, npm, potrace and sharp (build-time scripts only) |
| Testing | Vitest 5 (frontend), pytest (backend), ESLint 9 with Next/React Compiler rules, `tsc` |
| Version control | Git; GitHub `AnveshJaladi5276/WorldPulse` |
| External services | **Brevo (code present, not configured)**; Wikimedia Commons and Solar System Scope (asset sources, downloaded once). No paid services |
| Proposed, **not used** | n8n, GDELT, RSS collectors, MapLibre, AI models, Alembic, hosting, CI |

---

## 6. Current test results (rerun 2026-12-16 07:23 IST at `3f114ec`)
| Check | Result |
|---|---|
| Backend pytest (real PostgreSQL test database, fake mailer) | **42 passed**, 1 warning. The previously reported 42 is **still current** |
| Frontend Vitest | **138 passed** in 7 files: timeline 24, spiral 5, auth 15, globe spin 6, pulse logic 14, dataset 73, seed parity 1. The previously reported 138 is **still current** |
| Lint | Pass |
| Typecheck | Pass |
| Production build | Pass. `/` static, `/dashboard` dynamic, `/preview/dashboard` static; its built HTML is the not-found page |
| Live route probes (dev servers) | `/` 200 · `/dashboard` 307 without sign-in · `/preview/dashboard` 200 (dev only) · `/api/news/status` 200 · `/api/me/pulse` 401 · `/api/ingest/runs` 404 (not exposed via the site) · API `/health` 200 · OpenAPI lists 20 endpoints |
| Database verification | Read-only counts (§7) |
| Browser tests | **Not rerun for this snapshot.** Recorded earlier: intro checklist (2026-12-10); sign-in 26/26 and end to end 20/20 (2026-12-11); globe, views at 3 sizes, and C3 sign-in → save on the server (2026-12-16). These were ad-hoc scripts; no browser test suite is committed |
| Reading-streak API check | Recorded 2026-12-16 (curl): early completion refused; 3 × 11 s reads → streak 1. Not rerun; covered by pytest |

---

## 7. Database and GitHub status
**Database `world_pulse`.** Read-only check; no credentials shown.

| Table | Rows | Table | Rows |
|---|---|---|---|
| articles | 70 (curated 70, ingested 0) | article_countries | 89 |
| article_links | 80 | events | 6 |
| categories | 20 | countries | 36 |
| regions | 6 | sources | 7 |
| ingestion_runs | 0 | users | **4** (all `@example.com` test accounts; 0 real) |
| auth_sessions | 4 (2 still valid) | otp_codes | 17 |
| bookmarks | 1 | follows | 0 |
| reading_logs | 11 | user_prefs | 0 |

**Git**

| Item | Value |
|---|---|
| Branch | `main` (the only branch) |
| Latest commit | `3f114ec` |
| Local vs remote | In sync with `origin/main` |
| Uncommitted changes | Only this new file, `docs/WORLD_PULSE_PROGRESS_SNAPSHOT.md` |
| Secrets | `backend/.env` is git-ignored (confirmed); only `.env.example` with empty values is tracked |

---

## 8. Incomplete features and known issues
All re-checked: the only change since these were found is documentation (`3f114ec`), so each still applies.

| # | Item | Status |
|---|---|---|
| 1 | Brevo email | **Blocked.** Key and sender empty; no real email has ever been sent |
| 2 | Live news ingestion | Endpoint ready and tested; **0 ingested articles**; nothing is collecting |
| 3 | n8n workflows (WP-01…WP-10) | **Not started** (Phase D, the user's work) |
| 4 | Global map (MapLibre candidate) | Not built; the Earth is decorative |
| 5 | Admin management and audit log | Not built; no admin endpoints |
| 6 | Theme toggle (light/dark) | Not built (removed 2026-12-11); needs the user's decision |
| 7 | Streak concurrency | The "same story already counted today" check has no lock or unique constraint, so two simultaneous completions could both count. Visible seconds are reported by the browser, capped by real elapsed time. Parallel reads of *different* stories in several tabs are allowed. The time zone comes from the browser |
| 8 | Explore pagination | No UI paging. The client also loads *all* articles (pages of 500) and searches locally, which won't scale once ingestion runs |
| 9 | Notification delivery | Preferences saved; nothing generates or sends alerts. Breaking News is always empty for now |
| 10 | Production routing | `/preview/dashboard` is not-found in production builds (correct). `/api/ingest` is deliberately not proxied. Not run under `next start` for this snapshot. **Nothing is deployed**; no HTTPS or hosting set up |
| 11 | Migrations | None (`create_all`); a change to an existing table needs manual handling |
| 12 | Ingested-story UI | Never seen in a browser |
| 13 | Event connections, entities, claims and evidence, AI analysis | Not built (only "related" links) |
| 14 | Testing gaps | No committed browser/E2E suite, no component tests, no CI, no accessibility audit, no performance profiling, no load tests |
| 15 | Security notes | One shared ingestion token; no rate limits on public `/news/*`; no CSRF token (SameSite=Lax + JSON POST); cookie not Secure in local dev (enforced in production) |
| 16 | Housekeeping | 4 test accounts in the dev database; unused `components/dashboard/Dashboard.tsx` kept; `package.json` description still says "Phase A"; older notes (`intro-architecture.md`, `testing.md`, the My Pulse section of `dashboard.md`, `DEVELOPMENT_STATUS.md` row 6) are partly outdated |
| 17 | Intro feel | Real trackpad, touch and physical-device behaviour unverified |

---

## 9. Phase-wise status
| Phase | Scope (brief §17) | Status | Evidence | Remaining work |
|---|---|---|---|---|
| **A** Cinematic landing | Spiral, scroll, 25% milestone, L–S zoom, login reveal, responsive, reduced motion, export | **Implemented; not fully verified** | 29 intro unit tests; browser checklist 2026-12-10; 18 commits | Human check on real trackpad and phones; performance profiling. "Reversible scrolling" was replaced by the user's choice |
| **B** Transfer to Antigravity | Download, open in Antigravity, verify it runs, keep the intro modular | **Unverified / no evidence** | Nothing in the repository records it; all work happened in this local folder | The user decides whether Phase B still applies |
| **C** Full-stack app | Design shell, pages, backend, database, auth, event/article APIs, search, archive, maps, timelines, relationships, bookmarks, streaks, admin | **Partially complete** | C1–C3 commits; 42 + 138 tests; end-to-end sign-in → dashboard → save | Brevo test send (blocked on the key); Explore paging and server search; streak atomicity; map; event connections; admin and audit; theme decision; migrations |
| **D** n8n automation | Learn n8n; collectors; normalise; deduplicate; send to FastAPI; retries; monitoring; AI only after a cost review | **Not started** (backend side ready) | `/ingest/articles` + `docs/n8n-integration.md`; 0 runs | All workflows, built by the user |
| **E** Integration and verification | E2E, data integrity, security, performance, docs, ₹0 deployment investigation | **Not started** (docs partly done) | Audit documents (`3f114ec`) | Everything else |

---

## 10. Recommended next steps (in order)
**Constraints for every step**
- Budget ₹0; no paid services without explicit approval.
- The user builds the n8n workflows; n8n talks only to FastAPI, never to PostgreSQL.
- Each step starts only on the user's go-ahead.

1. **Brevo.** The user creates the free account, verifies a sender, and saves the key in `backend/.env` themselves. Then restart the API and do one real test send and sign-in.
2. **Housekeeping (needs permission).** Remove the 4 test accounts. Decide what to do with the old `Dashboard.tsx`. Refresh the outdated notes.
3. **Small Phase C fixes before data arrives.** A streak atomicity fix (a unique constraint or lock per user, story and day). Explore pagination and server-side search, so the client stops loading every article. Alembic, before the first schema change.
4. **Phase D (the user builds; the assistant explains and reviews).**
   - Install n8n locally (free, self-hosted).
   - **WP-02 RSS Collector** → `POST /ingest/articles` with a Header Auth credential, following `docs/n8n-integration.md`.
   - Verify the first batch in `GET /ingest/runs` and on the dashboard (Breaking News, reader).
   - Then WP-03 GDELT, WP-04/05 normalise and deduplicate, WP-09 failure handling, WP-10 monitoring.
   - WP-06 AI enrichment only after a cost and quota review.
5. **Remaining Phase C modules.** Global map, event connections, admin and audit, and the theme decision, in the order the user prefers.
6. **Phase E.** A committed end-to-end test suite, data-integrity checks on ingested data, a security review, performance and device testing, and a ₹0 deployment investigation.

---

## 11. Handoff for another AI assistant
- **Vision:** an event-centred global news intelligence platform with transparent sourcing; facts, reports and analysis kept apart.
- **Architecture:**
  - Browser → Next.js 16 on :3000.
  - Next.js forwards `/api/auth|news|me/*` → FastAPI on 127.0.0.1:8000 → PostgreSQL 17 (`world_pulse`).
  - Email goes FastAPI → Brevo (not configured), or to the dev outbox.
  - Future n8n → `POST /ingest/articles` (Bearer `WP_INGEST_TOKEN`), directly and not through Next.js.
- **Key locations**

  | Area | Location |
  |---|---|
  | Intro | `components/intro/`, `lib/intro/` |
  | Sign-in (protected; ask first) | `components/auth/`, `lib/auth/` |
  | Dashboard | `components/pulse/` (views, shell, ui, globe) |
  | Dashboard data | `lib/pulse/`: `newsService.ts` is the only news reader, `store.ts` holds My Pulse, `api.ts`, `data/` |
  | Backend | `backend/app/`: `routes_auth`, `routes_news`, `routes_me`, `routes_ingest`, `models`, `news_models`, `news_seed`, `config` |
  | Ingestion contract | `docs/n8n-integration.md` |
- **Working now (verified):**
  - intro;
  - sign-in with the local outbox;
  - server-gated `/dashboard`;
  - all views over 70 curated demo stories;
  - the news API;
  - account-saved bookmarks, history, follows and preferences;
  - the server-checked streak;
  - the ingestion endpoint (tests only).
- **Incomplete:** see §8. Above all: real email, live news (Phase D), map, admin, theme, streak atomicity, pagination.
- **Next:** see §10, step 1 (Brevo test send), then Phase D on the user's go-ahead.
- **Constraints and decisions**
  - ₹0 budget.
  - Use the exact supplied logo; never recreate it.
  - No secrets in Git, the frontend or chat; the user pastes keys into `backend/.env` themselves.
  - OTPs are stored only as hashes and are never logged or returned.
  - Never fake email, alerts, statistics or citations; label demo data.
  - Don't republish article text; link to the publisher.
  - Articles ≠ events; keep date precision.
  - Don't modify the sign-in page, auth APIs or email delivery unless asked.
  - `/preview/dashboard` stays development-only.
  - The user builds the n8n workflows; n8n never writes to the database.
  - Wait for the user's go-ahead per phase; never claim something works untested.
  - Never delete work without permission.
  - Commit only when asked; messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
  - Read `node_modules/next/dist/docs/` before Next.js changes (see `AGENTS.md`).

---

## 12. What this snapshot could not verify
- A real email send (no Brevo key).
- A real n8n call (no workflows).
- The ingested-story UI in a browser.
- Intro and globe feel on real hardware.
- Source links (not rechecked today).
- Browser flows (not rerun today; earlier results are recorded).
- `next start` production run.
- Whether Phase B happened.
- How long each step took (Git records only commit times).
