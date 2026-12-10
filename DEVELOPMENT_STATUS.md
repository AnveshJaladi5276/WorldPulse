# Development Status

_Last updated: 2026-12-10_

## Phase A — Cinematic intro + login

| # | Stage | Status |
|---|---|---|
| 1 | Scaffold Next.js + TypeScript + Tailwind | Done — build & lint pass |
| 2 | Logo vector trace + fidelity check | Done — trace approved by user (98.8% pixel overlap) |
| 2b | Logo SDF textures + L–S gap target | Done — verified crisp at ~30× magnification (offline shader emulation) |
| 3 | Spiral gallery with 49 approved news photos | Done — static composition matches storyboard panel 01; layout unit-tested |
| 4 | Scroll timeline: ascend, exit, 25% logo milestone | Done — 800vh scroll track, damped and reversible; timeline + 25% solver unit-tested; checked down and up in browser at 1440×900 and 375×812 |
| 5 | Cinematic zoom + L–S gap targeting | Done — perspective camera dolly + FOV widen + slight roll, aim slides onto the L–S gap, depth blur on strokes; `?debug` shows a crosshair on the target and a stage readout |
| 6 | Login overlay + OTP demo states | Pending |
| 7 | Responsive tiers, reduced motion, skip link | Pending |
| 8 | Testing pass + documentation | Pending |

## Pending decisions / inputs
- Login page final reference — storyboard panel 06 used for now.

## How to inspect
- `http://localhost:3000/?debug` — red crosshair on the L–S gap target and a stage/progress readout (top left).

## Known limitations
- Faint ripple along logo edges at extreme magnification, from 8-bit SDF precision. Hidden by depth blur in the final zoom stage.
- The SDF textures now carry two channels (precise + wide-range) so large blur stays smooth; `pulse-sdf.png` is ~1.1 MB.
- Login UI does not exist yet: at the end of the scroll the screen is the black L–S gap with blurred strokes, ready for stage 6.
