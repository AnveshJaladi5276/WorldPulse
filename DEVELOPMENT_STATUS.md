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

## Phase C — Global news dashboard (started 2026-12-16)

| # | Stage | Status |
|---|---|---|
| C1 | Dev-only preview route + full-screen 3D Earth | Done — `/preview/dashboard` (404 in production builds). Realistic Earth (day map, city lights on the night side, clouds, normal-mapped relief, ocean glint, blue atmosphere, faint stars), auto-rotates west→east, drag to turn (pauses, resumes ~2 s after release with easing), zoom with ctrl/⌘ + scroll, pinch or the +/−/reset buttons; plain wheel scrolls the page. Phones: smaller textures, lower pixel ratio, vertical swipe scrolls. Reduced motion: no auto-rotation. No WebGL: still image. 6 spin unit tests + headless-Chrome checks pass |
| C2 | Header, search, news sections, archive, intelligence, My Pulse | Next — waits for the user's review of C1 |

## Pending decisions / inputs
- Brevo account, verified sender address and API key (user creates them; free plan, no card). Then a first real email to the user's own inbox.
- The sign-in uses the supplied PULSE logo; the reference showed a different swirl icon (user chose the PULSE logo, 2026-12-11).
- The dashboard is a placeholder (signed-in address + sign out) until the news dashboard phase.

## How to inspect
- `http://localhost:3000/?debug` — red crosshair on the L–S gap target and a stage/progress readout (top left).
- `http://localhost:3000/?static` — the reduced-motion / no-WebGL fallback.

## Known limitations
- Scroll feel was tested with synthetic wheel events; real trackpad/touch smoothness needs a human check.
- The intro no longer scrolls the page; it reads wheel/touch/arrow keys. The login is an overlay on the same page (no separate /login route yet).
- Faint ripple along logo edges at extreme magnification, from 8-bit SDF precision. Hidden by depth blur in the final zoom stage.
- The SDF textures now carry two channels (precise + wide-range) so large blur stays smooth; `pulse-sdf.png` is ~1.1 MB.
