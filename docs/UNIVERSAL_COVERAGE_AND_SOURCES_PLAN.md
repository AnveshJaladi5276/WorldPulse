# Universal news coverage & original source attribution: implementation plan

**Status (2026-12-17):** Stages 0–3 are done and tested; Stage 4 (source audit) is in progress, batches 1–4 of 7 done (2026-12-18). Nothing is committed (see §12). Stages 5–8 have not started.
**Written:** 2026-12-17, at commit `ab84321` on `main`. The working tree was clean and in sync with `origin/main`.
**Budget:** ₹0. No paid services, no n8n workflows. No Git commit or push without the user's explicit permission.

---

## 1. What I inspected

| Area | Where | What it is today |
|---|---|---|
| Git | `main` | Clean, equal to `origin/main` (`ab84321`) |
| Progress snapshot | `docs/WORLD_PULSE_PROGRESS_SNAPSHOT.md` | Written 2026-12-16; some counts are now out of date (see §1.1) |
| Taxonomy | `lib/pulse/data/categories.ts`, `categories` table | **20 flat categories.** No subcategories; one category per story |
| Geography | `lib/pulse/data/geography.ts`, `regions` and `countries` tables | 6 continents and 36 countries (including the historical `SU` and `EU`). Since 2026-12-17, also 32 places with coordinates in `lib/pulse/data/places.ts`, used only by the globe search |
| Demo stories | `lib/pulse/data/demoStories.ts` → `backend/app/seed/curated.json` | **70 stories and 6 events** |
| Sources | `SourceLink {publisher, url, kind}`; tables `sources` (7 rows) and `article_links` (80 rows) | **69 of 80 links are Wikipedia.** The 11 others are official: NASA ×3, CERN ×2, UNFCCC ×2, WHO ×2, ISRO, Copernicus. No headline, date, author, primary/secondary role or verification status is stored |
| Database | `backend/app/news_models.py`; `create_all`, **no migrations** | `articles.category_slug` is a single foreign key; `articles.event_id` is a single foreign key; topics are a JSON list |
| API | `backend/app/routes_news.py` (6 endpoints), `routes_ingest.py` | Filters: `q`, `category`, `country`, `region`, `origin`, `from`, `to`, `sort`, paging |
| Story page | `components/pulse/shell/StoryReader.tsx` | "Original sources" lists `Read at Wikipedia · Reference`. The photo credit sits under the image |
| Explore | `components/pulse/views/ExploreView.tsx` | Text, category, region, country, sort |
| Archive | `components/pulse/views/ArchiveView.tsx` | Decade → year → month → day, date range, category, country |
| Tests | Vitest, pytest | See §1.1 |

### 1.1 Current baseline (counts have moved since the snapshot)

| Suite | Snapshot (2026-12-16) | Now |
|---|---|---|
| Frontend Vitest | 138 | **195** (15 files). The globe search and places work added 57 tests |
| Backend pytest | 42 | **55 test functions** (25 auth, 17 news, 13 Supabase OTP). The Supabase module was added after the snapshot. I will run the suite to confirm before Stage 1 |

The 42/138 figures in the brief are kept as a floor. I will report the real numbers after each stage.

### 1.2 Who can be checked automatically (₹0, from this machine)

A plain HTTP check from here gives:

| Site | Result |
|---|---|
| BBC, The Guardian, Al Jazeera, NATO, NASA, WHO | 200 (checkable) |
| Reuters | 401 |
| AP | 403 |
| Cannes Film Festival | 403 |

Sites that block automated checks cannot be marked "verified" by a script. For those I would open the page in the built-in browser, read its real headline and date, and record the method as `browser`. If even that fails, the source stays **unverified**: it is shown with that label, or not shown at all.

---

## 2. What can be reused

- **Fuzzy dates** (`FuzzyDate`, `fuzzy_dates.py`, `dates.ts`). Precision (day, month or year) is already kept and never inflated. Story `date` and `endDate` already separate the event date from `publishedAt`.
- **Articles ≠ events.** The `events` table, timelines, and claims labelled verified / reported / analysis.
- **`sources` + `article_links`.** Already one-to-many per article and many-to-many between publishers and articles through links. The tables are extended, not replaced.
- **`newsService.ts`** as the only frontend reader, so the components don't need restructuring.
- **The seed pipeline** (TS data → `curated.json` → idempotent upsert that never touches ingested rows or user data), and its parity test.
- **The ingestion endpoint and validation.** It is extended with optional fields only, so the contract stays backward compatible.
- **`places.ts`** (32 places, 44 story links) as the start of city and site coverage.
- **Honest labels already in the UI:** the `DemoBadge`, "Curated archive · demonstration data", and the empty Breaking News state.

---

## 3. What is missing

### 3.1 Database relationships
| Need (brief) | Today | Plan |
|---|---|---|
| Nested, dynamic categories | Flat `categories` | Add `parent_slug` (self-reference), `active` and `position`. Subcategories are rows. Add a `category_aliases` table so old slugs keep working |
| Many categories per article | One `category_slug` | New `article_categories` (article, category, role `primary`/`secondary`, position). `articles.category_slug` stays as the primary, so nothing breaks |
| Every country, territory, subregion | 36 countries, 6 continents | All ISO 3166-1 entries (249, including territories), UN M49 subregions under the 6 continents, and the historical `SU` and the `EU` kept |
| States, provinces, cities, sites | `places.ts` (frontend only) | New `places` table (kind city/state/province/territory/site, country, parent, lat/lon only when known) and `article_places` |
| International organisations | None (EU is a "country") | New `organisations` table (UN, NATO, WHO, EU, AU, ASEAN, FIFA, IOC…) and `article_organisations` |
| People | None | New `people` table and `article_people` (only names that the sources support) |
| Topics and tags | JSON list | New `topics` table and `article_topics`. The JSON stays for compatibility |
| Many events per article | One `event_id` | New `article_events`. `event_id` stays as the main event. Events gain start and end fuzzy dates |
| Publishers | `sources` (name, kind) | Extend: `publisher_type` (news agency, news organisation, official body, journal, university, company, sports body, reference…), homepage domain, country. Names are unique, so no duplicate publishers |
| Original-source records | `article_links` (url, kind) | Extend: original headline, author (only if printed), publication fuzzy date, source type (news report, official document, press release, research paper, filing, statement…), role (`primary`, `secondary`, `background`), verification status (`verified`, `unverified`, `unreachable`), `last_checked_at`, check method (`http`, `browser`), notes. Unique on (article, normalised URL), so there are no duplicate source records |
| Date fields | Event date and range; `published_at`; `created_at` | Add `updated_at`. Keep publication, occurrence, start and end separate. Add a `timeliness` label (breaking / developing / daily / long-term / historical / archival); breaking and daily are derived from `published_at` for ingested items |

### 3.2 Migrations
There is no migration tool. Proposal: **Alembic** (free, MIT, the standard SQLAlchemy companion):
1. Back up first with `pg_dump` into a git-ignored folder.
2. Add a **baseline** revision that matches today's 17 tables exactly (stamped, not run).
3. Then one **additive** revision: new tables and nullable columns only. Nothing is dropped or renamed, and existing rows are only filled in (backfill: each article's current category becomes its primary row in `article_categories`; each `event_id` becomes an `article_events` row).

Users, sessions, bookmarks, follows, reading logs, streaks and preferences are not touched.

---

## 4. Category migration (old 20 → new 20)

The new top level follows the brief (A–T). Old slugs become **aliases**, so saved follows, URLs and the ingestion contract keep working.

| Old slug | New primary | Note |
|---|---|---|
| politics | politics-governance | |
| international-relations | politics-governance | subcategory *Diplomacy / International relations* |
| defence | defence-security | |
| crime | law-justice | *Panama Papers*: secondary business-economy |
| business | business-economy | |
| technology | technology-ai | |
| innovation | technology-ai | *CHIPS Act*: secondary business-economy, subcategory *Semiconductors* |
| science | science-research | |
| space | space-astronomy | |
| health | health-medicine | |
| environment | climate-environment | |
| disasters | weather-natural-events | secondary climate-environment where relevant |
| sports | sports | |
| entertainment | entertainment-media **or** culture-arts-heritage, per story | e.g. *Kumbh Mela* → culture |
| education | education-academia | |
| human-rights | society-human-development | *UDHR*: secondary law-justice |
| transportation | transport-travel-aviation | |
| energy | energy-resources | |
| agriculture | agriculture-food | |
| lifestyle | lifestyle-consumer | *Yoga / UNESCO* → culture-arts-heritage primary |
| *(new)* | real-estate-housing | No stories yet: shows an honest empty state |

Every subcategory from the brief is created (about 190 rows). Each of the 70 stories is then reviewed for its primary category, secondary categories and subcategories. Every change is listed in the audit report.

---

## 5. Required backend changes

1. **Models and migration** (§3).
2. **Seed.** `curated.json` gains the new fields; the loader upserts the new link tables. It stays idempotent and never touches ingested rows.
3. **`GET /news/taxonomy`.** Returns nested categories (with `parent`), aliases, subregions, places and organisations. The categories come from the database, so a new category needs no code change.
4. **`GET /news/articles`.** Existing fields are unchanged. Added fields: `categories[]`, `subcategories[]`, `places[]`, `organisations[]`, `people[]`, `events[]`, `timeliness`, `updatedAt`, `sourceStatus` (`verified` / `partly-verified` / `needs-verification`). Each `sources[]` item keeps `publisher`, `url` and `kind`, and gains `headline`, `author`, `published`, `sourceType`, `role`, `verification` and `lastChecked`. New filters, all combinable: `subcategory`, `place`, `event`, `topic`, `publisher`, `source_type`, `verification`, `organisation`. `category` and `region` also match secondary categories and subregions.
5. **`GET /news/publishers`.** Lists publishers with story counts.
6. **`GET /news/coverage`.** Counts stories per category and per country, publisher diversity, verification status, coverage by decade and missing metadata. It also separates possible duplicates, unverified items, "supported" categories (taxonomy) from "has verified content", and live-ingested from demo.
7. **`POST /ingest/articles`.** Optional new fields: `categories`, `places`, and per-source `headline`/`author`/`publishedAt`/`sourceType`/`role`. Old payloads still validate. A Wikipedia URL submitted as a source is stored with role `background`, never as the original report.

---

## 6. Required frontend changes

1. **Types** (`types.ts`): additive fields mirroring the API.
2. **Taxonomy from data.** Categories, subcategories and places come from the taxonomy (static demo copy, or the API in live mode). Old slugs resolve through the aliases.
3. **Story page: "Original sources" redesign**:
   - A premium editorial list. Each row shows the publisher (monogram mark; favicons only from local files, never hot-linked to a third party), the original headline, the source type and date ("Official document · 25 June 2025"), and a primary/secondary tag. The link reads "Read original report" or "Read original document".
   - Up to 3 rows are shown, with "Show all N sources" for more.
   - Unverified sources carry a visible label.
   - Wikipedia moves to a small, collapsed **Background reading** line and is never labelled an original source.
   - If no original source is verified, the page shows **"Source verification needed"**.
   - A separate **Image credits** section holds the photo credit, which today sits under the image.
4. **Explore**: combined filters for category → subcategory, region → subregion → country → city, date range, event, topic, publisher, source type and keyword. They stay in the URL. On small screens they sit in a collapsible "Filters" panel to avoid clutter.
5. **Archive**: the same geography, category and publisher filters on top of the decade → day browser.
6. **Categories view**: all 20 categories with their subcategories. A category with no stories says **"No verified stories yet"**, and nothing is invented.
7. **Transparency labels**: a small coverage panel (in Categories, no new nav item), plus per-story labels: *Demo / historical*, *Live ingested*, *Needs source verification*.
8. **Unchanged:** the intro, sign-in, OTP, dashboard layout, Glass Float styling, globe, My Pulse, saved stories and streaks.

---

## 7. Source audit of the 70 stories

For each story, in batches of 10:
1. Read the summary and the claims it makes (dates, numbers, names).
2. Find the **primary source**: the official declaration, press release, court ruling, paper, mission page or tournament site.
3. Find **independent reports**: BBC, The Guardian, Al Jazeera, DW, France 24, NHK World, AP, Reuters, AFP, regional publishers, and newspaper archives for older events.
4. Open every candidate URL. Record the **headline, date and author exactly as printed**, and check that the page supports the summary's claims. If it doesn't, the source is not used.
5. Set the verification status and method. `verified` means opened and read on that date, with the method `http` or `browser`.
6. Keep Wikipedia only as `background`.
7. If no original source can be found, the story stays, labelled **"Source verification needed"**.
8. Assign categories, subcategories, countries, places, organisations, people and topics, and record every change.

The **audit report** (`docs/SOURCE_AUDIT_REPORT.md`) is generated by a script from the data itself, so its counts cannot drift from the data. It shows:
- totals audited;
- verified original sources;
- stories with multiple sources;
- stories needing verification;
- category corrections;
- stories with missing geography;
- stories where Wikipedia remains only as background.

**Honest expectations.**
- Older events (1945–1990s) often have only official or archive sources (UN documents, NASA history pages, BBC "On This Day", newspaper archives). Some may remain unresolved.
- Reuters and AP pages can only be checked in the browser.
- This is the slowest stage: roughly 200 URLs to find and open. I'll show each batch's results as I go.
- No URL, headline, author or date is ever typed from memory.

---

## 8. Risks to existing features

| Risk | Mitigation |
|---|---|
| Renaming category slugs breaks follows (server and device), saved URLs and the ingestion contract | Alias table and an alias lookup in the frontend. Old slugs are accepted everywhere |
| The schema change on a database with no migrations | `pg_dump` backup, Alembic baseline, additive-only revision, dry run on the pytest database first |
| The seed parity test and demo data tests | Updated together with the data |
| Globe search (`resolveSearch`, `STORY_PLACE`) uses the category and country fields | Keep the `category` primary field and the countries order; places merge into the new table |
| Larger taxonomy makes filters cluttered | Cascading selects; subcategories appear only after a category is chosen |
| A link checker hammering publishers | One request per URL, a polite user agent, caching, and no repeated checks within the same day |
| Overclaiming coverage | The coverage endpoint and labels separate "supported" from "has verified content" |

---

## 9. Test plan

- **Backend (pytest, real test database):**
  - migration up on a copy, with row counts unchanged;
  - seed idempotency;
  - multi-category, multi-source and multi-event relations;
  - no duplicate publishers or source rows;
  - alias resolution;
  - every new filter alone and combined;
  - date-precision filters;
  - coverage counts;
  - ingestion with old and new payloads;
  - a Wikipedia URL stored as background.
- **Frontend (Vitest):**
  - taxonomy integrity (every subcategory has a parent, no cycles, aliases resolve);
  - every story has a valid primary category;
  - source rules: http(s) URLs only, no Wikipedia as an original, `verified` requires `lastChecked` and a method, headlines are not empty;
  - search and filter combinations;
  - archive by date precision;
  - seed parity.
- **Link check script** (`npm run sources:check`): re-checks every non-browser source and reports changes. It never marks anything verified by itself without a 200 response and a title match.
- **Plus:** lint, typecheck, production build, API probes, and a responsive browser check of the reader, Explore, Archive and Categories at 375, 768 and 1440 px.

---

## 10. Stages (each one tested, then reported; no commit or push without permission)

| # | Stage | Result |
|---|---|---|
| 0 | Backup, Alembic baseline, run both test suites | A safe place to start |
| 1 | Taxonomy: 20 categories, subcategories, aliases, many-to-many article categories, data from the database | Categories view and filters work with old and new slugs |
| 2 | Geography: all countries and territories, subregions, places, organisations | Region → country → city filters |
| 3 | Source model and story page redesign (sources, background reading, image credits, verification labels) | New source list on every story |
| 4 | Source audit in 7 batches of 10, with the generated report | Real publishers replace Wikipedia, where found |
| 5 | People, topics, events many-to-many, date fields, timeliness | Event and topic filters |
| 6 | Explore and Archive combined filters; honest empty states | Discovery across every category |
| 7 | Coverage endpoint and transparency panel | Coverage status shown honestly |
| 8 | Full test run, build, browser checks, final report (the 16 points in the brief) | Final report |

## 11. Decisions for the user (recommended choice first)

1. **Alembic for migrations** (free). The alternative is hand-written SQL scripts.
2. **New category slugs with aliases for the old ones**, as in §4.
3. **Reuters, AP and other bot-blocking sites are checked in the built-in browser**, page by page. The alternative is to leave them unverified.
4. **Publisher marks are monograms**, with no favicons fetched from third parties. Downloading favicons once into the repository would need permission per download.

## 12. Progress

### Stage 0: done (2026-12-17)
- Baseline tests before any change: backend 57 passed, frontend 195 passed.
- Backup: `backend/backups/world_pulse-before-stage1-20261217-130714.dump` (`pg_dump -Fc`, all 16 tables; the folder is git-ignored).
- Alembic 1.20 added (`backend/requirements.txt`, `backend/alembic.ini`, `backend/migrations/`). The URL comes only from `DATABASE_URL`.
- Revision `0001` is the baseline, autogenerated from the unchanged models. The live database matched it with 0 differences, so it was stamped, not re-created.
- `init_db()` now runs the migrations instead of `create_all()`.

### Stage 1: done (2026-12-17)
- **Taxonomy:** the 20 top-level categories of the brief with 191 subcategories (`lib/pulse/data/categories.ts`, seed data only), plus 18 aliases for the old slugs.
  - The database is the source of truth. The dashboard loads the tree from `GET /news/taxonomy`, so a category added there appears without code changes.
- **Classification:** each of the 70 stories now has one primary category, any secondary categories, and at least one subcategory (`lib/pulse/data/storyCategories.ts`). The old category is kept in `was` for the audit report.
- **Migration `0002`** adds `categories.parent_slug`, `active` and `origin`, plus two new tables, `category_aliases` and `article_categories`, and back-fills one primary row per article.
  - Row counts before and after on the real database: every user and news table unchanged (users 10, auth_sessions 19, otp_codes 45, bookmarks 1, reading_logs 21, articles 70, article_links 80, article_countries 89).
  - New rows: 211 active categories, 18 retired (kept), 18 aliases, 285 article–category links (70 primary, 51 secondary, 164 sub).
- **API:**
  - Stories gain `secondary` and `subcategories`.
  - `category` and the new `subcategory` filter match secondary categories and anything below them, and accept old slugs.
  - The taxonomy returns `parent` and `aliases`.
  - Ingestion accepts old slugs and an optional `categories` list.
  - Every existing field is unchanged.
- **Frontend:**
  - Categories page: subcategory chips with counts, and the search also finds subcategories.
  - Explore and Archive: a subcategory filter.
  - Story page: a "Filed under" section (primary, secondary, subcategories).
  - Old saved follows and links keep working through the aliases; saved follows are never rewritten.
  - An empty category shows an honest message ("No stories yet"; Real Estate & Housing has none).
- **Tests:** backend 63 passed (+6: migration from an old database, fresh start-up, seed, nested taxonomy, filters, ingestion). Frontend 278 passed (+83, mostly one classification check per story). Typecheck, lint and production build pass.
- **Browser checks:** Categories (20 cards, counts), searching "cyber" (found under both parents), Sports → Olympics (2 stories), an old link `#/explore?category=environment` (8 stories), the "Filed under" section, mobile 375 px (no sideways scroll).

### Stage 2: done (2026-12-17)
- **Backup first:** `backend/backups/world_pulse-before-stage2-20261217-160609.dump` (all 19 tables).
- **Countries and areas:** all 249 ISO 3166-1 entries, plus the EU and the historical Soviet Union, 251 in total (36 before).
  - Read from the UN M49 table (unstats.un.org) and the ISO 3166-1 table. Both copies were checked against the pages by length and hash, and are kept in `lib/pulse/data/reference/`.
  - `scripts/build-world-geography.mjs` generates `lib/pulse/data/worldCountries.ts` from them.
  - Each entry has: alpha-3, M49 code, ISO's "independent" flag, continent, subregion and other names (aliases).
  - Taiwan has an ISO code but no M49 entry; it is placed in Eastern Asia.
- **Regions:** 7 continents (Antarctica added) and 21 UN M49 subregions inside them.
- **States, provinces and cities:** a `places` table with a parent link (city → state).
  - 17 states and provinces, each ISO 3166-2 code checked against the ISO 3166-2 tables.
  - The 30 places where stories happened, with their coordinates.
  - States have no coordinates: none were guessed.
- **Organisations:** 48 international organisations (UN system, alliances, blocs, courts, scientific and sports bodies).
  - 19 stories are linked to the ones they name; a test checks that each name appears in the story.
- **Many per story:** stories can now have several places and organisations (`article_places`, `article_organisations`). Countries were already many-to-many.
- **Migration `0003`:** additive only. On the real database, every existing row count is unchanged:
  - users 10, sessions 19, codes 45, bookmarks 1, reading logs 25;
  - articles 70, links 80, article countries 89, categories 229.
  - New rows: regions 28, countries 251, places 47, organisations 48, article places 44, article organisations 19.
- **API:**
  - The taxonomy returns subregions, all countries, places and organisations.
  - Stories gain `places` and `organisations`.
  - New filters: `place` (a state matches its cities) and `organisation`. `region` accepts subregions; `country` accepts alpha-3 codes and names. All filters combine.
  - Text search also matches place names, the places they are in, and organisations.
- **Ingestion (for n8n later):**
  - `countries` take codes or names.
  - `places` take an id or a new-place object (matched before registering, so a re-send never duplicates). The place must be in one of the article's countries; coordinates only when given.
  - `organisations` take an id, acronym or name, or a new-organisation object.
  - The response lists what was registered. Old payloads still work.
  - Nothing is ingested automatically yet: no workflow exists, and none was built.
- **Frontend:**
  - Explore and Archive: a region filter (continents with their subregions, with counts), a type-to-search country box (any of the 251, by name, alias or code), and a state/city filter once a country with known places is chosen. Explore also filters by organisation.
  - Empty choices say so honestly ("No stories from Kenya yet … Nothing is made up to fill it.").
  - The story page lists where (countries, and places with their state) and the organisations named.
  - In live mode, the dashboard reads geography from the API, so new places and organisations appear without code changes.
  - The home page still shows the six continents with stories.
- **Tests:**
  - Backend 71 passed (+8: migration from an 0002 database, seed, taxonomy, story fields, filters, search, ingestion matching and rejections).
  - Frontend 291 passed (+12: reference-table consistency, region nesting, lookups, filters, counts).
  - Typecheck, lint and production build pass.
- **Browser checks** (desktop and 375 px, no sideways scroll):
  - typing "France", then Île-de-France: 3 stories;
  - Western Africa: 2 stories;
  - WHO: 4 stories;
  - Kenya: honest empty state;
  - Archive by Southern Asia, and by Florida in 2011;
  - the "Where" line on the Cannes story.
- **Not done yet (honest scope):**
  - There is no full list of every state, province or city. The model and ingestion support them, and they will arrive with stories.
  - Countries without stories have no globe position, so the globe never pins a guess.

### Stage 3: done (2026-12-17)
- **Backup first:** `backend/backups/world_pulse-before-stage3-20261217-195344.dump` (23 tables).
- **Source records (migration `0004`, additive only):**
  - Each link now has a role (primary, secondary or background), a source type, the original headline, author and publication date (fuzzy), and a verification status with the date and method of the check.
  - Publishers have a type and a home country.
  - One article can't list the same link twice.
  - On the real database every existing row count is unchanged (users 10, articles 70, links 80, sources 7, reading logs 27, …).
- **What the 80 existing links are now, honestly:**
  - The 69 Wikipedia links are background reading; none is called an original source.
  - The 11 official links (NASA ×3, CERN ×2, UNFCCC ×2, WHO ×2, ISRO, Copernicus) are primary sources, still unverified.
  - No headline, author or date was filled in, because those pages haven't been read yet. That is Stage 4.
  - So all 70 stories show "Source verification needed": 11 with an unverified official page, 59 with background reading only.
- **Rules enforced in code and tests:**
  - Wikipedia is background, whatever role is sent.
  - `verified` needs a recorded check (the seed refuses one without it).
  - Ingestion can never mark anything verified; such fields are ignored.
  - A story's status counts only its original sources.
- **API:**
  - Story sources gain `role`, `verification`, `publisherType`, `sourceType`, `headline`, `author`, `published` and `checked`, plus a story-level `sourceStatus`. The old three fields are unchanged.
  - New filters `publisher` and `verification`, combinable with all others.
  - New `GET /news/publishers` with type and story counts.
- **Ingestion (for n8n later):** optional `source.type`, `sourceType`, and up to 10 extra `links` (for example the official document behind a report). Old payloads still work.
- **Story page:**
  - "Original sources" is now an editorial list: publisher monogram (letters, not fetched logos), publisher and type, Primary source / Independent report tag, Verified or Unverified tag, the original headline (or the address while it hasn't been read), type and date, and "Read original report / document" or "Open official page".
  - Three are shown, with "Show all N sources" for more.
  - "Source verification needed" is shown when no original source was checked, and says why.
  - Wikipedia moved to a collapsed "Background reading" line, labelled as context, not an original report.
  - A separate "Image credits" section holds the photo's title, author, licence and source, and says when a photo is illustrative.
- **Tests:**
  - Backend 84 passed (+13: migration from 0003 with links, seed rules, API fields and status, filters, publishers, ingestion with extra links, Wikipedia as background, never verified, rejections).
  - Frontend 301 passed (+10: the source rules on all demo links, helpers, status, labels, filters).
  - Typecheck, lint and production build pass.
- **Browser checks** (desktop and 375 px, no sideways scroll, no console errors):
  - Apollo 11: NASA as a primary, unverified official page, with Wikipedia under background reading and the photo credit in Image credits;
  - NATO in The Hague: "No original report or official document has been linked yet".
- **Not done yet:**
  - The verified state is covered by tests only: no link has really been checked yet.
  - Story cards and the event page still list publisher names without roles. Per-story labels come in Stage 7.

### Stage 4: in progress (batches 1–4 of 7 done, 2026-12-18)
- **Report:** [`docs/SOURCE_AUDIT_REPORT.md`](SOURCE_AUDIT_REPORT.md), generated from the data (`npm run sources:report`); a test fails if it is out of date.
- **Audit data:** `lib/pulse/data/sourceAudit.ts`, one entry per story.
  - It records the sources read (headline, date and author as printed, the check's date and method), earlier links moved to background, and what was tried and not used.
  - The story's earlier links are never deleted; a test checks this.
- **Tools:**
  - `scripts/check-sources.mjs --inspect <url> --terms "…"` reads a page's own headline, date, author and whether the claim's key terms appear.
  - `npm run sources:check` re-checks every http-verified source and reports changes. It never verifies anything by itself.
- **Batch 1 (the 10 newest stories):**
  - 21 original sources read and verified (17 by http, 4 in a browser); all 10 stories now verified.
  - 8 have a primary (official or organiser's) source and 9 an independent news report. 7 of them had only Wikipedia before.
  - Not used: the Cannes festival's awards page (a security check blocked both script and browser) and CIDRAP (403).
  - Moved to background: ISRO's mission-details page and WHO's COVID-19 topic page, because they describe the subject but don't report the event.
- **Database:** the restart re-seeded links (80 → 100) and publishers (7 → 17). No other table changed except reading logs, which grow as stories are opened in the app.
- **Tests:** backend 84 passed, frontend 305 passed (+4: audit rules, no deleted links, no report dated before its event, report up to date). Typecheck, lint and production build pass.
- **Batch 2 (stories 11–20, 2026-12-18):**
  - 25 more original sources read (22 by http, 3 in a browser); all 10 stories now verified. 9 have a primary source; 8 had only Wikipedia before.
  - No primary source: the 2021 ports backlog. The Port of Los Angeles release talks about cargo volumes, not waiting ships, so it was not used.
  - Moved to background: NASA's general Webb mission page (on both Webb stories).
  - `sources:check` now reads every `<h1>` on a page, because the German government's page has a privacy banner heading before the article's.
- **Database after batch 2:** links 100 → 125, publishers 17 → 31; no other table changed apart from sign-ins and reading logs from use.
- **Tests:** backend 84 passed, frontend 305 passed; lint and build pass.
- **Batch 3 (stories 21–30, 2026-12-18):**
  - 22 more original sources read (19 by http, 3 in a browser); all 10 stories now verified. 6 have a primary source; 8 had only Wikipedia before.
  - No primary source: climate strike, Thai election, Women's March, yoga (UNESCO's heritage site closed every connection).
  - **Summary corrected:** the Thai election story said "nearly eight years of military-led government". The sources say first election in eight years, after nearly five years of military government.
  - Moved to background: WHO's COVID-19 topic page and UNFCCC's general Paris Agreement page.
  - Bloomberg sometimes refuses the checker (403) and then answers again, so `sources:check` may flag it now and then.
- **Database after batch 3:** links 125 → 147, publishers 31 → 42; no other table changed apart from reading logs from use.
- **Tests:** backend 84 passed, frontend 305 passed; typecheck, lint and build pass.
- **Batch 4 (stories 31–40, 2026-12-18):**
  - 23 sources read (22 by http, 1 in a browser). Every story has at least two sources and an independent report.
  - 9 stories have a primary source; none was found for the 2014 World Cup final.
  - Moved to background: UNFCCC's general Paris Agreement page and CERN's general Higgs boson page.
  - No summary needed correcting.
- **Next:** batches 5–7 (30 stories), the same way.
