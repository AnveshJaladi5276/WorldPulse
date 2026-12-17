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
| `components/pulse/shell/GlobalSearch.tsx` | Search with suggestions (stories, countries, categories, topics, events) and recent searches. Pressing Search plays the search out on the globe (below) |
| `components/pulse/globe/SearchSpotlight.tsx` | Search on the globe: Earth spins up, stops on the best match's country, and the story pops out of a pin there (a bottom sheet on phones). Other matching countries get small pins |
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

## Search on the globe
Pressing **Search** (in the hero, or in the mobile menu) plays the search out on Earth instead of opening the results list. So does picking a country, category, topic or story from the suggestions; picking an event still opens its Intelligence page.

What lands where (`resolveSearch` in `searchResults.ts`):
- **A place:** a search that names a place, by name or alias, lands on that place. Examples: "Cannes", "Paris", "Kennedy Space Center", "Rio" / "Maracanã", "Tohoku". Stories that happened there come first, then other matches for the words.
- **A country:** a search that names a country (for example "india"), or a picked country suggestion, lands on that country. Stories mainly about it come first, and each is pinned at its own place inside the country (Prayagraj, Ahmedabad, New Delhi…).
- **A region:** a search that names a region ("Europe", "Asia", …) shows that region's stories.
- **A story:** a picked story lands where it happened.
- **Anything else:** ranked by significance.

**Where a pin goes.** Every story is pinned where it happened, if that place is known, otherwise in the middle of its country:
- `lib/pulse/data/places.ts` holds 32 places with coordinates, and `STORY_PLACE` ties 44 demo stories to them.
- A test checks that each place lies in one of its story's countries.
- A text mention alone is not enough: "Paris Agreement enters into force" stays on France, because it did not happen in Paris.

**On the card:**
- The pin shows the place's name, on the side away from the card.
- When several stories happened at the same place (Paris has three, Kennedy Space Center six), a "1/3 ‹ ›" control steps through them without turning Earth.

1. **Spin up.** Earth kicks into a fast spin (about a turn every 0.42 s) for 0.7–1.6 s, until it is lined up to stop on the result, while "Searching the world…" shows.
2. **Land.** It slows over about 1.35 s, only ever slowing (2–3 s from click to stop in all) and stops with the best match's country facing you. The best match is the first one, by the rules above, that has a country on the map. The camera swings and zooms in a little, so the country is straight ahead.
3. **Pop out.** The story pops out of a pulsing pin there, as a glass card with photo, meta, headline, summary, Read more, All results, Save and Close. On phones it is a bottom sheet.
4. **Other countries.** Up to six other countries among the matches get small pins. Picking one turns Earth to it and shows its story.

Rules:
- **Closing.** The card closes on Esc, the close button, a click (not a drag) on empty globe, scrolling into the sections, or leaving Home. Earth then eases back into its slow rotation.
- **From further down the page** (or another view), it goes back up to the globe first.
- **No match.** Earth spins, slows and carries on, with a "No stories found" notice. Nothing is pinned.
- **Matches but none with a country** (for example a space story): the Explore results list opens, as before.
- **Reduced motion.** No fast spin; Earth turns the short way to the country (1.3 s), and the card fades in.
- **Without WebGL** the search opens Explore as before.

Code:
- `lib/pulse/globe/spin.ts`: `startSeek` / `releaseSeek`. The landing is a cubic Hermite curve from the spin speed to rest, so it never reverses or overshoots.
- `countryPoints.ts`: a point per country and the spin angle that faces it.
- `searchResults.ts`: which stories to pin.
- `searchLink.ts`: the link between the search, the globe and the overlay. The globe publishes the pins' screen positions every frame, so the card follows Earth while it is dragged.
- Tests: `seek.test.ts` and `searchResults.test.ts`.
