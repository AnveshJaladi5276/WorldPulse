# WORLD PULSE — Testing and Verification

## 1. Latest verified run (rerun for this audit, 2026-12-16 ≈07:13 IST, code at `f0ec24f`)
| Check | Command | Result |
|---|---|---|
| Backend tests | `cd backend; .venv\Scripts\python -m pytest` | **42 passed** (25 auth + 17 news), 1 warning, 15.8 s |
| Frontend unit tests | `npm test` (Vitest) | **138 passed** in 7 files |
| Typecheck | `npm run typecheck` | Pass |
| Lint | `npm run lint` | Pass (no warnings) |
| Production build | `npm run build` | Pass. Routes: `/` static, `/dashboard` dynamic, `/preview/dashboard` static, `/_not-found` |
| Preview route in production | Built HTML of `/preview/dashboard` inspected | Contains "This page could not be found" (`true`). Checked in the build output only; `next start` was not run for this audit |

**Frontend tests by file**

| File | Tests | Covers |
|---|---|---|
| `lib/intro/timeline.test.ts` | 24 | Stage order, monotonic channels, no jumps, the scroll controller (easing, relaxing back, completion, direction, skip/reset), the 25% framing for several screen shapes, damping |
| `lib/intro/spiralLayout.test.ts` | 5 | Determinism, whole turns, seamless wrap |
| `lib/auth/auth.test.ts` | 15 | Email masking, code-box typing and paste, countdown, API client errors (network, delivery failure, backend down, cooldown, validation), sign-out |
| `lib/pulse/globe/spin.test.ts` | 6 | Rotation direction and speed, drag pause, eased resume, reduced motion, stall safety, globe fit |
| `lib/pulse/pulse.test.ts` | 14 | Fuzzy dates, query/sort/search/filters, suggestions, related, on-this-day, snapshot, streak rules |
| `lib/pulse/data/demoData.test.ts` | 73 | Dataset integrity (ids, references, timelines, coverage, per-record checks) |
| `lib/pulse/data/seed.test.ts` | 1 | `curated.json` matches the TypeScript data |

**Backend tests** (pytest, real PostgreSQL database `world_pulse_test`, fake mailer)
- **`test_auth.py`** (25)
  - Codes: emailed to the exact address and never returned; stored only as a hash with a 5-min expiry; random.
  - Invalid email rejected.
  - Delivery failure: reported, the code is unusable, and it doesn't count toward limits.
  - Unconfigured email fails honestly.
  - Limits: resend cooldown with the old code invalidated; per-email, per-network and daily caps; forged `X-Forwarded-For` ignored.
  - Sign-in: httpOnly cookie; no code reuse; wrong-code countdown and lock; brute-force guard across codes; expiry; a code for another email doesn't work; malformed codes.
  - Sessions: `/auth/me`; logout revokes; expired sessions refused.
  - Email content; Brevo request shape and failure.
  - Production settings guard.
- **`test_news.py`** (17)
  - Seed: idempotent and complete.
  - Read API: taxonomy; story shape matches the frontend; search, filters and sort; events.
  - Ingestion:
    - requires the token;
    - creates, cleans and is idempotent;
    - rejects bad items individually;
    - trims long snippets;
    - URL and text helpers;
    - never touches curated rows.
  - My Pulse:
    - `/me` requires sign-in;
    - bookmarks, follows and preferences;
    - a reading counts only after real time;
    - readings are private;
    - stale readings can't complete;
    - streak maths.

## 2. HTTP route checks (rerun for this audit, dev servers on 3000 and 8000)
| Request | Status | Meaning |
|---|---|---|
| `GET /` | 200 | Intro |
| `GET /?static` | 200 | Fallback |
| `GET /dashboard` (no cookie) | 307 → `/` | Sign-in required |
| `GET /preview/dashboard` | 200 | Dev server only |
| `GET /api/news/status` | 200 | `{"curated":70,"ingested":0,…}` |
| `GET /api/me/pulse` (no cookie) | 401 | |
| `GET /api/auth/me` (no cookie) | 401 | |
| `GET /api/ingest/runs` | 404 | Ingestion is not exposed through the website |
| `GET :8000/health` | 200 | `{"status":"ok"}` |
| `POST :8000/ingest/articles` with a wrong token | 401 | "Invalid ingestion token." |
| `GET :8000/news/articles?sort=bad` | 422 | Validation |

## 3. Earlier verification (from development; not rerun today)
| Date | What | Result (as recorded) |
|---|---|---|
| 2026-12-10 | Intro manual checklist 1–5 (`docs/testing.md`): idle spiral, downward scroll ignored, partial scroll relaxes back, full dive, login stays | Passed in the browser with synthetic wheel events |
| 2026-12-11 | Sign-in checklist 6–17, scripted in headless Chrome | 26/26 |
| 2026-12-11 | Real sign-in end to end against the API and database with the local outbox: request, email to the right address, no code in the page or responses, cooldown, wrong code, correct code → dashboard, httpOnly cookie, no reuse, reload, sign out, dashboard closed again | 20/20 |
| 2026-12-11 | API running with no Brevo key: error shown, no code page, retry allowed | 4/4 |
| 2026-12-16 (C1) | Globe in headless Chrome: rotation, drag pause and resume, zoom, phone textures, no-WebGL image | Passed |
| 2026-12-16 (C2) | All views at 375, 768/820 and 1440 px: overflow fixes, mobile menu, reader, search | Passed after fixes |
| 2026-12-16 (C3) | Browser: sign-in (outbox) → `/dashboard` shows the email → saving a story persists on the server, and `localStorage['wp-pulse-v1']` is null | Passed |
| 2026-12-16 (C3) | curl against the real API: completing a reading early is refused ("Not read long enough"); three 11-second reads → streak current 1, readToday 3 | Passed |
| 2026-12-16 (C2) | Source links: 77 URLs requested; 72 returned 200; the 5 failures were fixed or removed | As recorded |

## 4. Not tested / gaps
- **Real Brevo email** to a real inbox: never sent; there's no key.
- **Real n8n workflow** calling `/ingest/articles`: none exists.
- **The ingested-story UI** (Breaking News list, publisher and time in the reader, "live sources" label): covered by API tests only, never seen in a browser.
- **No automated browser test suite is committed.** The headless-Chrome runs were ad-hoc scripts and aren't in the repository, so they can't be rerun with one command.
- **No component tests** for React views. Unit tests cover the `lib/` logic only.
- **Physical devices** and real trackpad/touch feel of the intro and globe.
- **Accessibility audit** (screen reader, full WCAG pass): not done. Basic keyboard flow (Skip intro, focus management in the reader) was checked.
- **Performance profiling** (frame time, memory, bundle size): not measured systematically.
- **Load or concurrency testing** of the API, including the streak race described in FEATURE_INVENTORY.md.
- **Security review or penetration test** beyond the unit tests.
- **`next start`** production server run for this audit.
- **No CI**: there is no `.github/` workflow, so tests run only locally.

## 5. How to rerun everything
```powershell
npm run typecheck
npm run lint
npm test
npm run build
cd backend; .venv\Scripts\python -m pytest
```
The backend tests need PostgreSQL running with the `world_pulse_test` database. They never send email.
