# Development Status

_Last updated: 2026-12-10_

## Phase A — Cinematic intro + login

| # | Stage | Status |
|---|---|---|
| 1 | Scaffold Next.js + TypeScript + Tailwind | Done — build & lint pass |
| 2 | Logo vector trace + fidelity check | Done — trace approved by user (98.8% pixel overlap) |
| 2b | Logo SDF textures + L–S gap target | Done — verified crisp at ~30× magnification (offline shader emulation) |
| 3 | Spiral gallery with 49 approved news photos | Reworked — one open ribbon of curved cards climbing steeply around a wide axis (per user references), spins and drifts upward on its own, wraps seamlessly top/bottom |
| 4 | Scroll interaction | Done — wheel/touch/keys drive a virtual progress: camera flies into the spiral while it spins the opposite way; stopping early relaxes back slowly. Controller unit-tested; checked in browser |
| 5 | Hold on logo + dive into L–S gap | Done — scroll-driven (no autoplay): fly in → logo holds for a stretch of scroll (25% of screen, camera inside the spiral) → dive into the L–S gap → login. Only scrolling up drives it (scrolling down does nothing); the login stays once reached |
| 6 | Login + OTP demo states | Done — email → sending → code → verifying → success/error, labelled "Demo mode — no email is sent", random per-request demo code shown on screen; `AuthClient` interface with `DemoAuthClient` and `FastApiAuthClient` (used when `NEXT_PUBLIC_AUTH_API_URL` is set) |
| 7 | Responsive tiers, reduced motion, skip link | Done — phone/desktop framing and texture tiers; Skip intro link; reduced motion or no WebGL → static fallback (logo on black, fade to login); `?static` forces it for testing |
| 8 | Testing pass + documentation | Done — 27 unit tests; manual checklist in `docs/testing.md` run in the browser at desktop and phone sizes; README updated |

## Pending decisions / inputs
- Login page final reference — storyboard panel 06 used for now.

## How to inspect
- `http://localhost:3000/?debug` — red crosshair on the L–S gap target and a stage/progress readout (top left).
- `http://localhost:3000/?static` — the reduced-motion / no-WebGL fallback.

## Known limitations
- Scroll feel was tested with synthetic wheel events; real trackpad/touch smoothness needs a human check.
- The intro no longer scrolls the page; it reads wheel/touch/arrow keys. The login is an overlay on the same page (no separate /login route yet).
- Faint ripple along logo edges at extreme magnification, from 8-bit SDF precision. Hidden by depth blur in the final zoom stage.
- The SDF textures now carry two channels (precise + wide-range) so large blur stays smooth; `pulse-sdf.png` is ~1.1 MB.
