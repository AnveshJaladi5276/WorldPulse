# Testing — Phase A

## Automated
```bash
npm run typecheck && npm run lint && npm test && npm run build
```
Unit tests (Vitest, `lib/**/*.test.ts`) cover the pure logic:
- **Timeline** (`pose`): stage order (approach → hold → dive → login), every channel monotonic in scroll progress , no jumps.
- **Both scroll directions** advance the intro equally; `scrollRate` keeps the sign.
- **Scroll controller**: eases toward input, relaxes slowly back to the start when scrolling stops early, completes at the end, scrolling back un-completes, skip/reset.
- **Framing** (`introFit`) for 16:9, 16:10, 4:3 and phone: camera ends inside the spiral, logo covers 25% of the screen at the hold, spiral runs past the top and bottom, logo grows steadily on screen.
- **Helix layout**: deterministic, whole turns, seamless top↔bottom wrap.
- **Logo area solver** and frame-rate-independent damping.

## Manual checklist (browser)
Run `npm run dev`, open http://localhost:3000 (add `?debug` for the stage readout and gap crosshair).

| # | Check | Expected |
|---|---|---|
| 1 | Load, don't touch | Spiral turns and drifts upward endlessly; no seam at top/bottom; "Scroll to enter" hint |
| 2 | Scroll down a little, stop | Camera moves in, photos move down, spiral turns the other way; after ~0.5 s it drifts slowly back out |
| 3 | Scroll up a little | Camera moves in the same way; photos move up |
| 4 | Keep scrolling | Camera passes inside the spiral; logo holds; then dives into the L–S gap (crosshair stays in the gap); login fades in |
| 5 | Reload, keep scrolling UP | Same fly-in, hold and dive into the login, with the loop moving upward; scrolling on the login does not reverse it |
| 6 | Login: invalid email | Inline error, focus stays in the field |
| 7 | Valid email → Send OTP | "Sending…" then code step; demo banner shows the code; "Resend in 30s" counts down |
| 8 | Wrong code | "That code is not correct" |
| 9 | Correct code | "You're signed in" (demo) |
| 10 | Tab from page load | First stop is "Skip intro" → jumps to the login with the email field focused |
| 11 | `/?static` (or OS reduced motion) | Logo on black + Enter; wheel/touch/Enter fades to the login; no 3D |
| 12 | Phone size (375×812) | Spiral fills the width; login fits without horizontal scrolling |
| 13 | Console | No errors |

## Last run
2026-12-10, in the built-in browser (desktop 1440×900 and phone 375×812 emulation): checks 1–13 passed. Scrolling was driven with synthetic wheel events; real trackpad and touch feel still need a human check.
