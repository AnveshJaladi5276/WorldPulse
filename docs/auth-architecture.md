# Sign-in

The page the intro dives into (and the static fallback opens): a centred sign-in on a quiet starfield — logo, letter-spaced WORLD PULSE, the tagline **THE WORLD, IN EVERY PULSE**, an outlined card — on pure black with ivory (#F5F2E9) type. There is no theme switch. Email → code page (a short fade) → six-digit code → a black hole swallows the page and the journey flies through the Milky Way to the dashboard's Earth.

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
Continue validates the address and requests a code (button disabled, "Sending code…"; it cannot be submitted twice). The code card then replaces the sign-in card with a short fade and the first code box is focused. There is no animation on this step; the journey plays after the code is verified (below).

## Code verified → black hole → Milky Way → Earth → dashboard (2026-12-16)
After the server accepts the code, the code page shows "Verified — opening your dashboard…" and the browser opens `/dashboard`. The dashboard opens under an exact copy of that verified code page, then a journey of about 8 s plays (it replaced the rocket page turn):

1. **Black hole (0–2.6 s).** A black hole grows in the middle of the page. Light is traced through its geometry (Schwarzschild photon paths), so the page is lensed into an Einstein ring around a black shadow, and the accretion disc is hotter inside and brighter on the side spinning towards the camera (Doppler beaming). The page and its stars spiral in and vanish.
2. **Collapse (2.5–3.1 s).** The black hole and its glowing disc shrink to a point and wink out with a small flash. No camera turn: the Milky Way fades in straight ahead, where the hole was (2.95–3.7 s).
3. **Milky Way (3.3–5.35 s).** About 230 000 stars (80 000 on phones): a warm bar and bulge, two major and two minor spiral arms with clumps and feathers, young blue stars, pink star-forming regions, thin dust lanes. The camera dives on a log scale to the Sun, about halfway out on a minor arm, with nearby stars streaking past.
4. **Sun's glare (5.05–5.7 s)** covers the switch to the solar system.
5. **Solar system (5.35–6.75 s).** The Sun with boiling granulation and a corona, the planets (Saturn with rings and the Cassini division) and their orbits. The camera flies to Earth, which uses the dashboard's own shaders and textures.
6. **Landing (6.75–8.35 s).** The journey's Earth stops exactly where the dashboard globe starts: same lens, sun, tilt, spin and place on screen, at 12× its resting distance. The journey fades out over the real globe, which glides in to its normal place. Then the header, title and search fade in.

How it is built:
- `components/auth/CosmicArrival.tsx` (on `/dashboard`) draws the copy of the code page, takes a picture of it (`lib/auth/rasterize.ts`, a small DOM painter), and starts the journey.
  - It hides the dashboard's text (`html[data-arrival]`) until Earth has landed.
  - A click, tap or key press skips straight to the dashboard.
- `components/auth/journey/runJourney.ts` and `shaders.ts` render the journey in their own WebGL canvas: everything in linear light into a half-float target, then one final pass that bends it around the black hole, adds the glare and writes sRGB.
- `lib/auth/journey.ts` holds the timeline: a pure function of time, with tests.
- `lib/auth/galaxy.ts` builds the Milky Way, with tests.
- `lib/pulse/globe/view.ts` holds the dashboard globe's framing, shared by both sides.
- `lib/pulse/globe/arrivalLink.ts` connects the journey and the dashboard globe:
  - The journey sets the globe's distance.
  - The globe reports when it is on screen and how far it has spun.
  - If the globe isn't ready yet, the journey slows near the end (for at most a few seconds).
- The 3D code is fetched while the code is being typed, so the journey starts at once after verifying.
- `lib/auth/arrivalHandoff.ts` passes the hand-off from the sign-in page to the dashboard. It is cleared once the journey has played and ignored after 60 s.
  - In memory it holds the email and the digits, which covers the normal in-app navigation. The code is already used up.
  - The tab's sessionStorage holds only the email, the resend time and the verification time, never the code. This covers a full page load to `/dashboard`; the copied boxes then show dots.
- So the journey plays only right after a sign-in in that tab: never on a reload or a direct visit to `/dashboard`, never with reduced motion and never without WebGL.
- In development:
  - `/dashboard?journeyAt=<seconds>` holds one moment.
  - Adding `&debug` exposes `window.__journey.seek(t)`.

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
