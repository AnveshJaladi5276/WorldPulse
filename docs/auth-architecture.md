# Sign-in & rocket transition

The page the intro dives into (and the static fallback opens): a centred sign-in on a quiet starfield — logo, letter-spaced WORLD PULSE, the tagline *A Global News Platform for a Changing World*, an outlined card — in pure black (Dark), warm ivory (Light) or following the system (Auto). Email → **the rocket carries the code page in** → six-digit code → dashboard.

## Files
| File | Role |
|---|---|
| `components/auth/AuthPage.tsx` | Page layout (brand column · divider · sign-in column), step/phase state, calls the auth client, launches the rocket, opens the dashboard |
| `components/auth/BrandPanel.tsx` | `BrandHero` (logo, name, tagline above the card) and the small `BrandMark` used on the dashboard |
| `components/auth/Starfield.tsx` | Seeded dots and four-point sparkles behind the page; gentle twinkle (off with reduced motion), faint in Light |
| `components/auth/EmailCard.tsx` | "Sign in" card: email field, Continue (validates; disabled while sending) |
| `components/auth/OtpCard.tsx` | "Verify code" card: masked address + Change, six boxes, resend countdown, Verify, Back to email entry |
| `components/auth/RocketTransition.tsx` | The transition: rocket, flames, motion-blur echoes, smoke, light streak; drives the real OTP card and the leaving sign-in card |
| `components/auth/Rocket.tsx` | The rocket drawing (SVG, white body, charcoal fins, porthole, flickering flames) |
| `lib/auth/rocketFlight.ts` | Pure choreography `flightFrame(time, geometry)` — unit-tested |
| `lib/auth/format.ts` | `maskEmail`, `fillCode` (typing/paste into the boxes), `formatCountdown` — unit-tested |
| `lib/auth/session.ts` | Browser record of a finished sign-in (sessionStorage) used by the dashboard |
| `components/theme/ThemeSelector.tsx`, `lib/theme/theme.ts` | Auto / Light / Dark, saved in localStorage, applied before first paint |
| `app/dashboard/page.tsx`, `components/dashboard/Dashboard.tsx` | Where a successful sign-in lands; redirects to `/` without one |

## The rocket transition (≈ 2 s)
All motion comes from one pure function of time, `flightFrame(t, {w, h, target})`, so it is deterministic, testable and identical at every screen size (scaled to the viewport):

1. **Launch** — Continue validates the email and requests a code (button disabled, "Sending code…"). On success the rocket appears beyond the bottom-left corner and accelerates from rest along a gentle arc to beyond the top-right, rotated along its direction of travel, flames flickering, two faint trailing copies for motion blur, a soft smoke trail behind it.
2. **Carrying** — the real OTP card starts off-screen, is pulled up behind the rocket, tilted (perspective), leaning with the climb and at ~50–80 % size, linked to the engine by a warm light streak with a warm glow around it. The sign-in card lifts away, blurs and fades; the brand column dims.
3. **Landing** — from ~0.7 s the card breaks away (smootherstep — no jolt), straightens, grows to full size and settles exactly into its layout place while the rocket flies off. Streak and glow fade; the brand column returns; smoke dissipates over the next second.
4. **Interactive** — at 2 s the card's inline styles are cleared, it stops being `inert`, and focus goes to the first code box.

Implementation notes:
- The card that flies in **is** the interactive card (no swap at the end); it is animated with transforms relative to its measured final rectangle.
- Smoke is a canvas *behind* the page content (so text and the panel stay readable); rocket and streak are an overlay in front.
- Page scrolling is blocked during the flight; on phones the card's slot is scrolled into view before launch. A resize mid-flight finishes the flight immediately.
- Reduced motion: no rocket — the code card simply fades in.
- Dev aid: `?flightAt=<ms>` (not in production builds) draws the flight at that moment and holds it.

## Auth behaviour
- `AuthClient` interface unchanged. Without `NEXT_PUBLIC_AUTH_API_URL` the **demo client** is used: no email is sent, a random code is generated per request and shown on screen, every step says "Demo mode". Codes expire after 5 minutes, lock after 5 wrong attempts, and are single-use; resend is available after 60 s.
- With `NEXT_PUBLIC_AUTH_API_URL` the FastAPI client is used (15 s request timeout → "Network error…" message; server `detail` messages are shown as-is).
- After a correct code the app stores `{email, mode}` in sessionStorage and opens `/dashboard`. In demo mode that record is the whole "session" and the dashboard says so; in live mode the backend's httpOnly cookie is the real session (server-side checks arrive with Phase B).
