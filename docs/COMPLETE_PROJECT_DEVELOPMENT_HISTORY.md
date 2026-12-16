# WORLD PULSE — Complete Development History

_Audit date: 2026-12-16. Written from the Git history (28 commits on `main`), the source tree, the live local database and fresh test runs. Times are the commit times recorded by Git (IST, +05:30). This page does not cover work done outside this repository. It does not cover Phase B (transfer to Antigravity) either: the repository has no record of it._

Related documents: [Technical architecture](TECHNICAL_ARCHITECTURE.md) · [Database](DATABASE_DOCUMENTATION.md) · [API](API_DOCUMENTATION.md) · [Features](FEATURE_INVENTORY.md) · [Testing](TESTING_AND_VERIFICATION.md) · [Status & roadmap](CURRENT_STATUS_AND_ROADMAP.md) · [AI handoff](AI_DEVELOPER_HANDOFF.md)

---

## 1. Project overview

**What it is.** WORLD PULSE ("The World, In Every Pulse.") is a global news intelligence platform. In the master brief's words, its central idea is to *"move from collecting news articles to understanding connected global events."* Many publishers report one real-world event. WORLD PULSE is meant to keep every original article and its source, group those articles around the underlying event, and add context: timelines, history, countries involved and related developments. Facts, reports and interpretation stay clearly separated.

**The brief source.** The master brief is `WORLD_PULSE_Complete_Project_Handoff.md`. It is kept outside the repository, in the user's Downloads folder.

**Problems it addresses**
- News is fragmented across publishers, countries and formats.
- Readers can't easily tell whether headlines describe the same event.
- Background and historical precedent are hard to find.
- Evidence and opinion get blurred.

**Planned modules.** The brief's modules, with the status of each:

| Module (brief §9) | In this repository |
|---|---|
| Cinematic 3D opening | Built (Phase A) |
| Global dashboard / Global Pulse | Built (C1–C3) |
| Explore news | Built |
| News intelligence (events) | Built over a curated demo dataset; no AI |
| Historical archive | Built |
| Global map (MapLibre candidate) | **Not built.** The 3D Earth is decorative: no markers, no country click |
| Event connections | Partial. Related stories come from a shared event or topics; there is no relationship graph |
| User accounts (email + OTP) | Built; real email delivery waits for the Brevo key |
| Bookmarks and reading history | Built (account-synced) |
| Pulse Streak | Built (server-checked) |
| Admin management | **Not built** |
| Automation monitoring | Partial. API-side ingestion ledger (`GET /ingest/runs`); no UI |
| Light/dark theme with signature toggle (brief §7.2–7.3) | **Not built.** A theme switch was built on 2026-12-11 and removed the same day; every page is dark-only |

**Intended experience.**
1. The visitor lands on an endless 3D spiral of news photographs around the PULSE logo.
2. Scrolling up flies the camera into the spiral and holds on the logo, then dives into the gap between the **L** and the **S**.
3. The sign-in page emerges from that black.
4. After email + one-time-code sign-in, the dashboard opens over a slowly turning 3D Earth.

**Architecture (current):**
```
Browser ──> Next.js 16 (App Router, React 19) ──/api/auth|news|me rewrite──> FastAPI (127.0.0.1:8000) ──> PostgreSQL 17
                                                                                   │
                                                                                   ├──> Brevo (email; not yet configured)
n8n (Phase D, not built) ──POST /ingest/articles (Bearer token, direct, not via Next.js)──┘
```

---

## 2. Development timeline

### Day 1 — 2026-12-10 · Phase A: the cinematic intro (18 commits)

| Commit | Time | Message |
|---|---|---|
| `803d8ff` | 11:51 | Scaffold Next.js + TypeScript + Tailwind project for Phase A intro |
| `ef0cd0f` | 11:53 | Add faithful vector trace of the PULSE logo (pending approval) |
| `bc5e820` | 11:57 | Bake SDF textures of the approved logo and locate the L–S gap |
| `0c89726` | 12:07 | Add news-photo search script, intro architecture doc, dev launch config |
| `0b8aa62` | 12:11 | Add 49 approved news photos for the spiral gallery with credits |
| `e7f8441` | 12:17 | Build stage 1: 3D news spiral with the PULSE logo at its centre |
| `ba0b656` | 12:26 | Build stages 4–5: scroll-driven ascent, 25% logo milestone, zoom into the L–S gap |
| `e661e02` | 12:53 | Endless spiral intro with fly-in, logo hold, gap dive and demo OTP login |
| `4f6dda4` | 14:38 | Open ribbon spiral and fully scroll-driven dive into the login |
| `4b0d584` | 15:10 | Logo sits inside the spiral; photo speed follows the scroll |
| `1ecdace` | 15:22 | Use the supplied background-less PNG as the logo |
| `bcb4602` | 15:50 | Scrolling down moves the spiral loop downward |
| `12429d3` | 15:53 | Finish Phase A: static fallback, testing pass and docs |
| `92e74c9` | 16:01 | Scrolling up also flies into the login |
| `fe42e44` | 16:04 | Scrolling down clearly moves the loop downward |
| `dfc846f` | 16:12 | Remove downward scrolling: only scrolling up enters the login |
| `75963f0` | 21:05 | Loop races upward faster when scrolling up |
| `f700e78` | 21:08 | Drive the intro with the upward scroll gesture |

**Objective.** Phase A of the brief: a scroll-driven 3D opening from a news spiral through the logo into the login, with a reduced-motion fallback.

**Implemented and why**
- **Scaffold (`803d8ff`).** Next.js App Router, TypeScript, Tailwind 4 and ESLint. It created `app/{layout,page,globals.css}`, `package.json`, `tsconfig.json`, `next.config.ts`, `eslint.config.mjs` and `postcss.config.mjs`. The original logo and the storyboard were copied, unmodified, into `assets-source/`.
- **Logo pipeline (`ef0cd0f`, `bc5e820`).**
  - **Why.** The supplied logo is a 1672×941 lossy raster. The camera zooms until one source pixel spans about 30 screen pixels.
  - **Vector trace.** `scripts/trace-logo.mjs` uses potrace at build time to make `public/assets/logo/pulse-logo.svg`, a faithful vector with 98.8% pixel overlap, recorded in `assets-source/logo/trace-report.json`. The user approved the trace.
  - **SDF textures.** `scripts/bake-logo-sdf.mjs` bakes signed-distance-field textures from it: `pulse-sdf.png` and `pulse-sdf-gap.png`. With these, edges stay sharp at any zoom, and a depth blur can be computed in the shader.
  - **Gap target.** The L–S gap was located at source pixel (940, 425) and recorded in `lib/intro/logoMeta.json`.
  - These are the only reasons this pipeline exists.
- **Photos (`0c89726`, `0b8aa62`).**
  - `scripts/find-news-images.mjs` searched Wikimedia Commons. The user approved the candidate list before anything was downloaded.
  - `scripts/fetch-news-images.mjs` then downloaded and resized 49 photos: 98 files under `public/assets/news/`, a full size and a smaller size each.
  - Credits are in `ASSET_CREDITS.md`, `data/news-images.source.json` and `lib/assets/newsImages.json`.
  - The same commit added `.claude/launch.json` and `AGENTS.md`, which was written by `next dev`.
- **Spiral and stages (`e7f8441` → `f700e78`).**
  - Built with three.js and React Three Fiber, with custom GLSL in `lib/intro/shaders.ts`.
  - The design changed several times in response to user feedback, in this order:
    1. A first helix.
    2. An "open ribbon" of curved cards (`4f6dda4`).
    3. The logo placed *inside* the spiral, with depth sorting (`4b0d584`).
    4. The supplied transparent PNG adopted as the logo (`1ecdace`); its alpha matched the original exactly, so the SDFs stayed valid.
    5. A series of scroll-direction changes, ending at "only the upward gesture drives the intro; downward does nothing" (`dfc846f`, `f700e78`).
  - **Deleted along the way:** `components/intro/GalleryPanel.tsx` and `hooks/useScrollProgress.ts`, both in `e661e02`. A virtual-progress controller (`lib/intro/introController.ts`) replaced page scrolling.
  - `e661e02` added a **demo** OTP login (`lib/auth/demoClient.ts`), which showed the code on screen and was labelled as a demo. It was removed on 2026-12-11.
- **Finish (`12429d3`).**
  - `components/intro/StaticIntro.tsx`: the reduced-motion and no-WebGL fallback.
  - `lib/intro/webgl.ts`, `docs/testing.md`, and an updated README and status file.

**Technologies.** next, react, three, @react-three/fiber, @react-three/drei; potrace and sharp for build-time scripts; Vitest.

**Tests at the time.** Unit tests for the timeline, the controller, framing (`introFit`), the helix layout, the logo-area solver and damping (27 by `12429d3`). Browser checks from a manual checklist (`docs/testing.md`).

**Result.** A working intro. Real trackpad and touch feel was never checked by a human (synthetic wheel events only); this is still open.

### Day 2 — 2026-12-11 · Sign-in redesign and real email sign-in (8 commits)

| Commit | Time | Message |
|---|---|---|
| `8a08bca` | 05:57 | Sign-in redesign with a rocket that carries the code page in |
| `98acadd` | 06:07 | Sign-in page: centred starfield layout with the new tagline |
| `415057b` | 09:39 | Rocket page turn, line-art rocket, black-only sign-in with new tagline |
| `a9eb3a2` | 10:12 | Fewer stars on the sign-in page, with a visible twinkle |
| `30146ab` | 10:18 | Remove the rocket page turn from the sign-in |
| `5c19625` | 10:48 | Real email sign-in: FastAPI + PostgreSQL backend, Brevo email, server sessions |
| `a4d4bb4` | 12:33 | Failed email sends no longer count toward the code limits |

**Objective.** Redesign the sign-in to the user's references, then replace the demo code flow with real server-side email OTP (the brief's account requirements).

**Sign-in UI iterations**
- **`8a08bca`**
  - Added: `AuthPage`, `BrandPanel`, `EmailCard`, `OtpCard`, `Rocket`, `RocketTransition`, `icons`, `components/theme/ThemeSelector.tsx`, `lib/theme/theme.ts`, `lib/auth/{format,rocketFlight,session}.ts`, and the first `app/dashboard/page.tsx` + `components/dashboard/Dashboard.tsx` placeholder.
  - Deleted: `components/auth/LoginScreen.tsx`.
- **`98acadd`:** added `Starfield.tsx`.
- **`415057b`**
  - Replaced the rocket with a page-turn transition (`PageTurnTransition.tsx`, `RocketIcon.tsx`, `lib/auth/pageTurn.ts`).
  - Deleted `Rocket.tsx`, `RocketTransition.tsx`, `rocketFlight.ts`, `ThemeSelector.tsx` and `lib/theme/theme.ts`. The sign-in became black-only at the user's request.
- **`30146ab`:** the user asked for the rocket page turn to be removed. Deleted `PageTurnTransition.tsx`, `RocketIcon.tsx` and `pageTurn.ts`. The email → code step is now a short fade.

> Note: the dashboard brief says "DO NOT modify the rocket-powered page-turn animation". That animation no longer exists in the code; it was removed in `30146ab` at the user's request, before the dashboard work began.

**Real sign-in (`5c19625`)**
- **New backend:**
  - `backend/app/{config,db,models,security,mailer,email_template,routes_auth,main}.py`
  - `backend/tests/{conftest,test_auth}.py`
  - `requirements*.txt`, `.env.example`, `backend/README.md`
- **New frontend files:** `lib/auth/apiOrigin.ts`, `lib/auth/serverSession.ts`.
- **Deleted:** `lib/auth/demoClient.ts` (the demo mode) and `lib/auth/session.ts`.
- `next.config.ts` gained the `/api/auth/*` rewrite.
- **Stack:** FastAPI, SQLAlchemy 2, pg8000 and PostgreSQL 17. The pure-Python driver was chosen because Windows Smart App Control on the development PC blocks unsigned compiled `.pyd` modules.
- **Email:** Brevo's free transactional API, plus a development "outbox" mailer that writes JSON files.

**`a4d4bb4`.** A failed email send no longer counts toward the hourly and daily limits. The user had hit "Too many codes…" while Brevo was unconfigured.

**Tests.**
- 24 backend tests, rising to 25 with `a4d4bb4`.
- 44 frontend tests.
- A headless-Chrome end-to-end run against the real API with the local outbox: 20/20, per `docs/testing.md`.

**Result.** Sign-in works end to end with the local outbox. **A real Brevo send has never happened.** `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` are still empty in `backend/.env` (checked 2026-12-16; the values were not displayed).

### Day 3 — 2026-12-16 · Phase C: the dashboard (3 commits)

| Commit | Time | Message |
|---|---|---|
| `aaf4e5a` | 05:54 | Dashboard stage 1: dev-only preview route and full-screen 3D Earth |
| `f54f315` | 06:15 | Dashboard stage 2: header, search, news sections and all views (preview) |
| `f0ec24f` | 06:44 | Dashboard C3: news API, n8n ingestion endpoint, account My Pulse, /dashboard |

**C1 (`aaf4e5a`) — preview route and Earth**
- **Objective.** A development-only way to see the dashboard without signing in, plus the full-screen globe.
- **Added**
  - Routes and app shell: `app/preview/dashboard/page.tsx` (calls `notFound()` when `NODE_ENV === "production"`), `components/pulse/DashboardApp.tsx`.
  - Globe: `components/pulse/globe/{EarthBackground,EarthCanvas}.tsx`, `lib/pulse/globe/{earthShaders,spin}.ts` + `spin.test.ts`.
  - Supporting files: `hooks/useReducedMotion.ts`, `scripts/prepare-earth.mjs`, ten `public/assets/earth/*.webp` textures (Solar System Scope, CC BY 4.0) and `docs/dashboard.md`.
- **Tests.** 6 spin tests and headless-Chrome checks.

**C2 (`f54f315`) — all dashboard sections (preview only)**
- **Data layer:** `lib/pulse/{types,dates,newsService,store,streak}.ts`, `lib/pulse/data/{categories,geography,demoStories}.ts`.
- **Components:** `PulseProvider.tsx`, `shell/{Header,GlobalSearch,NotificationsPanel,StoryReader}.tsx`, `ui/{Icon,primitives}.tsx`, `views/{Home,Explore,Categories,Archive,Intelligence,MyPulse}View.tsx`.
- **Demo dataset:** 70 real past events (1945–2025) and 6 event clusters. 72 of 77 source links checked at the time returned 200; the five failures were fixed or removed.
- **Device storage:** My Pulse was stored in `localStorage` in this stage.
- **Tests.** 137 frontend tests; lint, typecheck and build passed; browser checks at phone, tablet and desktop sizes.

**C3 (`f0ec24f`) — backend data, ingestion contract, account My Pulse, real `/dashboard`**
- **Objective.** Real news data from PostgreSQL, My Pulse saved to the account, and the dashboard behind sign-in.
- **Scope decision.** Per the brief's order, C3 built only the backend side of ingestion. The RSS/GDELT collectors are Phase D, built by the user in n8n.
- **Backend added**
  - `deps.py`, `fuzzy_dates.py`, `news_models.py`, `news_seed.py`, `seed/curated.json`.
  - Routes: `routes_news.py`, `routes_ingest.py`, `routes_me.py`.
  - Tests: `tests/test_news.py` (17 tests).
- **Backend modified:** `config.py`, `db.py`, `main.py`, `tests/conftest.py`, `.env.example`, `README.md`.
- **Frontend added:** `lib/pulse/api.ts`, `lib/pulse/data/seed.ts`, `lib/pulse/data/seed.test.ts`, `scripts/export-pulse-seed.mjs`.
- **Frontend modified:** `store.ts` (rewritten for account and device modes), `PulseProvider`, `StoryReader`, `primitives`, `HomeView`, `ExploreView`, `MyPulseView`, `Header`, `DashboardApp`, `app/dashboard/page.tsx`, `next.config.ts`, `tsconfig.json`, `package.json`, `types.ts`.
- **Docs:** `docs/n8n-integration.md` (new), plus updated `DEVELOPMENT_STATUS.md` and `docs/dashboard.md`.
- **Unchanged:** `git diff` showed the auth routes, security, mailer and sign-in components untouched by this commit.
- **Tests.**
  - 42 backend and 138 frontend tests; lint, typecheck and build passed.
  - Browser end to end with the local outbox: sign-in → `/dashboard` → save a story.
  - Reading checks via curl: an early completion was refused; three 11-second reads made streak 1.
- **Left incomplete.**
  - No collectors (Phase D).
  - The ingested-story UI is unit-tested but has not been seen in a browser.
  - Test users remain in the development database.
  - The old `components/dashboard/Dashboard.tsx` is unused but kept.

### Current state (2026-12-16, after `f0ec24f`)
- `main` is in sync with `origin/main`. Before this documentation task the working tree was clean.
- This audit adds the eight `docs/*.md` files and updates `README.md`. They are **not committed** (the user asked for no commits without permission).

---

## 3. Landing page and cinematic introduction

| Requirement | Implementation | Status |
|---|---|---|
| 3D spiral gallery | `SpiralGallery.tsx`: curved photo cards on a helix (`HELIX` in `lib/intro/introFit.ts`: radius 4, 14 cards per turn, rise per turn = 3 card heights). The column is a whole number of turns, so cards leaving the top re-enter at the bottom seamlessly (`spiralLayout.ts`, tested) | Working, tested |
| News image cards | 49 Wikimedia Commons photos across the brief's categories (`lib/assets/newsImages.json`), centre-cropped, with fog and fade at the column ends | Working |
| PULSE logo | The supplied transparent PNG on the sign-in; in 3D, an SDF-rendered plane (`PulseLogo.tsx`, `logoFragment` shader) with sharp edges at any zoom and no black backing, so the spiral shows through | Working; the logo is not redrawn or recreated in CSS |
| Scroll-controlled movement | `introController.ts`: wheel, touch and ↑/PageUp push a *virtual* progress (the page does not scroll). Visible progress eases toward it; after 0.55 s without input an unfinished scroll relaxes back to 0. `SceneDirector.tsx` ties photo rise and spin speed to the scroll rate | Working, tested with synthetic events |
| Reverse scrolling | **Changed by the user's decision** (`dfc846f`): scrolling down does nothing. The original "reverse by scrolling" requirement was replaced. Going back happens by relaxing when input stops, or by "Replay intro" | As decided |
| 25%-of-screen milestone | `lib/intro/logoFit.ts` solves the camera distance so the logo covers 25% of the screen area at the hold. Tested for 16:9, 16:10, 4:3 and phone shapes | Tested |
| Cinematic zoom | `timeline.ts` `pose(p)`: approach 0–0.45, hold 0.45–0.58, dive 0.58–0.92, login reveal 0.86–1. It is a real perspective-camera dolly with a slight FOV change (46→52°), not a CSS scale | Working, tested |
| Camera into the L–S gap | The camera aims at the gap point from `logoMeta.json`, and the SDF depth blur widens as it closes in. `/?debug` draws a crosshair on the target (`GapMarker.tsx`) | Working |
| Login reveal | `AuthPage` is a DOM overlay whose opacity follows the timeline. Once complete, scrolling no longer affects the intro | Working |
| Replay intro | A "Replay intro" button on the sign-in resets the controller | Working |
| Skip intro | A keyboard-reachable "Skip intro" link jumps to the sign-in with the email field focused | Working |
| Responsive | `useDeviceTier` picks texture sizes and pixel ratio; `introFit` frames the spiral at about 47% of a landscape width (about 90% on phones) | Checked at 375×812 and 820×1180 in headless Chrome (2026-12-11) |
| Reduced motion / no WebGL | `StaticIntro.tsx`: the logo on black, then a fade to the same sign-in. `/?static` forces it | Working |

**Libraries:** three 0.187, @react-three/fiber 9, @react-three/drei 10, and custom GLSL. No GSAP or Lenis.

**Not verified.** Real trackpad and touch feel; checks on physical phones.

---

## 4–19. Topic sections
The remaining topics are covered in depth in their own documents:

| Topic | Document |
|---|---|
| Authentication (§4) | [TECHNICAL_ARCHITECTURE.md § Authentication](TECHNICAL_ARCHITECTURE.md#4-authentication) and [API_DOCUMENTATION.md § Auth](API_DOCUMENTATION.md#1-authentication) |
| Dashboard feature inventory (§5) and demo dataset (§6) | [FEATURE_INVENTORY.md](FEATURE_INVENTORY.md) |
| Backend architecture (§7) and frontend architecture (§12) | [TECHNICAL_ARCHITECTURE.md](TECHNICAL_ARCHITECTURE.md) |
| PostgreSQL schema (§8) | [DATABASE_DOCUMENTATION.md](DATABASE_DOCUMENTATION.md) |
| API (§9) and n8n readiness (§10) | [API_DOCUMENTATION.md](API_DOCUMENTATION.md) |
| Reading streak (§11) | [FEATURE_INVENTORY.md § Pulse Streak](FEATURE_INVENTORY.md#pulse-streak--exact-implementation) |
| Testing (§13) | [TESTING_AND_VERIFICATION.md](TESTING_AND_VERIFICATION.md) |
| GitHub, running locally, status, issues, roadmap (§14–18) | [CURRENT_STATUS_AND_ROADMAP.md](CURRENT_STATUS_AND_ROADMAP.md) |
| Handoff (§19) | [AI_DEVELOPER_HANDOFF.md](AI_DEVELOPER_HANDOFF.md) |

## What could not be verified
- **Phase B ("Transfer to Antigravity")**: nothing in the repository shows whether it happened. All the work in this history was done directly in this local folder.
- **Work time:** commit times show when work was committed, not how long each step took.
- **A real email to a real inbox**: never sent, because the Brevo key is missing.
- **A real n8n workflow posting to the API**: none exists.
- **Physical-device and real-trackpad behaviour of the intro**: never checked.
