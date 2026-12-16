# Sign-in

The page the intro dives into (and the static fallback opens): a centred sign-in on a quiet starfield — logo, letter-spaced WORLD PULSE, the tagline **THE WORLD, IN EVERY PULSE**, an outlined card — on pure black with ivory (#F5F2E9) type. There is no theme switch. Email → code page (a short fade) → six-digit code → the rocket turns the page to the dashboard.

## Files
| File | Role |
|---|---|
| `components/auth/AuthPage.tsx` | `PageFrame` (starfield, logo, name, tagline, card slot), step/phase state, calls the auth client, opens the dashboard |
| `components/auth/BrandPanel.tsx` | `BrandHero` (logo, name, tagline above the card) and the small `BrandMark` used on the dashboard |
| `components/auth/Starfield.tsx`, `lib/auth/sky.ts` | A night sky on one canvas behind the page. It slowly turns around a pole above the screen (one turn per 30 min, a few pixels per second), so stars rise in on one side and set on the other. Many faint stars, few bright ones, colours from blue-white to orange, a faint Milky Way band, soft glints on the brightest. Stars flicker irregularly, more for bright stars and lower on the screen. Shooting stars at random every ~0.6–2.6 s (sometimes two together, occasionally a bright fireball). The layout is seeded from the screen size and the sky angle comes from the clock, so the dashboard's copy of the code page shows the same sky. With reduced motion it draws one still sky |
| `components/auth/EmailCard.tsx` | "Sign in" card: email field, Continue (validates; disabled while sending) |
| `components/auth/OtpCard.tsx` | "Verify code" card: masked address + Change, six boxes, resend countdown, Verify, Back to email entry |
| `lib/auth/format.ts` | `maskEmail`, `fillCode` (typing/paste into the boxes), `formatCountdown` — unit-tested |
| `lib/auth/fastApiClient.ts` | Browser client: `/api/auth/otp/request`, `/api/auth/otp/verify`, `/api/auth/logout`; turns server and network failures into messages |
| `lib/auth/serverSession.ts` | Server-side: reads the `wp_session` cookie and asks the API's `/auth/me` whether it is a live session |
| `app/dashboard/page.tsx`, `components/dashboard/Dashboard.tsx` | Rendered only after the server-side session check; otherwise redirects to `/`. Sign out revokes the session on the server |
| `backend/` | FastAPI service: generates, hashes, emails and checks codes; users and sessions in PostgreSQL (see `backend/README.md`) |

## Email → code
Continue validates the address and requests a code (button disabled, "Sending code…"; it cannot be submitted twice). The code card then replaces the sign-in card with a short fade and the first code box is focused. There is no animation on this step; the rocket plays after the code is verified (below).

## Code verified → rocket → dashboard (2026-12-16)
After the server accepts the code, the code page shows "Verified — opening your dashboard…" and the browser opens `/dashboard`. The dashboard opens under an exact copy of that verified code page. The line-art rocket grabs its bottom-left corner and turns the page away diagonally (about 2.2 s), revealing the dashboard.

- `components/auth/RocketArrival.tsx` (on `/dashboard`) draws the copy and runs `PageTurnTransition.tsx`, using the page-turn geometry in `lib/auth/pageTurn.ts` and `RocketIcon.tsx`. All of these are restored from commit `415057b`.
- `lib/auth/rocketHandoff.ts` passes the hand-off from the sign-in page to the dashboard, and it is cleared once the turn has played and ignored after 60 s.
  - In memory it holds the email and the digits, which covers the normal in-app navigation. The code is already used up.
  - The tab's sessionStorage holds only the email, the resend time and the verification time, never the code. This covers a full page load to `/dashboard`, for example after the dev server restarted; the copied boxes then show dots.
- So the rocket plays only right after a sign-in in that tab: never on a reload or a direct visit to `/dashboard`, and never with reduced motion.
- Scrolling is held during the turn. In development, `?flightAt=<ms>` freezes the turn at that moment.

## Auth behaviour
- **Request:** Continue → `POST /api/auth/otp/request`. The server creates a 6-digit code, stores only its keyed hash (5-minute expiry), and emails it through Brevo. The code page opens **only after the server confirms the email was accepted**. If sending fails, the email step shows "We couldn't send the verification email right now. Please try again." and the user can retry at once.
- **Supabase mode (current, `WP_AUTH_PROVIDER=supabase`):** the API asks Supabase Auth to email the code through the SMTP set in the Supabase dashboard, and checks the code with Supabase. Its own limits, responses and session cookie are unchanged, so these pages didn't change. See `backend/README.md`.
- **Verify:** `POST /api/auth/otp/verify`. The server checks the code, expiry, single use, that it is the latest code for that email, and the attempt count. On success it marks the code used, creates the user on first sign-in, and sets an httpOnly `wp_session` cookie. The browser then opens `/dashboard`.
- **Dashboard:** the page is rendered on the server only after `/auth/me` confirms the cookie's session. Without one it redirects to `/`. Nothing in browser storage counts as signed in.
- **Resend:** available after 60 s. It sends a new code and the old one stops working.
- **Limits:**
  - 5 wrong tries per code.
  - 15 wrong tries per email per hour.
  - 5 codes per email per hour.
  - 280 codes per day site-wide.
- **Messages:** errors come from the server as plain text — invalid email, could not send, expired, wrong code (with tries left), too many attempts, wait N s. A dropped connection shows "Network error…".
- **No demo mode:** codes are never shown on screen and never returned by the API. Automated tests use a development-only outbox folder or a fake mailer instead.
