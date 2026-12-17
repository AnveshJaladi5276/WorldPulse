# Development Status

_Last updated: 2026-12-11_

## Phase A — Cinematic intro + login

| # | Stage | Status |
|---|---|---|
| 1 | Scaffold Next.js + TypeScript + Tailwind | Done — build & lint pass |
| 2 | Logo vector trace + fidelity check | Done — trace approved by user (98.8% pixel overlap) |
| 2b | Logo SDF textures + L–S gap target | Done — verified crisp at ~30× magnification (offline shader emulation) |
| 3 | Spiral gallery with 49 approved news photos | Reworked — one open ribbon of curved cards climbing steeply around a wide axis (per user references), spins and drifts upward on its own, wraps seamlessly top/bottom |
| 4 | Scroll interaction | Done — wheel/touch/keys drive a virtual progress: camera flies into the spiral while it spins the opposite way; stopping early relaxes back slowly. Controller unit-tested; checked in browser |
| 5 | Hold on logo + dive into L–S gap | Done — scroll-driven (no autoplay): fly in → logo holds for a stretch of scroll (25% of screen, camera inside the spiral) → dive into the L–S gap → login. Only scrolling up drives it (scrolling down does nothing); the login stays once reached |
| 6 | Sign-in + OTP (redesigned 2026-12-11) | Done — black starfield page (logo, letter-spaced WORLD PULSE, tagline "THE WORLD, IN EVERY PULSE", outlined card; no theme switch). Email → code page (short fade; the rocket transition was removed at the user's request, 2026-12-11) → six code boxes (auto-advance, paste, backspace, digits only), 60 s resend, expiry/attempt limits, network errors → `/dashboard`. Demo mode labelled on every step; `AuthClient` unchanged. See `docs/auth-architecture.md` |
| 7 | Responsive tiers, reduced motion, skip link | Done — phone/desktop framing and texture tiers; Skip intro link; reduced motion or no WebGL → static fallback (logo on black, fade to login); `?static` forces it for testing |
| 8 | Testing pass + documentation | Done — 27 unit tests; manual checklist in `docs/testing.md` run in the browser at desktop and phone sizes; README updated |

| 9 | Real email OTP sign-in (2026-12-11) | Done (code) — FastAPI + PostgreSQL 17 backend in `backend/`: hashed single-use 6-digit codes, 5-min expiry, resend cooldown, attempt and rate limits, httpOnly sessions, server-checked dashboard, demo mode removed. 24 backend tests + browser end-to-end run pass. **Real sending needs the user's Brevo API key and verified sender in `backend/.env`** — until then the API answers "couldn't send" |
| 10 | Codes through Supabase Auth (2026-12-16, branch `supabase-otp`) | Code done — with `WP_AUTH_PROVIDER=supabase` the backend has Supabase email and check the code (Gmail SMTP set in the Supabase dashboard); limits, sessions and pages unchanged. 57 backend tests. Verified 2026-12-16: a 6-digit code arrived in the user's Gmail inbox and signing in with it opened `/dashboard` (server session created 15:18). Supabase settings: OTP length 6, code-only templates (Magic link or OTP, Confirm sign up) |
| 11 | Dive down the L–S canyon towards the light (2026-12-16) | Done — the camera lines up with the top of the L–S channel, glides down it (banking with the curve) towards a warm light behind the gap; the light washes the screen and the sign-in fades in out of it. 142 unit tests (new channel-path tests). Checked in the browser frame by frame at desktop (1280×720) and phone (375×812) sizes, plus a full real-scroll run to the sign-in. See `docs/intro-architecture.md` |
| 12 | Arrival journey into the dashboard (2026-12-16) | Done — after the code is verified a black hole (ray-traced lensing, Doppler-bright accretion disc) swallows a copy of the code page and then collapses and vanishes (the 90° camera turn was dropped at the user's request), a point-cloud Milky Way fades in straight ahead (230k stars on desktop, 80k on phones), dives to the Sun, flies through the solar system to Earth and lands on the dashboard's own globe; about 8 s, a tap or key skips. Replaced the rocket page turn. Hand-off in memory plus sessionStorage without the code; not on reload, later visits, reduced motion or without WebGL. 167 unit tests (timeline and galaxy included). Checked frame by frame and in real time in the browser at desktop and phone sizes, including skip. Real-device GPU performance on a low-end phone is not yet measured |
| 13 | Night sky behind the sign-in (2026-12-16) | Done — canvas sky that slowly turns (stars rise and set), varied brightness and colour, faint Milky Way, irregular twinkle, shooting stars about every 1.6 s on average (some fireballs). One still sky with reduced motion. 171 unit tests (new sky tests). Checked in the browser at desktop and phone sizes (drift, flicker and meteors seen) |

## Phase C — Global news dashboard (started 2026-12-16)

| # | Stage | Status |
|---|---|---|
| C1 | Dev-only preview route + full-screen 3D Earth | Done — `/preview/dashboard` (404 in production builds). Realistic Earth (day map, city lights on the night side, clouds, normal-mapped relief, ocean glint, blue atmosphere, faint stars), auto-rotates west→east, drag to turn (pauses, resumes ~2 s after release with easing), zoom with ctrl/⌘ + scroll, pinch or the +/−/reset buttons; plain wheel scrolls the page. Phones: smaller textures, lower pixel ratio, vertical swipe scrolls. Reduced motion: no auto-rotation. No WebGL: still image. 6 spin unit tests + headless-Chrome checks pass |
| C2 | Header, search, news sections, archive, intelligence, My Pulse | Done (preview only) — sticky header with all six views (URL-hash routing, back/forward work), notifications / saved / profile, mobile menu; global search with suggestions + recent searches; home: snapshot, top headlines, breaking (honest empty state), trending, regional pulse, categories, archive and intelligence teasers, streak; Explore, Categories (20, follow, related), Archive (year/month/day, date range, country/category, timeline), Intelligence (6 events: timeline, key points labelled verified/reported/analysis, sources, related; rule-based daily briefing, no AI), My Pulse (saved, history, follows, streak, notification preferences). Story reader links to original sources; streak counts only ≥10 s of visible reading, 3 stories/day. Data: 70 real past events (demo, labelled), every source link checked. 137 unit tests; browser checks at phone/tablet/desktop |
| C3 | News API + ingestion for n8n, account-synced My Pulse, real dashboard at `/dashboard` | Done — PostgreSQL news tables (articles ≠ events, date precision kept), curated seed from the frontend data, public read API, token-protected `/ingest/articles` (per-item validation, URL normalisation, idempotent duplicates, run ledger), `/me` API (saved, follows, prefs, history, server-checked reading time and streak). `/dashboard` (signed in) now shows the dashboard with data from the API and My Pulse saved to the account; the preview keeps device storage. 42 backend tests, 138 frontend tests, end-to-end sign-in → save → read checked |
| C4 | Glass Float visual redesign (2026-12-17) | Done — every dashboard section, the header, search, menus and inner cards are floating dark-glass surfaces (blur on a `::before` layer, ivory rims, depth tiers) that drift a few pixels on their own slow cycles and lift on hover; reduced-motion and no-blur fallbacks. Layout, content, Earth, routes and sign-in unchanged. Checked at 1440×900 and 375×812 |
| C5 | Search on the globe (2026-12-17) | Done — pressing Search spins Earth up, then it slows and stops with the best match's country facing you and the story pops out of a pin there (bottom sheet on phones). Other matching countries get pins you can pick. With no match, a "No stories found" notice; with matches that have no country, Explore as before. Reduced motion: a short direct turn. Checked at 1440×900 and 375×812 |
| C6 | Places on the globe (2026-12-17) | Done — stories are pinned where they happened (32 places, 44 stories, e.g. Cannes, Kennedy Space Center, Prayagraj) instead of the middle of the country; searching a place or a region lands there; the card steps through several stories at one place. Checked in the browser (Kennedy Space Center, Paris) |
| D | n8n collectors (RSS/GDELT) built by you against `docs/n8n-integration.md` | Next — your workflows; I explain and review |

## Pending decisions / inputs
- Brevo account, verified sender address and API key (user creates them; free plan, no card). Then a first real email to the user's own inbox.
- The sign-in uses the supplied PULSE logo; the reference showed a different swirl icon (user chose the PULSE logo, 2026-12-11).
- No live news yet: everything shown is the curated archive until n8n workflows submit articles (Phase D). The UI switches its labels automatically once ingested reports exist.
- `components/dashboard/Dashboard.tsx` (the old signed-in placeholder) is no longer used by any page; kept, not deleted.

## How to inspect
- `http://localhost:3000/?debug` — blue canyon path, red crosshair on the L–S gap target and a stage/progress readout (top left).
- `http://localhost:3000/?static` — the reduced-motion / no-WebGL fallback.

## Known limitations
- Scroll feel was tested with synthetic wheel events; real trackpad/touch smoothness needs a human check.
- The intro no longer scrolls the page; it reads wheel/touch/arrow keys. The login is an overlay on the same page (no separate /login route yet).
- Faint ripple along logo edges at extreme magnification, from 8-bit SDF precision. Hidden by depth blur in the final zoom stage.
- The SDF textures now carry two channels (precise + wide-range) so large blur stays smooth; `pulse-sdf.png` is ~1.1 MB.
