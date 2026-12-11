# Sign-in

The page the intro dives into (and the static fallback opens): a centred sign-in on a quiet starfield — logo, letter-spaced WORLD PULSE, the tagline **THE WORLD, IN EVERY PULSE**, an outlined card — on pure black with ivory (#F5F2E9) type. There is no theme switch. Email → code page (a short fade) → six-digit code → dashboard.

## Files
| File | Role |
|---|---|
| `components/auth/AuthPage.tsx` | `PageFrame` (starfield, logo, name, tagline, card slot), step/phase state, calls the auth client, opens the dashboard |
| `components/auth/BrandPanel.tsx` | `BrandHero` (logo, name, tagline above the card) and the small `BrandMark` used on the dashboard |
| `components/auth/Starfield.tsx` | Seeded dots and four-point sparkles behind the page; gentle twinkle (off with reduced motion) |
| `components/auth/EmailCard.tsx` | "Sign in" card: email field, Continue (validates; disabled while sending) |
| `components/auth/OtpCard.tsx` | "Verify code" card: masked address + Change, six boxes, resend countdown, Verify, Back to email entry |
| `lib/auth/format.ts` | `maskEmail`, `fillCode` (typing/paste into the boxes), `formatCountdown` — unit-tested |
| `lib/auth/session.ts` | Browser record of a finished sign-in (sessionStorage) used by the dashboard |
| `app/dashboard/page.tsx`, `components/dashboard/Dashboard.tsx` | Where a successful sign-in lands; redirects to `/` without one |

## Email → code
Continue validates the address and requests a code (button disabled, "Sending code…"; it cannot be submitted twice). The code card then replaces the sign-in card with a short fade and the first code box is focused. There is no rocket or page-turn animation (removed at the user's request).

## Auth behaviour
- `AuthClient` interface unchanged. Without `NEXT_PUBLIC_AUTH_API_URL` the **demo client** is used: no email is sent, a random code is generated per request and shown on screen, every step says "Demo mode". Codes expire after 5 minutes, lock after 5 wrong attempts, and are single-use; resend is available after 60 s.
- With `NEXT_PUBLIC_AUTH_API_URL` the FastAPI client is used (15 s request timeout → "Network error…" message; server `detail` messages are shown as-is).
- After a correct code the app stores `{email, mode}` in sessionStorage and opens `/dashboard`. In demo mode that record is the whole "session" and the dashboard says so; in live mode the backend's httpOnly cookie is the real session (server-side checks arrive with Phase B).
