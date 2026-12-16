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
| `lib/auth/fastApiClient.ts` | Browser client: `/api/auth/otp/request`, `/api/auth/otp/verify`, `/api/auth/logout`; turns server and network failures into messages |
| `lib/auth/serverSession.ts` | Server-side: reads the `wp_session` cookie and asks the API's `/auth/me` whether it is a live session |
| `app/dashboard/page.tsx`, `components/dashboard/Dashboard.tsx` | Rendered only after the server-side session check; otherwise redirects to `/`. Sign out revokes the session on the server |
| `backend/` | FastAPI service: generates, hashes, emails and checks codes; users and sessions in PostgreSQL (see `backend/README.md`) |

## Email → code
Continue validates the address and requests a code (button disabled, "Sending code…"; it cannot be submitted twice). The code card then replaces the sign-in card with a short fade and the first code box is focused. There is no rocket or page-turn animation (removed at the user's request).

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
