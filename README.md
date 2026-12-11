# WORLD PULSE

**The World, In Every Pulse.** — a global news intelligence platform.

This repository currently contains **Phase A**: the cinematic intro, the sign-in with its rocket-powered code transition, and a placeholder dashboard. See `DEVELOPMENT_STATUS.md` for exactly what is done and tested.

## What you see
1. An endless spiral of news photos turning around the PULSE logo, drifting on its own.
2. Scroll **up** (the upward wheel/trackpad gesture, a finger swipe up, or ↑ / PageUp) — the opposite direction does nothing:
   - the camera flies into the spiral toward the logo; the photos race upward with your scroll and the spiral turns the other way;
   - the logo holds on screen for a stretch of scrolling;
   - the camera dives into the gap between the **L** and the **S**;
   - the sign-in page appears out of that black.
3. Stop part-way and it slowly drifts back to the start. "Replay intro" on the sign-in page starts over.
4. Sign-in (starfield, centred logo, "WORLD PULSE" and the tagline *A Global News Platform for a Changing World*; Auto / Light / Dark): enter an email → Continue → **a rocket launches from the bottom-left and carries the code page in**, which lands and becomes the real form → six-digit code → dashboard. **Demo mode** — no email is sent; the code is shown on screen. See `docs/auth-architecture.md`.

Visitors who prefer reduced motion, or whose browser has no WebGL, get a calm static version: the logo on black, then a fade to the same sign-in page (and the code page fades in without the rocket).

## Requirements
- Node.js 20+ (developed on Node 24)
- npm

## Setup & run
```bash
npm install
npm run dev        # http://localhost:3000
```

Useful URLs while developing:
| URL | Shows |
|---|---|
| `/?debug` | Crosshair on the L–S gap target + live stage/progress readout |
| `/?static` | The reduced-motion / no-WebGL fallback on any device (quickest way to the sign-in) |
| `/?static&flightAt=900` | Dev only: holds the rocket transition at 900 ms after Continue |
| `/dashboard` | Where a successful sign-in lands (redirects to `/` without one) |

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
The UI talks to an `AuthClient` interface (`lib/auth/client.ts`).
- Default: `DemoAuthClient` — frontend only, sends nothing, generates a random code per request and shows it on screen.
- Set `NEXT_PUBLIC_AUTH_API_URL` to switch to `FastApiAuthClient` (Phase B), which calls `POST /auth/otp/request` and `POST /auth/otp/verify`. No secrets live in the browser or in Git.

## Folders
- `app/` — Next.js App Router entry
- `components/intro/` — 3D scene, spiral, logo, static fallback; `components/auth/` — sign-in, code entry, rocket transition; `components/theme/` — theme selector; `components/dashboard/` — post-sign-in page
- `lib/intro/` — pure, unit-tested logic (timeline, scroll controller, framing, layout, shaders)
- `lib/auth/` — auth clients, rocket choreography, formatting helpers, sign-in record; `lib/theme/` — theme storage
- `assets-source/` — untouched source artwork (logo, storyboard)
- `public/assets/` — web-ready assets (logo textures, news photos)
- `scripts/` — build-time asset scripts (not shipped to the browser)
- `docs/` — architecture and testing notes

## Credits & budget
News photos are freely licensed; see `ASSET_CREDITS.md`. Budget: ₹0 — open-source dependencies only, no paid services.
