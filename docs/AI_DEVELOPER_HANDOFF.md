# WORLD PULSE — Handoff for the Next AI Developer

_Current to commit `f0ec24f` (2026-12-16), plus this documentation set. Read this page first, then the linked documents._

## 1. Vision in one paragraph
WORLD PULSE ("The World, In Every Pulse.") is a global news **intelligence** platform. It groups many publishers' reports around the real-world events they describe, while keeping every original article, publisher, date and link. It adds context (timelines, history, countries, related events) and always separates verified facts, reports and analysis. It is not an RSS reader, not a copy of publishers' articles, and not an AI that invents explanations. The master brief is `WORLD_PULSE_Complete_Project_Handoff.md`, kept outside the repository in the user's Downloads folder.

## 2. Critical rules (from the user and the brief; still in force)
**Process**
- **Wait for the user's go-ahead before each phase or stage.** Work in small steps, test each one, and report honestly.
- **Never claim a feature works until it has been run and tested.** Say clearly what was not verified.
- **Commit and push to `AnveshJaladi5276/WorldPulse` only when the user asks.** Commit messages end with `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>`.
- **Never overwrite or delete existing work without permission.** This includes unused files such as `components/dashboard/Dashboard.tsx`, and data such as the test accounts in the database.

**Budget and branding**
- **Budget ₹0.** No paid APIs, hosting, domains or billable services.
- **Logo.** Use the supplied PULSE logo exactly. Do not recreate it in CSS, replace it with a font, or redesign it.

**Secrets and security**
- **No secrets in Git, in the frontend, or in chat.** Secrets live only in `backend/.env`; the user pastes keys there themselves.
- **OTP.** Store only a keyed hash; never log a code or return it in a response; never pretend an email was sent.
- **Access.** The dashboard opens only after server-side session verification. `/preview/dashboard` must stay development-only and must never become a bypass.
- **Protected areas.** Don't modify the sign-in page, the OTP page, the auth APIs or email delivery unless asked.

**Data**
- **Automation.** n8n must not write to the database; it calls `POST /ingest/articles`. The frontend never connects to PostgreSQL.
- **Honest content.** Don't invent statistics, live alerts or citations. Label demo data. Don't scrape or republish article text; link to publishers. Articles and events are separate entities, and date precision is preserved.

**Phase order.** Phase D (n8n) is **built by the user**; the assistant explains and reviews. Don't build the collectors yourself.

**Next.js 16.** Its APIs differ from older versions. Read `node_modules/next/dist/docs/` before changing Next.js code (see `AGENTS.md`).

## 3. Architecture and stack
- **Request path:** browser → Next.js 16.5.1 (React 19.3, TypeScript 6, Tailwind 4, three + R3F) on port 3000 → rewrites `/api/{auth,news,me}/*` → FastAPI on 127.0.0.1:8000 (Python 3.14, SQLAlchemy 2 pure Python, pg8000) → PostgreSQL 17 database `world_pulse`.
- **Email:** Brevo (not configured), or a local outbox in development.
- **Automation:** n8n → `/ingest/articles` with a Bearer token, called directly and not through Next.js.
- **More detail:** TECHNICAL_ARCHITECTURE.md.

## 4. Where things are
| Need to… | Look at |
|---|---|
| Change the intro | `components/intro/*`, `lib/intro/timeline.ts` (phases), `introFit.ts` (framing), `introController.ts` (input) |
| Change the sign-in | `components/auth/*`, `lib/auth/*` (protected; ask first) |
| Change dashboard views | `components/pulse/views/*`, shell in `components/pulse/shell/*`, shared UI in `components/pulse/ui/primitives.tsx` |
| Read or query news in the UI | `lib/pulse/newsService.ts` (the only way components read news) |
| Change My Pulse behaviour | `lib/pulse/store.ts` (account and device modes), `backend/app/routes_me.py` |
| Change the API | `backend/app/routes_*.py`, schemas inline (Pydantic) |
| Change the schema | `backend/app/news_models.py` or `models.py`. **No migrations**: `create_all` won't alter existing tables |
| Change curated data | `lib/pulse/data/*.ts`, then `npm run seed:export`; the parity test enforces the match |
| Ingestion contract | `docs/n8n-integration.md`, `backend/app/routes_ingest.py` |

## 5. Contracts to keep stable
- **The frontend `Story` / `StoryEvent` shape** (`lib/pulse/types.ts`) must match `routes_news.serialize()`. A parity and shape test exists (`test_story_shape_matches_frontend`, `seed.test.ts`).
- **The ingestion request and response** in `docs/n8n-integration.md`. The user will build n8n workflows against it.
- **The `/me/*` endpoints** used by `lib/pulse/api.ts`.
- **Full details:** API_DOCUMENTATION.md and DATABASE_DOCUMENTATION.md.

## 6. Coding conventions observed in this repo
- **Pure logic goes in `lib/`** with Vitest tests beside it; components stay thin.
- **The React Compiler lint is on.** Don't mutate hook values or reassign variables during render.
- **Hash routing** is used inside the dashboard, through `navigate()` / `href()` from `PulseProvider`.
- **Copy:** plain, honest UI text. Demo and analysis content is always labelled, and empty states never fake content.
- **Backend:**
  - small route modules and Pydantic bodies;
  - `HTTPException` with a plain `detail`;
  - limits as named constants;
  - only HMACs of secrets are stored.
- **Commits:** small and descriptive, with the co-author line.
- **Documentation:** update `DEVELOPMENT_STATUS.md` and the relevant `docs/*` with each stage.

## 7. Current state (2026-12-16)
- **Done:** Phase A intro; Phase C stages C1–C3 (dashboard, news and My Pulse APIs, ingestion endpoint, `/dashboard` behind sign-in).
- **Latest test run:** 42 backend tests and 138 frontend tests pass; lint, typecheck and build pass.
- **Data:** 70 curated demo stories and 6 events; **0 ingested**.
- **Blocked:** real email, which waits for the user's Brevo key and verified sender.
- **Not started:** n8n collectors (Phase D), map, admin, AI, theme toggle, migrations, deployment and CI.
- **Leftovers:** 4 test accounts (`@example.com`) in the development database, not removed (ask first). The eight docs and the README update from this audit are not committed (ask first).

## 8. Known issues (short list; full list in CURRENT_STATUS_AND_ROADMAP.md)
- The streak's same-story-per-day check isn't atomic, and visible time is reported by the client.
- Explore has no pagination; the client loads all articles.
- The ingested-story UI has never been seen in a browser.
- Some older docs are partly outdated (listed in the status document).
- There is no committed end-to-end browser test suite.

## 9. Recommended next task
1. Ask the user whether their Brevo key and sender are saved. If yes: restart the API (launch entry `world-pulse-api`), send one test code to the user's own sender address, and verify sign-in.
2. Then, **only on the user's go-ahead**, support Phase D: help the user install n8n locally and build WP-02 (RSS Collector) against `docs/n8n-integration.md`. Review their workflow, and verify the first real batch in `GET /ingest/runs` and on the dashboard.
