# WORLD PULSE

**The World, In Every Pulse.** — a global news intelligence platform.

This repository currently contains **Phase A**: the cinematic intro and the login screen. See `DEVELOPMENT_STATUS.md` for exactly what is done and tested.

## What you see
1. An endless spiral of news photos turning around the PULSE logo, drifting on its own.
2. Scroll (mouse wheel, trackpad, touch swipe, or ↓ / PageDown / Space):
   - the camera flies into the spiral toward the logo — scrolling down or up both move forward; the photos move with your scroll (down → down, up → up) and the spiral turns the other way;
   - the logo holds on screen for a stretch of scrolling;
   - the camera dives into the gap between the **L** and the **S**;
   - the login appears out of that black.
3. Scrolling up works the same way: the photos move up while the camera flies in to the logo and on into the login. Stop part-way and it slowly drifts back to the start. "Replay intro" on the login starts over.
4. Login: email → one-time code. **Demo mode** — no email is sent; the code is shown on screen.

Visitors who prefer reduced motion, or whose browser has no WebGL, get a calm static version: the logo on black, then a fade to the same login.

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
| `/?static` | The reduced-motion / no-WebGL fallback on any device |

## Commands
| Command | Purpose |
|---|---|
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (Vitest) |
| `npm run assets:logo` | Re-generate the traced logo + SDF textures from `assets-source/logo/` |

## Login backend
The UI talks to an `AuthClient` interface (`lib/auth/client.ts`).
- Default: `DemoAuthClient` — frontend only, sends nothing, generates a random code per request and shows it on screen.
- Set `NEXT_PUBLIC_AUTH_API_URL` to switch to `FastApiAuthClient` (Phase B), which calls `POST /auth/otp/request` and `POST /auth/otp/verify`. No secrets live in the browser or in Git.

## Folders
- `app/` — Next.js App Router entry
- `components/intro/` — 3D scene, spiral, logo, static fallback; `components/auth/` — login
- `lib/intro/` — pure, unit-tested logic (timeline, scroll controller, framing, layout, shaders)
- `lib/auth/` — auth clients
- `assets-source/` — untouched source artwork (logo, storyboard)
- `public/assets/` — web-ready assets (logo textures, news photos)
- `scripts/` — build-time asset scripts (not shipped to the browser)
- `docs/` — architecture and testing notes

## Credits & budget
News photos are freely licensed; see `ASSET_CREDITS.md`. Budget: ₹0 — open-source dependencies only, no paid services.
