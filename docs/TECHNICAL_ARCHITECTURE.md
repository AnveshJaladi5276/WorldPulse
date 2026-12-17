# WORLD PULSE — Technical Architecture

_Audit date 2026-12-16; it describes the code at commit `f0ec24f`._

## 1. System overview
```
                      ┌─────────────────────────── Next.js 16.5.1 (port 3000) ───────────────────────────┐
Browser ── HTTPS* ──> │ /             intro + sign-in (client components)                                 │
                      │ /dashboard    server component: checks session via FastAPI /auth/me, else → /     │
                      │ /preview/dashboard   dev only (notFound() in production builds)                   │
                      │ rewrites: /api/auth/* → API/auth/*, /api/news/* → API/news/*, /api/me/* → API/me/* │
                      └───────────────────────────────────────┬──────────────────────────────────────────┘
                                                              │ http://127.0.0.1:8000 (WP_API_ORIGIN)
                      ┌───────────────────── FastAPI (uvicorn, port 8000) ─────────────────────┐
                      │ routes_auth · routes_news · routes_me · routes_ingest · /health          │
                      │ SQLAlchemy 2 (pure Python) + pg8000 ──> PostgreSQL 17 (database world_pulse)
                      │ mailer: Brevo HTTP API | dev outbox folder | "unconfigured" (fails honestly) │
                      └──────────────────────────────────────▲──────────────────────────────────┘
                                                             │ POST /ingest/articles, Bearer WP_INGEST_TOKEN
                                                 n8n workflows (Phase D — not built)
```
\*Local development runs on plain HTTP. Nothing has been deployed yet.

**Rules built into this design (from the brief)**
- The browser never talks to PostgreSQL.
- n8n never writes to the database; it calls the API.
- Secrets exist only in `backend/.env`, which is git-ignored.
- The frontend reads news only through `lib/pulse/newsService.ts`; no news is hardcoded in UI components.

## 2. Technology stack (versions as installed)
| Layer | Technology |
|---|---|
| Frontend framework | Next.js 16.5.1 (App Router), React 19.3, TypeScript 6 |
| Styling | Tailwind CSS 4 (`@theme` tokens in `app/globals.css`), fonts self-hosted by `next/font` (Archivo, Inter, JetBrains Mono) |
| 3D | three 0.187, @react-three/fiber 9, @react-three/drei 10, custom GLSL |
| Frontend tests and linting | Vitest 5, ESLint 9 (`eslint-config-next`, React Compiler rules) |
| Build-time scripts | potrace, sharp (Node 24) |
| Backend | Python 3.14 (venv `backend/.venv`), FastAPI, uvicorn, pydantic-settings, email-validator, httpx |
| Database | PostgreSQL 17.12 (Windows service `postgresql-17`), SQLAlchemy 2 without C extensions, pg8000 driver |
| Email | Brevo transactional API (free plan); **not configured yet** |
| Backend tests | pytest against the separate database `world_pulse_test` |

**Why the backend is pure Python.** Windows Smart App Control on the development PC blocks unsigned compiled modules (`.pyd`). That rules out psycopg and the compiled SQLAlchemy speed-ups.

## 3. Repository layout
```
app/                    Next.js routes: page.tsx (intro), dashboard/page.tsx, preview/dashboard/page.tsx, layout, globals.css
components/intro/       3D intro: IntroExperience, IntroCanvas, SceneDirector, SpiralGallery, PulseLogo, GapMarker, StaticIntro
components/auth/        Sign-in: AuthPage, BrandPanel, EmailCard, OtpCard, Starfield, icons; CosmicArrival + journey/ (black hole → Milky Way → solar system → dashboard Earth)
components/pulse/       Dashboard: DashboardApp, PulseProvider, globe/, shell/, views/, ui/
components/dashboard/   Dashboard.tsx: OLD placeholder, no longer used by any route (kept)
hooks/                  useDeviceTier, useReducedMotion
lib/intro/              Pure intro logic (timeline, controller, framing, layout, shaders, easing, webgl check) and tests
lib/auth/               API client, server-side session check, API origin, formatting and tests
lib/pulse/              Types, dates, newsService, store, streak, api client, data/ (curated dataset + seed), globe/ and tests
lib/assets/             Photo manifest (newsImages.json/.ts)
backend/app/            FastAPI application (see §5)
backend/tests/          pytest suites
scripts/                Build-time scripts (logo trace/SDF, photo search/fetch, Earth textures, seed export)
assets-source/          Untouched source artwork (logo, storyboard); Earth originals are git-ignored
public/assets/          Web assets: logo/, news/ (98 files), earth/ (10 WebP)
data/                   news-images.source.json (photo provenance)
docs/                   Architecture, testing, n8n contract and this documentation set
```

## 4. Authentication
**The flow.** Every step goes through the Next.js proxy to FastAPI.
1. `EmailCard` validates the address and calls `POST /api/auth/otp/request`, using `lib/auth/fastApiClient.ts`.
2. The API normalises the email (trims it and lower-cases it) and checks the limits: the 60 s cooldown, 5 codes per email per hour, 20 per client address per hour (only when a real address is known) and 280 per day site-wide.
3. It invalidates earlier codes and creates a new code: 6 digits from `secrets.randbelow` (`security.generate_otp`).
4. It stores only `HMAC-SHA256(WP_SECRET_KEY, "otp:" + email + ":" + code)` with a 5-minute expiry.
5. It emails the code through the configured mailer. The response is 200 `{resend_in_sec, expires_in_sec}` **only after the provider accepted the email**. If sending fails, the API returns 502, the code is never usable, and the failure doesn't count toward the limits (`a4d4bb4`).
6. `OtpCard` (six boxes; paste, auto-advance and backspace are supported) calls `POST /api/auth/otp/verify`. The server checks, in order:
   - the per-email hourly failure lock (15);
   - that a code exists;
   - that it is the latest code, not consumed and not invalidated;
   - that it hasn't expired;
   - the attempt count (5);
   - the hash, compared in constant time with `hmac.compare_digest`.
7. On success the code is consumed, the user is created on first sign-in, and a session token (`secrets.token_urlsafe(32)`) is issued. Only its HMAC is stored in `auth_sessions`. The cookie is `wp_session`: httpOnly, SameSite=Lax, Secure when `WP_COOKIE_SECURE`, valid for 7 days.
8. The browser navigates to `/dashboard`. That server component calls `lib/auth/serverSession.getSignedInEmail()`, which forwards the cookie to `GET /auth/me`. With no valid session it redirects to `/`. Nothing in browser storage counts as being signed in.
9. Sign-out calls `POST /api/auth/logout`, which revokes the session row and clears the cookie.

**Other protections**
- Codes are never returned by the API and never logged.
- A forged `X-Forwarded-For` header is ignored. The client address is trusted only from `WP_CLIENT_IP_HEADER` behind a proxy you control.
- With `WP_ENV=production`, settings refuse an insecure cookie or the dev outbox, and `/docs` is disabled.

**Mailer selection (`mailer.build_mailer`)**
1. The outbox mailer, if `WP_DEV_OUTBOX_DIR` is set and the environment isn't production.
2. Otherwise Brevo, if both `BREVO_API_KEY` and `BREVO_SENDER_EMAIL` are set.
3. Otherwise the "unconfigured" mailer, which raises an error so the user sees "couldn't send".

**Current state.** The Brevo values are empty, so real sign-in only works through the `world-pulse-api-local-outbox` launch configuration, which writes each email to `backend/outbox/*.json`.

**Demo mode.** None. The demo client was deleted in `5c19625`. The only development aids are the local outbox and `/preview/dashboard`, which renders the dashboard in "device" mode with no account; that route is a 404 in production builds.

## 5. Backend (`backend/app/`)
| File | Responsibility |
|---|---|
| `main.py` | App factory. The lifespan runs `init_db()` (create tables) and, if `WP_SEED_CURATED`, `seed_curated()`. It registers the auth, news, me and ingest routers plus `GET /health`, and turns off `/docs` in production |
| `config.py` | `Settings` (pydantic-settings, read from `backend/.env`): environment, DB URL, secret key (≥32 characters), cookie flags, Brevo, outbox, rate limits, ingest token, seed switch, session lifetime. Refuses unsafe production settings |
| `db.py` | Engine, session factory, the `get_db` dependency, `init_db` (`Base.metadata.create_all`) |
| `models.py` | Auth tables: `users`, `otp_codes`, `auth_sessions` |
| `news_models.py` | News and personal tables (see DATABASE_DOCUMENTATION.md) |
| `security.py` | OTP generation, HMAC hashing, session tokens |
| `mailer.py`, `email_template.py` | Brevo, outbox and unconfigured mailers; the email's subject, text and HTML |
| `routes_auth.py` | `/auth/otp/request`, `/auth/otp/verify`, `/auth/me`, `/auth/logout`, plus `_active_session` |
| `deps.py` | `DB` dependency and `current_user`, which reuses `_active_session` and raises 401 without a session |
| `routes_news.py` | Public read API; `serialize()` produces the frontend `Story` shape |
| `routes_me.py` | Saved stories, follows, preferences, history, reading log and streak |
| `routes_ingest.py` | Token-protected ingestion, URL canonicalisation, text cleaning, run ledger |
| `fuzzy_dates.py` | Validates `{value, precision}` dates and computes their first and last possible day |
| `news_seed.py` | Loads `seed/curated.json` and upserts it; never touches ingested rows |

**Validation.** Pydantic models on every request body and query parameter. Ingestion validates each article separately.

**Errors.** `HTTPException` with plain-language `detail` strings. FastAPI's default 422 responses for schema errors.

**Logging.** Python `logging`, used mainly by the mailer. It records the provider status and never the code. Uvicorn writes the access logs. There is no structured logging and no log storage.

**Migrations.** None. Tables are created with `create_all`, which adds missing tables but **never alters existing ones**. A schema change to an existing table needs a manual migration; Alembic is planned for when the schema starts changing.

## 6. Frontend
### Routes
| Route | Rendered by | Notes |
|---|---|---|
| `/` | `app/page.tsx` → `IntroExperience` | Chooses the 3D intro or `StaticIntro` (reduced motion, no WebGL, or `?static`); `?debug` shows the gap crosshair and a stage readout |
| `/dashboard` | Server component | Session check through the API, then `<DashboardApp email>` |
| `/preview/dashboard` | Dev only | `notFound()` when `NODE_ENV === "production"`; `<DashboardApp preview>` |

Inside the dashboard, views are **hash routes**: `#/`, `#/explore?…`, `#/categories?c=…`, `#/archive?year=&month=&day=`, `#/intelligence?event=…` and `#/my-pulse?tab=…`. Browser back and forward work. `PulseProvider` parses the hash.

### Component hierarchy (dashboard)
```
DashboardApp (email | preview)
 ├─ EarthBackground (fixed; WebGL check → lazy EarthCanvas, or a still image) + zoom buttons
 └─ PulseProvider (router, news service, data status, open story)
     ├─ Header (nav, GlobalSearch, NotificationsPanel, saved, profile/sign-out, mobile menu)
     ├─ view: HomeView | ExploreView | CategoriesView | ArchiveView | IntelligenceView | MyPulseView
     ├─ StoryReader (drawer)
     └─ footer, plus a "bundled data" notice with Retry when the API is unreachable
```

**Shared UI** (`components/pulse/ui/primitives.tsx`): `Panel`, `SectionHeader`, `DemoBadge` / `DataBadge` / `useDataLabel`, `TextButton`, `Chip`, `StoryMeta`, `SaveButton`, `StoryImage`, `StoryCard` (variants lead, feature, compact and line), `relativeTime`. Icons are in `Icon.tsx`.

### Data and state
- **`lib/pulse/newsService.ts`** is the single read interface: query/search, filters, sort, suggestions, trending, related, archive buckets, on-this-day and this-month. `PulseProvider` creates it first from the bundled dataset. It then calls `loadNews()` in `lib/pulse/api.ts`: `/news/status`, `/news/events`, then every article in pages of 500. It rebuilds the service from the API data, or keeps the bundled data and shows a notice if the API fails.
- **`lib/pulse/store.ts`** is a small external store (`useSyncExternalStore`) with two modes:
  - **account** (signed in): the server is the source of truth. Updates are applied optimistically, then sent to `/api/me/*`; on failure the store reloads from the server and sets `syncError`. Nothing personal is written to `localStorage`.
  - **device** (preview): `localStorage` key `wp-pulse-v1`.
  - Recent searches always stay local (`wp-recent-searches`).
- **`lib/pulse/streak.ts`** holds the streak maths for device mode and display. The server has its own copy for account mode.

### Styling and design system
- **Palette.** One dark palette: black `#000000`, ivory text `#f5f2e9`, muted `#9b978d`, translucent ivory lines, and danger `#f08a73`. These are exposed as the Tailwind tokens `wp-bg`, `wp-fg`, `wp-muted`, `wp-line`, `wp-card`, `wp-field`, `wp-btn`, `wp-soft` and `wp-danger`.
- **Glass Float (dashboard).** Every dashboard section is a floating dark-glass panel in front of the Earth (`app/globals.css`, scoped by `.wp-dash`):
  - The glass is `rgb(12 12 12 / 0.55)` with an ivory border at 0.14, a faint top sheen and a rim highlight. On the dashboard, muted text is ivory at 0.48.
  - The blur sits on a `::before` layer: 16 px, or 10 px on phones. Because of that, a panel or bar never becomes a "backdrop root", so menus inside the header can still blur the page.
  - `Panel` takes `depth` 1–3 to keep the hierarchy: primary sections have a larger radius and a deeper shadow; small ones are lighter.
  - `.wp-glass-bar` styles the header bar and footer, `.wp-glass-menu` the profile, notification, mobile and search menus, and `.wp-glass-inset` the cards inside a panel (no blur of their own). Photos are never blurred; only the "Illustrative photo" chip is glass.
  - **Motion:** each panel drifts 1.5–3.5 px on its own 9–13 s cycle, driven by the CSS `translate` property only. Timings come from `lib/pulse/ui/float.ts`, keyed by the panel's label. On hover a panel rises 3 px and its rim brightens.
  - **Fallbacks:** `prefers-reduced-motion` turns off the float and the lift. Without `backdrop-filter`, the glass becomes 0.88 opaque.
  - The scroll scrim over the globe is lighter (at most 0.45), so the Earth shows through.
- **Type.** Archivo (display, 700–900), Inter (body), JetBrains Mono (labels, letter-spaced uppercase).
- **Responsive.** Tailwind breakpoints. The header collapses to a mobile menu below `lg`; on small screens search becomes an icon, and the globe zoom buttons hide after the hero.
- **No light theme yet.** The brief's light/dark toggle is not implemented.

### Globe
- **Scene.** `EarthCanvas.tsx`: a sphere with day/night shading, city lights on the night side, normal-mapped relief, specular ocean glint, a cloud layer, an atmosphere shell, and stars.
- **Controls.** Drei `OrbitControls`.
- **Rotation.** `spin.ts`: west→east, about one turn in 3 minutes, pauses while dragging and eases back 2.2 s after release.
- **Zoom.** Ctrl/⌘ + wheel, pinch, or the buttons.
- **Textures and fallbacks.** 4k textures on desktop, 2k on phones. No auto-rotation with reduced motion; a still image without WebGL.

### How the parts connect
1. The intro (`/`) reveals `AuthPage` in place; the sign-in has no separate route.
2. A successful verify sets the cookie and calls `router.push("/dashboard")`.
3. `/dashboard` checks the session on the server, then renders the dashboard client app, which loads news and My Pulse through `/api/*`.
4. Sign-out returns to `/`.

## 7. Configuration (names only)
**Backend (`backend/.env`, git-ignored; template `backend/.env.example`)**
- `WP_ENV`, `DATABASE_URL`, `WP_SECRET_KEY`, `WP_FRONTEND_ORIGIN`
- `WP_COOKIE_SECURE`, `WP_CLIENT_IP_HEADER`
- `BREVO_API_KEY`, `BREVO_SENDER_EMAIL`, `BREVO_SENDER_NAME`
- `WP_DEV_OUTBOX_DIR`, `WP_INGEST_TOKEN`, `WP_SEED_CURATED`

**Frontend (server-side only).** `WP_API_ORIGIN` (default `http://127.0.0.1:8000`). There are no `NEXT_PUBLIC_*` secrets.
