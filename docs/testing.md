# Testing — Phase A

## Automated
```bash
npm run typecheck && npm run lint && npm test && npm run build
```
Unit tests (Vitest, `lib/**/*.test.ts`) cover the pure logic:
- **Timeline** (`pose`): stage order (approach → hold → dive → login), every channel monotonic in scroll progress , no jumps.
- **Sign-in (frontend)**: email masking, code-box typing/paste, countdown format, API client (own `/api` path with cookies, delivery failure, backend down, cooldown and validation messages, network errors, sign out).
- **Sign-in API (backend, pytest against PostgreSQL `world_pulse_test`)**: `cd backend; .venv\Scripts\python -m pytest`. Covers random codes stored only as hashes with a 5-minute expiry; codes never in responses; delivery failure → 502 with immediate retry; resend cooldown and old-code invalidation; per-email, per-address and daily limits; forged `X-Forwarded-For` ignored; single use; wrong-code countdown and lock; brute-force guard across codes; expiry; malformed codes; httpOnly session cookie, `/auth/me`, logout revocation, expired sessions; email subject and text; Brevo request format and failures; production settings guard.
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
| 6 | Sign-in: invalid email | Inline error |
| 7 | Valid email → Continue | Button disabled ("Sending code…"); code page fades in with the same logo/tagline; first box focused |
| 8 | Code boxes | Digits only, auto-advance, Backspace goes back, pasting a full code fills all six; Verify disabled until 6 digits |
| 9 | Wrong code | "That code is not correct" |
| 10 | Change / Back to email entry | Returns to the email step, address kept; Continue opens a fresh code page |
| 11 | Wait 60 s → Resend code | A new email arrives, countdown restarts, old code rejected |
| 12 | Correct code | Opens /dashboard (server-verified address); reload keeps it; Sign out → /; /dashboard without a session → / |
| 12b | API stopped, or Brevo not configured | Email step shows "We couldn't send the verification email right now. Please try again."; no code page |
| 13 | Branding | Black page, no theme switch, tagline "THE WORLD, IN EVERY PULSE" on the sign-in and code pages |
| 14 | Tab from page load | First stop is "Skip intro" → sign-in with the email field focused |
| 15 | `/?static` (or OS reduced motion) | Logo on black + Enter → sign-in |
| 16 | Phone (375×812) / tablet (820×1180) | Stacked layout, no horizontal scroll, carried card fits the screen, lands in place |
| 17 | Console | No errors |

## Last run
2026-12-11 — real email sign-in: 44 frontend unit tests, 24 backend tests (PostgreSQL), lint, typecheck, build pass. Headless-Chrome end-to-end against the real API and database with the local outbox: 20/20 (request, email to the right address, no code on the page or in responses, cooldown, wrong code, correct code → dashboard, httpOnly cookie, no reuse, reload, sign out, dashboard closed again). Delivery-failure run against the API with no Brevo key: error shown, no code page, retry allowed (4/4). **Not yet run: a real Brevo send to a real inbox** (needs the user's key).
2026-12-11 — rocket page turn removed: 42 unit tests pass; checks 6–17 run as an automated headless-Chrome script (26/26). Earlier intro checks 1–5 from 2026-12-10. Real trackpad/touch feel still needs a human check.
