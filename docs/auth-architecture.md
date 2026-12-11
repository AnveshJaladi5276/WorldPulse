# Sign-in & rocket page turn

The page the intro dives into (and the static fallback opens): a centred sign-in on a quiet starfield — logo, letter-spaced WORLD PULSE, the tagline **THE WORLD, IN EVERY PULSE**, an outlined card — on pure black with ivory (#F5F2E9) type. There is no theme switch. Email → **a line-art rocket grabs the corner of the page and turns it over, revealing the code page underneath** → six-digit code → dashboard.

## Files
| File | Role |
|---|---|
| `components/auth/AuthPage.tsx` | `PageFrame` (starfield, logo, name, tagline, card slot — shared by both pages), step/phase state, calls the auth client, starts the page turn, opens the dashboard |
| `components/auth/BrandPanel.tsx` | `BrandHero` (logo, name, tagline above the card) and the small `BrandMark` used on the dashboard |
| `components/auth/Starfield.tsx` | Seeded dots and four-point sparkles behind the page; gentle twinkle (off with reduced motion) |
| `components/auth/EmailCard.tsx` | "Sign in" card: email field, Continue (validates; disabled while sending) |
| `components/auth/OtpCard.tsx` | "Verify code" card: masked address + Change, six boxes, resend countdown, Verify, Back to email entry |
| `components/auth/PageTurnTransition.tsx` | The transition: clips the sign-in sheet, draws the folded-back flap, its shadow and the glow trail, and moves the rocket — one rAF loop, no React renders per frame |
| `components/auth/RocketIcon.tsx` | The minimalist line-art rocket (custom inline SVG after the supplied reference: ivory strokes, no fills; exhaust strokes flicker) |
| `lib/auth/pageTurn.ts` | Pure page-turn geometry `turnFrame(time, {w, h})` — unit-tested |
| `lib/auth/format.ts` | `maskEmail`, `fillCode` (typing/paste into the boxes), `formatCountdown` — unit-tested |
| `lib/auth/session.ts` | Browser record of a finished sign-in (sessionStorage) used by the dashboard |
| `app/dashboard/page.tsx`, `components/dashboard/Dashboard.tsx` | Where a successful sign-in lands; redirects to `/` without one |

## The rocket page turn (≈ 2.2 s)
Two full pages are stacked: the **code page** in normal flow, and on top of it the **sign-in page** as a sheet (same `PageFrame`, so logo, tagline and card line up exactly). The rocket turns the sheet over like a page of paper. All geometry comes from one pure function, `turnFrame(t, {w, h})` in `lib/auth/pageTurn.ts`:

- Flight direction `u` = bottom-left → top-right of the viewport. The rocket holds the sheet's bottom-left corner `A` and pulls it along `u`.
- As with a real fold, the crease is perpendicular to `u` at distance `p` from `A`. Everything nearer `A` than the crease has been lifted: the sheet is clipped (CSS `clip-path`) to the still-flat part, so the code page shows through.
- The lifted part (the **flap**) is that region reflected over the crease, slightly foreshortened (factor 0.74 → 0.96) because it is lifted off the surface — it lies folded back over the still-flat page. Its tip is the original corner, where the rocket's exhaust base is attached.
- The flap is drawn as the back of the page: a dark paper gradient, bright where it bends at the crease, a faint ivory edge and rounded corners. A soft shadow falls on the code page just behind the crease. A restrained ivory glow trail runs behind the engine.

Timeline: Continue validates and requests a code ("Sending code…"). Then the rocket emerges from beyond the bottom-left corner, grabs it and pulls the page diagonally (a steady pull while on screen), reaches the top-right at ~1.3 s and leaves; the page finishes turning, the fold flattens and settles by 2.0 s, the trail fades, and at 2.2 s the sheet is removed and the first code box is focused. Speed is continuous (a speed-profile easing), so nothing jumps.

Implementation notes:
- The code page underneath is the real, interactive page (inert until the turn ends) — no swap at the end.
- Page scrolling is blocked during the turn; a resize finishes it immediately. Continue cannot launch twice.
- Reduced motion: no rocket, no turn — the code card fades in.
- Dev aid: `?flightAt=<ms>` (not in production builds) draws the turn at that moment and holds it.

## Auth behaviour
- `AuthClient` interface unchanged. Without `NEXT_PUBLIC_AUTH_API_URL` the **demo client** is used: no email is sent, a random code is generated per request and shown on screen, every step says "Demo mode". Codes expire after 5 minutes, lock after 5 wrong attempts, and are single-use; resend is available after 60 s.
- With `NEXT_PUBLIC_AUTH_API_URL` the FastAPI client is used (15 s request timeout → "Network error…" message; server `detail` messages are shown as-is).
- After a correct code the app stores `{email, mode}` in sessionStorage and opens `/dashboard`. In demo mode that record is the whole "session" and the dashboard says so; in live mode the backend's httpOnly cookie is the real session (server-side checks arrive with Phase B).
