# WORLD PULSE — Feature Inventory

_Audit date 2026-12-16; code at `f0ec24f`._

**Status labels**
- **Tested**: automated tests plus browser checks.
- **Implemented**: the code exists and was checked in a browser during development, but has no automated UI test.
- **Partial**
- **Not built**

**How the browser checks were done.** They ran during development on 2026-12-16 (C2 and C3) in headless and in-app Chrome, at phone, tablet and desktop sizes. They were **not** rerun for this audit. Only HTTP route checks were rerun (see TESTING_AND_VERIFICATION.md).

## Dashboard access
| Feature | Implementation | Status |
|---|---|---|
| `/dashboard` (real) | Server-side session check through `/auth/me`; otherwise a redirect to `/`. Data comes from the API; My Pulse is saved to the account | Tested end to end with the local email outbox |
| `/preview/dashboard` | Development only: `notFound()` in production builds. "Device" mode stores My Pulse in `localStorage`, and the header says it's a development preview | The production build output was checked to be the not-found page |

## Header (`shell/Header.tsx`)
| Feature | Implementation | Status |
|---|---|---|
| Navigation | Home, Explore, Categories, Archive, Intelligence and My Pulse as hash routes | Implemented |
| Back/forward | **No dedicated buttons.** Browser back and forward work because every view and filter is in the URL hash | Implemented (browser only) |
| Global search | `GlobalSearch.tsx`: suggestions for stories, countries, categories, topics and events; recent searches stored on the device (`wp-recent-searches`) and clearable | Implemented; suggestion logic unit-tested |
| Search on the globe | `SearchSpotlight.tsx`: pressing Search spins Earth up, stops on the best match's country, and the story pops out of a pin (bottom sheet on phones); other matching countries get small pins; reduced-motion and no-WebGL fallbacks | Implemented; checked at 1440 px and 375 px |
| Notifications | `NotificationsPanel.tsx`: shows "No alerts yet" and the alert preferences. **No alerts are generated or delivered**, because no live data and no notification system exist | Partial (preferences only) |
| Saved stories | A bookmark button with a count; opens My Pulse → Saved | Implemented |
| Profile | Shows the signed-in email and the storage mode; Sign out calls the logout API | Implemented; sign-out tested in the E2E run |
| Mobile menu | Below the `lg` breakpoint: a floating glass panel with a grid of views; search becomes an icon | Implemented; checked at 375 px |

## Home (`views/HomeView.tsx`)
| Section | Implementation | Status |
|---|---|---|
| Hero | Logo and tagline over the globe | Implemented |
| Global snapshot | Real counts from the loaded data (stories, tracked events, countries, continents, categories, years covered) and a data badge ("Demo data · not live", or "Curated archive + live sources" once ingested data exists) | Implemented; summary unit-tested |
| Top headlines | The most recent stories (lead card plus list) | Implemented |
| Breaking news | Ingested reports from the last 24 h, labelled "Reported by publishers"; **otherwise an honest empty state** ("No live alerts", "Not connected"). Today it always shows the empty state | Partial (empty until Phase D) |
| Trending | Topic weights over all stories, or filtered by country or category, or "emerging". Computed from the archive, not from live reading activity | Implemented (archive-based, not real-time) |
| Six global regions | "Around the world": Asia, Europe, Africa, North America, South America and Oceania (from `geography.ts`), each with its top story | Implemented |
| News categories | A grid of the 20 categories linking to Categories | Implemented |
| This month in history | "On this day" (day-precise dates only), falling back to "<Month> in history" | Implemented; unit-tested |
| Events | An Intelligence teaser linking the event clusters | Implemented |
| Reading streak | The Pulse Streak mini panel: current and longest streak, today's 0–3, last seven days. Labelled "Synced to your account" or "Saved on this device" | Tested (logic and server rules) |

## Explore (`views/ExploreView.tsx`)
| Feature | Status |
|---|---|
| Free-text search (accent-insensitive; headline, topics, countries, categories) | Implemented; unit-tested |
| Filters: category, region, country (the country list follows the region), active-filter chips | Implemented; unit-tested |
| Sort: newest, oldest, significance | Implemented; unit-tested |
| State kept in the URL hash | Implemented |
| Pagination | **Not built in the UI.** All matches are listed with a count (70 stories maximum today). The API supports `limit` and `offset`, and the client loads articles in pages of 500 |

## Categories (`views/CategoriesView.tsx`)
| Feature | Status |
|---|---|
| Browse all 20 categories ("Every subject") with descriptions and story counts | Implemented |
| Search categories | Implemented |
| Category detail (`#/categories?c=slug`) with its stories | Implemented |
| Follow and unfollow | Implemented; saved to the account through `/me/follows` (API tested) |
| Related categories | From each category's `related` list | Implemented |

## Archive (`views/ArchiveView.tsx`)
| Feature | Status |
|---|---|
| Browse by decade → year → month → day; days are offered only where a day-precise date exists | Implemented |
| Date-range From/To, category, country, order | Implemented; overlap logic unit-tested |
| Timeline display of the results, with dates only as precise as recorded ("2010", "July 2010", "21 July 2010") | Implemented; fuzzy-date formatting tested |
| Historical events | The archive covers 1945–2025 curated stories | Implemented (demo data) |

## Intelligence (`views/IntelligenceView.tsx`)
| Feature | Status |
|---|---|
| Event list and event detail (`#/intelligence?event=id`): overview, why it matters, countries, category | Implemented |
| Timeline whose entries link to stories | Implemented; timeline-to-story integrity unit-tested |
| Key points, each labelled **Verified fact**, **Reported** or **Analysis** (analysis is styled differently and marked as editorial interpretation) | Implemented |
| Sources: the linked stories' original sources | Implemented |
| Related events | Implemented |
| Daily briefing | Built by plain rules (date matches, impact ratings) and labelled as such. **No AI is connected** | Implemented (rule-based) |

## My Pulse (`views/MyPulseView.tsx`)
Tabs: **Overview**, **Saved**, **History**, **Following**, **Preferences**.

| Feature | Status |
|---|---|
| Saved stories | Tested (API) and checked in the browser (save → server, nothing in `localStorage`) |
| Reading history (last 100, clearable; clearing hides it but keeps the streak) | Implemented; API tested |
| Followed countries, categories and topics (max 300) | Implemented; API tested |
| Streak: current, longest, today, last 7 days | Tested |
| Alert settings: breaking, followed topics, followed countries, event updates, saved stories | Saved; **no alerts are sent** |
| Sync error panel with "Try again"; loading state | Implemented |
| Account label "Synced to {email}" | Implemented |

## Story Reader (`shell/StoryReader.tsx`)
| Feature | Status |
|---|---|
| Short summary. Curated text: "a short World Pulse summary written for the demo"; ingested text: the publisher's snippet. **No article text is reproduced** | Implemented |
| Image and photo credit (title, author, licence); "Illustrative photo" label where the photo isn't of that exact moment | Implemented |
| Original source links ("Read at {publisher}"), opening in a new tab | Implemented |
| "Part of an event" link to Intelligence | Implemented |
| Related stories (shared event or topics, 4) | Implemented; unit-tested |
| Reading-time tracking: visible seconds only; in account mode the server confirms | Tested (see below) |
| Publish time and author for ingested reports | Implemented; **not seen in a browser**, because no ingested data exists |

## Pulse Streak: exact implementation
**What counts as a read**
1. Opening a story calls `POST /me/reads`. The server stores `started_at` with its own clock, plus the browser's IANA time zone.
2. The reader runs a 1-second interval. It adds a second only while the drawer is open **and** `document.visibilityState === "visible"`, so background tabs and closed drawers add nothing.
3. In account mode the browser asks to complete the reading after 11 visible seconds: `POST /me/reads/{id}/complete {activeSeconds}`.
4. The server accepts only if **all** of these hold:
   - at least 10 s have passed on the server since the opening, with 0.5 s tolerance;
   - `activeSeconds` is at least 10;
   - `activeSeconds` is no more than the elapsed time plus 2 s;
   - the opening is under 6 h old;
   - the reading hasn't already been completed (409 otherwise).
5. **Duplicates.** A story counts at most once per local day: `counted` is false if an accepted reading for the same user, story and `local_day` already exists. Refreshing, re-opening, other tabs and other devices create new readings, but they can't count the same story twice that day.
6. **Day complete.** A day counts when 3 distinct stories are counted on it. The local day comes from the completion time in the reading's time zone.
7. **Streak.**
   - *Current:* consecutive complete days ending today. If today isn't complete yet, the run ending yesterday counts, so the streak stays alive until today ends.
   - *Longest:* the longest consecutive run.
   - The calculation is in `routes_me.streaks()` (tested) and mirrored in `lib/pulse/streak.ts` for device mode.
8. **Device mode (preview).** The same 10-second visible rule, checked in the browser only and stored in `localStorage`. It is not tamper-proof and isn't meant to be.

**Tests.** `test_reading_counts_only_after_real_time`, `test_readings_are_private`, `test_stale_readings_cannot_complete`, `test_streak_math` and the frontend streak tests. On 2026-12-16 a manual curl run against the real API confirmed:
- an early completion is refused;
- three 11-second reads give streak 1 and readToday 3.

**Remaining weaknesses**
- **Client-reported visible time.** The server can't see visibility. A script holding a valid session could open a story, wait 10 s and claim it was read. The server only guarantees that the real time passed.
- **Parallel reads.** Three stories opened together in three tabs would all count after 10 s. The brief's "multiple tabs must not create duplicate credit" holds for the *same* story; reading in parallel isn't prevented.
- **Not fully atomic.** The "already counted today?" check and the update are separate statements without a lock or unique constraint. Two simultaneous completions of the same story could both count. The brief asks for atomic validation.
- **Time zone from the browser.** The time zone is supplied per reading, so changing it can move which calendar day a reading lands on.
- **No eligibility rule.** Any stored story counts; there's no notion of "eligible news stories" beyond that.

## Demo news dataset
| Property | Value (verified from `backend/app/seed/curated.json` and the database) |
|---|---|
| Stories | 70 (`origin = curated`) |
| Events | 6 clusters; 17 stories belong to one |
| Date range | 1945–2025 |
| Date precision | 64 day, 5 month, 1 year |
| Categories | 20 defined, all 20 used (space 13, environment 7, politics, sports and disasters 5 each, …) |
| Regions / countries | 6 regions, 36 countries defined (including the historical `SU`), 32 used by stories |
| Photos | 41 stories have a photo from the 49 approved Commons images; 23 of those are marked illustrative |
| Source links | 80 links (74 distinct URLs) to Wikipedia and official bodies (NASA, ISRO, WHO, UNFCCC, CERN, Copernicus). Checked during C2 on 2026-12-16; failing links were fixed or removed. **Not rechecked for this audit** |
| Labelling | Everywhere: "Demo data · not live" |

**Pipeline**
1. The source of truth is TypeScript: `lib/pulse/data/{demoStories,categories,geography}.ts`.
2. `npm run seed:export` writes `backend/app/seed/curated.json` through `lib/pulse/data/seed.ts`.
3. A Vitest parity test fails if the JSON and the TypeScript differ.
4. At API start-up `seed_curated()` upserts by slug: new records are added and changed ones updated.
5. It raises an error if a curated slug collides with an ingested article.
6. Ingested rows are never modified.
7. Removing a story from the TypeScript does **not** delete it from the database. The seed only upserts.

**Integrity tests.** Unique ids, valid categories and countries, timelines pointing at real stories, region coverage, and well-formed dates and URLs (`demoData.test.ts`, 73 tests including per-record checks). On the backend, `test_seed_is_idempotent_and_complete`.

**Demo vs live.** Every record in the database today is curated demonstration data. Live ingested data: **none**.
