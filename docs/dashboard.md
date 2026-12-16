# Dashboard (Phase C)

## Preview without signing in (development only)
`npm run dev`, then open http://localhost:3000/preview/dashboard (add `?debug` to publish the globe's spin state on `<html data-globe-spin>` for tests).
The page returns 404 in any production build (`process.env.NODE_ENV === "production"`), so it can never bypass sign-in. The real dashboard is at `/dashboard`, behind the server-side session check (signed-out visitors are sent to sign in).

## Globe
| File | Role |
|---|---|
| `components/pulse/globe/EarthBackground.tsx` | Fixed full-screen layer behind the dashboard; WebGL check, still-image fallback, zoom buttons; lazy-loads the 3D scene |
| `components/pulse/globe/EarthCanvas.tsx` | three.js / React Three Fiber scene: Earth, clouds, atmosphere, stars, Drei `OrbitControls` |
| `lib/pulse/globe/earthShaders.ts` | Day/night lighting, city lights, ocean glint, cloud and atmosphere shaders |
| `lib/pulse/globe/spin.ts` | Auto-rotation with pause on drag and eased resume; globe-to-screen fit (unit-tested) |
| `scripts/prepare-earth.mjs` | Builds `public/assets/earth/*.webp` from the originals (see ASSET_CREDITS.md) |

Behaviour:
- **Rotation:** west→east, one turn in about 3 minutes. Dragging pauses it; it resumes 2.2 s after release, easing in.
- **Zoom:** ctrl/⌘ + wheel (also trackpad pinch), touch pinch, or the + / − / reset buttons. A plain mouse wheel scrolls the page, and on touch screens a vertical swipe scrolls too.
- **Sun:** fixed, so the night side with city lights is on the right.
- **Phones:** 2k textures and a lower pixel ratio. Desktop gets 4k textures (about 2.2 MB).

## Sections and views
Routes live in the URL hash so links, back and forward work without new server routes: `#/explore?q=climate&category=environment`, `#/categories?c=space`, `#/archive?year=2014&month=9`, `#/intelligence?event=covid-19`, `#/my-pulse?tab=saved`.

| File | Role |
|---|---|
| `components/pulse/PulseProvider.tsx` | Hash router, the news service, and the open story |
| `components/pulse/shell/Header.tsx` | Sticky header: logo, nav, notifications, saved, profile, mobile menu |
| `components/pulse/shell/GlobalSearch.tsx` | Search with suggestions (stories, countries, categories, topics, events) and recent searches |
| `components/pulse/shell/StoryReader.tsx` | Story drawer: summary, original-source links, photo credit, related stories, reading timer |
| `components/pulse/shell/NotificationsPanel.tsx` | Notification centre (empty until live sources) and preferences |
| `components/pulse/views/*` | Home sections, Explore, Categories, Archive, Intelligence, My Pulse |
| `components/pulse/ui/*` | Panel, story cards (lead / feature / compact / line), badges, icons |

## Data
- `lib/pulse/newsService.ts` — every component reads news through this service (search, filters, sort, suggestions, trending, related, archive, on-this-day). A live backend replaces the dataset, not the UI.
- `lib/pulse/data/demoStories.ts` — **demonstration data**: 70 real, documented past events (1945–2025) and 6 event clusters. Dates are only as precise as known (`FuzzyDate`). Summaries are short and original; each story links to Wikipedia or an official page (all checked on 2026-12-16). Photos come from the approved set; "Illustrative photo" marks one that is related but not of that moment.
- `lib/pulse/data/categories.ts` (20 categories — add one by appending), `lib/pulse/data/geography.ts` (6 regions, countries).
- Everything demo is labelled on screen ("Demo data · not live"). Breaking news and notifications stay empty: nothing is simulated.
- The Intelligence daily briefing is assembled by plain rules (date matches, impact ratings) and says so; no AI model is connected.

## My Pulse and the streak
- `lib/pulse/store.ts` keeps saved stories, history, follows, reading log, recent searches and notification preferences in `localStorage` (`wp-pulse-v1`), labelled "Stored on this device until accounts are connected".
- `lib/pulse/streak.ts`: a day counts when 3 different stories were each read for 10 s while the reader was open and the tab visible (local calendar day). Re-reading a story the same day doesn't count twice. Unit-tested.

## Data sources (C3)
- The dashboard loads news from the API (`/api/news/*`, proxied to FastAPI). It first renders the bundled curated records (identical to the seeded ones), then switches to the API's data. If the API can't be reached, a notice says the built-in archive is shown, with a retry.
- Labels follow the data: "Demo data · not live" while only curated records exist; "Curated archive + live sources" once ingested reports exist. Ingested stories show the publisher and publish time; Breaking news lists reports from the last 24 h, labelled as reported by publishers, and otherwise stays empty.
- Signed in, My Pulse lives in the account (`/api/me/*`): nothing personal is written to the browser, and the streak only counts readings the server accepts. Recent searches stay on the device.
