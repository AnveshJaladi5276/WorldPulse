# WORLD PULSE

**The World, In Every Pulse.** — a global news intelligence platform.

WORLD PULSE groups reporting around the real-world events it describes. It keeps every original source and adds context: timelines, history, countries, related events. Verified facts, reports and analysis are kept apart.

**Current state (2026-12-16):**
- Phase A (cinematic 3D intro) is done.
- Phase C stages C1–C3 are done:
  - email + one-time-code sign-in, with a FastAPI + PostgreSQL backend;
  - the dashboard at `/dashboard` over a 3D Earth;
  - the news API, plus an ingestion endpoint ready for n8n;
  - My Pulse and the reading streak, saved to the account.
- The news shown is a curated, labelled **demo** archive: 70 past events.
- Live collection (n8n, Phase D) has not started.
- Real email delivery waits for a Brevo key.

## Documentation
| Document | Contents |
|---|---|
| [Complete development history](docs/COMPLETE_PROJECT_DEVELOPMENT_HISTORY.md) | Every commit and phase, from the first scaffold to now; the intro in detail |
| [Technical architecture](docs/TECHNICAL_ARCHITECTURE.md) | Stack, folders, authentication, backend and frontend design |
| [Database](docs/DATABASE_DOCUMENTATION.md) | Every table, key and relationship |
| [API](docs/API_DOCUMENTATION.md) | All 20 endpoints with examples |
| [Feature inventory](docs/FEATURE_INVENTORY.md) | Each dashboard feature and its status; the streak rules; the demo dataset |
| [Testing and verification](docs/TESTING_AND_VERIFICATION.md) | Latest test results and what is not tested |
| [Status and roadmap](docs/CURRENT_STATUS_AND_ROADMAP.md) | Status table, known issues, Git, how to run, next phases |
| [AI developer handoff](docs/AI_DEVELOPER_HANDOFF.md) | Rules, contracts and the next task for whoever continues |

Older notes: `DEVELOPMENT_STATUS.md`, `docs/intro-architecture.md`, `docs/auth-architecture.md`, `docs/dashboard.md`, `docs/n8n-integration.md`, `docs/testing.md`, `backend/README.md`.

## What you see
1. An endless spiral of news photos turning around the PULSE logo, drifting on its own.
2. Scroll **up** (the upward wheel/trackpad gesture, a finger swipe up, or ↑ / PageUp) — the opposite direction does nothing:
   - the camera flies into the spiral toward the logo; the photos race upward with your scroll and the spiral turns the other way;
   - the logo holds on screen for a stretch of scrolling;
   - the camera dives into the gap between the **L** and the **S**;
   - the sign-in page appears out of that black.
3. Stop part-way and it slowly drifts back to the start. "Replay intro" on the sign-in page starts over.
4. Sign-in (black starfield, centred logo, "WORLD PULSE" and the tagline THE WORLD, IN EVERY PULSE): enter an email → Continue → the code page fades in → six-digit code → dashboard. The code is generated, emailed (Brevo) and checked by the FastAPI backend in `backend/`; the dashboard opens only with a server-verified session. See `docs/auth-architecture.md` and `backend/README.md`.

Visitors who prefer reduced motion, or whose browser has no WebGL, get a calm static version: the logo on black, then a fade to the same sign-in page.

## Requirements
- Node.js 20+ (developed on Node 24)
- npm
- For sign-in: Python 3.12+ and PostgreSQL 17 (see `backend/README.md`)

## Setup & run
```bash
npm install
npm run dev        # http://localhost:3000
```
Sign-in also needs the API running on port 8000 (`backend\.venv\Scripts\python -m uvicorn app.main:app --app-dir backend --port 8000`); without it the page shows a "couldn't send" error. Set `WP_API_ORIGIN` if the API runs elsewhere.

Useful URLs while developing:
| URL | Shows |
|---|---|
| `/?debug` | Crosshair on the L–S gap target + live stage/progress readout |
| `/?static` | The reduced-motion / no-WebGL fallback on any device (quickest way to the sign-in) |
| `/dashboard` | Where a successful sign-in lands; the server checks the session with the API and redirects to `/` without one |
| `/preview/dashboard` | Development only: the dashboard without signing in (not found in production builds) |

## Commands
| Command | Purpose |
|---|---|
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (Vitest) |
| `npm run assets:logo` | Re-generate the traced logo + SDF textures from `assets-source/logo/` |

## Sign-in backend
`backend/` is a FastAPI + PostgreSQL service (see `backend/README.md`). The browser calls `/api/auth/*` on the site and Next.js forwards it to the API (`next.config.ts`), so the httpOnly session cookie is first-party. Email provider keys live only in `backend/.env` (git-ignored); nothing secret is in the browser or in Git. There is no demo mode.

## Folders
- `app/` — Next.js App Router entry
- `components/intro/` — 3D scene, spiral, logo, static fallback; `components/auth/` — sign-in and code entry; `components/pulse/` — the dashboard (globe, header, views, story reader); `components/dashboard/` — old placeholder, unused
- `lib/intro/` — pure, unit-tested logic (timeline, scroll controller, framing, layout, shaders)
- `lib/auth/` — API client, server-side session check, formatting helpers
- `lib/pulse/` — dashboard data: types, news service, My Pulse store, streak, API client, curated dataset
- `backend/` — FastAPI API (sign-in, news, My Pulse, ingestion) and its tests
- `assets-source/` — untouched source artwork (logo, storyboard)
- `public/assets/` — web-ready assets (logo textures, news photos)
- `scripts/` — build-time asset scripts (not shipped to the browser)
- `docs/` — architecture and testing notes

## Credits & budget
News photos are freely licensed; see `ASSET_CREDITS.md`. Budget: ₹0 — open-source dependencies only, no paid services.
