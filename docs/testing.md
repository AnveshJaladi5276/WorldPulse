# Testing — Phase A

## Automated
```bash
npm run typecheck && npm run lint && npm test && npm run build
```
Unit tests (Vitest, `lib/**/*.test.ts`) cover the pure logic:
- **Timeline** (`pose`): stage order (approach → hold → dive → login), every channel monotonic in scroll progress , no jumps.
- **Sign-in**: email masking, code-box typing/paste, countdown format, demo client (random single-use code, expiry, attempt lock), live client network/server errors.
- **Rocket page turn** at desktop/tablet/phone sizes: starts with the whole sign-in page in place and the rocket outside the bottom-left corner; the rocket flies bottom-left → top-right along the diagonal and holds the page corner; the fold only moves forward and steadily reveals more of the code page; the flap always lies on the still-flat side; ends with the page fully turned and the code page fully revealed; no frame-to-frame jumps.
- **Scroll direction**: scrolling down does nothing; scrolling up advances and is tracked in `scrollRate`.
- **Scroll controller**: eases toward input, relaxes slowly back to the start when scrolling stops early, completes at the end, scrolling back un-completes, skip/reset.
- **Framing** (`introFit`) for 16:9, 16:10, 4:3 and phone: camera ends inside the spiral, logo covers 25% of the screen at the hold, spiral runs past the top and bottom, logo grows steadily on screen.
- **Helix layout**: deterministic, whole turns, seamless top↔bottom wrap.
- **Logo area solver** and frame-rate-independent damping.

## Manual checklist (browser)
Run `npm run dev`, open http://localhost:3000 (add `?debug` for the stage readout and gap crosshair).

| # | Check | Expected |
|---|---|---|
| 1 | Load, don't touch | Spiral turns and drifts upward endlessly; no seam at top/bottom; "Scroll up to enter" hint |
| 2 | Scroll the other way (downward gesture) | Nothing happens |
| 3 | Scroll up a little, stop | Camera moves in, photos move up, spiral turns the other way; after ~0.5 s it drifts slowly back out |
| 4 | Keep scrolling up | Camera passes inside the spiral; logo holds; then dives into the L–S gap (crosshair stays in the gap); login fades in |
| 5 | On the login, scroll either way | Login stays (the intro does not reverse) |
| 6 | Sign-in: invalid email | Inline error, no rocket |
| 7 | Valid email → Continue | Button disabled ("Sending code…"); line-art rocket emerges bottom-left, grabs the corner and turns the sign-in page over diagonally (dark folded flap, glow trail); the code page appears underneath with the same logo/tagline in place; rocket exits top-right; first box focused |
| 8 | Code boxes | Digits only, auto-advance, Backspace goes back, pasting a full code fills all six; Verify disabled until 6 digits |
| 9 | Wrong code | "That code is not correct" |
| 10 | Change / Back to email entry | Returns to the email step, address kept; Continue turns the page again |
| 11 | Wait 60 s → Resend code | New demo code, countdown restarts, old code rejected |
| 12 | Correct code | Opens /dashboard (address + "Demo sign-in"); Sign out → /; /dashboard without a sign-in → / |
| 13 | Branding | Black page, no theme switch, tagline "THE WORLD, IN EVERY PULSE" on the sign-in and code pages |
| 14 | Tab from page load | First stop is "Skip intro" → sign-in with the email field focused |
| 15 | `/?static` (or OS reduced motion) | Logo on black + Enter → sign-in; with reduced motion the code card fades in (no page turn) |
| 16 | Phone (375×812) / tablet (820×1180) | Stacked layout, no horizontal scroll, carried card fits the screen, lands in place |
| 17 | Console | No errors |

## Last run
2026-12-11 — sign-in & rocket transition: 58 unit tests pass; checks 6–17 run as an automated headless-Chrome script (26/26, and 26/26 again with reduced motion); flight frames reviewed at 1440×900 (light + dark), 820×1180 and 375×812; intro → sign-in checked. Earlier intro checks 1–5 from 2026-12-10. Real trackpad/touch feel still needs a human check.
