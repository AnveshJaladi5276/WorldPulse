# Development Status

_Last updated: 2026-12-10_

## Phase A — Cinematic intro + login

| # | Stage | Status |
|---|---|---|
| 1 | Scaffold Next.js + TypeScript + Tailwind | Done — build & lint pass |
| 2 | Logo vector trace + fidelity check | Done — trace approved by user (98.8% pixel overlap) |
| 2b | Logo SDF textures + L–S gap target | Done — verified crisp at ~30× magnification (offline shader emulation) |
| 3 | Spiral gallery layout (placeholder slots) | Pending |
| 4 | Scroll timeline: ascend, exit, 25% logo milestone | Pending |
| 5 | Cinematic zoom + L–S gap targeting | Pending (target point located; not yet in WebGL) |
| 6 | Login overlay + OTP demo states | Pending |
| 7 | Responsive tiers, reduced motion, skip link | Pending |
| 8 | Testing pass + documentation | Pending |

## Pending decisions / inputs
- News image list (Wikimedia Commons, free licenses only) — candidate review page in progress; nothing downloaded until approved.
- Login page final reference — storyboard panel 06 used for now.

## Known limitations
- Faint ripple along logo edges at extreme magnification, from 8-bit SDF precision. Hidden by depth blur in the final zoom stage; can be removed later with a 16-bit or larger gap tile if needed.
