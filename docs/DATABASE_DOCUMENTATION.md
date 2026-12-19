# WORLD PULSE — Database Documentation

_This schema was read on 2026-12-16 from the live development database `world_pulse` (PostgreSQL 17.12 on Windows), using SQLAlchemy's inspector. Models: `backend/app/models.py` (auth) and `backend/app/news_models.py` (news and personal data). Everything below is the **implemented** schema; §5 lists what the brief proposes but doesn't exist yet._

## 1. How the schema is created
- **Migrations (since 2026-12-17).** Alembic, in `backend/migrations/`. `init_db()` runs at API start-up:
  - A database from before migrations (tables present, no `alembic_version`) is first stamped as the baseline `0001`, which matches it exactly (checked: 0 differences).
  - Then every later revision runs: `0002` adds the category tree, aliases and article categories; `0003` adds subregions, full country fields, places, organisations and their article links; `0004` adds source roles, original headline/date fields, verification and publisher types; `0005` adds the search index, event-date flag and discovery requests (needs the `pg_trgm` extension, included with PostgreSQL).
  - Revisions only add tables and columns and fill them in; nothing is dropped or renamed.
  - Back up first: `pg_dump -Fc` into `backend/backups/` (git-ignored). The backup taken before `0002` is `world_pulse-before-stage1-20261217-130714.dump`.
  - Manual use: `cd backend; .venv\Scripts\python -m alembic upgrade head` (the URL comes from `DATABASE_URL`, never from `alembic.ini`).
- **Seeding.** `seed_curated()` then upserts the curated records from `backend/app/seed/curated.json`: regions (continents and subregions), countries, places, organisations, categories, sources, articles with their countries and links, and events. Seeding runs at every start unless `WP_SEED_CURATED=false`. It is idempotent and never touches rows with `origin='ingested'`.
- **Timestamps.** All timestamp columns are `timestamp with time zone`.
- **Tests.** The backend tests use a separate database, `world_pulse_test`.

## 2. Entity relationships
```
regions 1──* countries 1──* article_countries *──1 articles
regions 1──* regions (parent_id: subregion → continent)   regions 1──* countries (subregion_id)
countries 1──* places 1──* places (parent_id: city → state)
places *──* articles (article_places)    organisations *──* articles (article_organisations)
categories 1──* articles (primary)             articles *──1 events (event_id, optional)
categories *──* articles (article_categories)  categories 1──* categories (parent_slug)
category_aliases *──1 categories
categories 1──* events                         articles *──1 ingestion_runs (optional)
sources 1──* article_links *──1 articles
users 1──* auth_sessions        users 1──* bookmarks *──1 articles
users 1──* follows (kind,value) users 1──* reading_logs *──1 articles
users 1──1 user_prefs           otp_codes (by email; no FK to users)
```
- **Articles vs events.** These are separate entities, as the brief requires. An article may belong to one event (`articles.event_id`). An event's timeline, key points and related events are stored as JSON on the event.
- **Sources.** A story's links (`article_links`) each point to a `sources` row: publisher, reference or official body.
- **Streak.** There is no separate streak table. The streak is **derived** from `reading_logs` rows with `counted = true`, grouped by `local_day`.

## 3. Tables

### Auth (`models.py`)
**`users`**: one row per verified email.
| Column | Type | Null | Notes |
|---|---|---|---|
| id | integer | no | PK |
| email | varchar(320) | no | unique index `ix_users_email`; stored lower-case |
| created_at | timestamptz | no | |
| last_login_at | timestamptz | yes | |

**`otp_codes`**: one row per code requested.
| Column | Type | Null | Notes |
|---|---|---|---|
| id | integer | no | PK |
| email | varchar(320) | no | |
| code_hash | varchar(64) | no | HMAC-SHA256 hex; **the plain code is never stored** |
| created_at / expires_at | timestamptz | no | expiry = created + 5 min |
| sent_at | timestamptz | yes | set only when the provider accepted the email; unsent codes can't be used |
| attempts | integer | no | wrong tries |
| consumed_at / invalidated_at | timestamptz | yes | single use; replaced, expired or locked |
| request_ip | varchar(64) | yes | only when a trusted client address is known |

Indexes: `(email, created_at)`, `created_at`, `request_ip`.

**`auth_sessions`**
| Column | Type | Null | Notes |
|---|---|---|---|
| id | integer | no | PK |
| user_id | integer | no | FK → users.id, ON DELETE CASCADE; indexed |
| token_hash | varchar(64) | no | unique; HMAC of the cookie token |
| created_at / expires_at | timestamptz | no | 7-day lifetime |
| revoked_at | timestamptz | yes | set by logout |
| user_agent | varchar(255) | yes | |

### Reference data (`news_models.py`)
**`regions`**: `id` varchar(32) PK, `name` varchar(80), `blurb` varchar(200), `kind` (`continent` or `subregion`), `parent_id` → regions.id (a subregion's continent), `position`. 28 rows: 7 continents (the original 6 plus Antarctica) and 21 UN M49 subregions.

**`countries`**: `code` varchar(8) PK (ISO 3166-1 alpha-2, plus `EU` and the historical `SU`), `name` varchar(120), `region_id` → regions.id (the continent), `subregion_id` → regions.id (nullable), `alpha3` (unique), `m49`, `independent` (as given in ISO 3166-1; NULL for EU and SU), `kind` (NULL, `supranational` or `historical`), `aliases` JSON (official and other names, used for matching). 251 rows: all 249 ISO 3166-1 entries, plus EU and SU.
- Source: `lib/pulse/data/reference/` holds the UN M49 and ISO 3166-1 tables as read on 2026-12-17; `scripts/build-world-geography.mjs` turns them into `lib/pulse/data/worldCountries.ts`. Display names are CLDR's common English names; the 36 names used before are kept.

**`places`**: places below the country. `id` varchar(80) PK, `name`, `kind` (`state`, `city`, `site`, `landmark` or `area`), `label` ("Province", "Union territory", …), `country_code` → countries (indexed), `parent_id` → places (a city's state; indexed), `iso_code` (ISO 3166-2, for subdivisions), `lat`/`lon` (only when documented; never guessed), `aliases` JSON, `origin` (`curated` or `ingested`), `created_at`. 47 rows on 2026-12-17: 30 story places and 17 states/provinces (every ISO 3166-2 code checked against the ISO 3166-2 tables).

**`organisations`**: international organisations. `id` varchar(64) PK, `name`, `acronym`, `kind` (`un-system`, `alliance`, `regional-bloc`, …), `aliases` JSON, `origin`, `created_at`. 48 curated rows.

**`article_places`**, **`article_organisations`**: PK (`article_id` → articles ON DELETE CASCADE, `place_id` / `organisation_id`, indexed), `position`. A story is linked to an organisation only when it names it.

**`categories`**: the category tree. `slug` varchar(64) PK, `name` varchar(120), `short` varchar(60), `description` varchar(300), `related` JSON (list of slugs), `position` integer.
- `parent_slug` (FK → categories.slug, nullable, indexed) makes a subcategory, at any depth. Subcategory slugs are `<parent>--<name>`, e.g. `sports--cricket`.
- `active` boolean: retired categories stay as rows with `active=false`, so old rows that point at them stay valid.
- `origin`: `curated` (from the seed, which may retire it) or `custom` (added by an operator; the seed never touches it).
- 2026-12-17: 211 active rows (20 top-level, 191 subcategories) and 18 retired rows (the old flat slugs).

**`category_aliases`**: `alias` varchar(64) PK, `category_slug` FK → categories.slug. Old slugs that keep working (saved follows, links, older ingestion payloads), e.g. `environment` → `climate-environment`. 18 rows.

**`article_categories`**: every category an article belongs to. PK (`article_id` FK → articles ON DELETE CASCADE, `category_slug` FK → categories, indexed), `role` (`primary`, `secondary` or `sub`), `position`.
- `articles.category_slug` keeps the primary one, so existing queries keep working.
- Migration `0002` back-filled one `primary` row per existing article.

**`sources`**
| Column | Type | Notes |
|---|---|---|
| id | integer PK | |
| name | varchar(160) | unique |
| homepage | varchar(500) | nullable |
| kind | varchar(16) | `reference`, `official` or `publisher` |
| publisher_type | varchar(24) | nullable: `news-agency`, `newspaper`, `broadcaster`, `magazine`, `digital-news`, `public-body`, `intergovernmental`, `research`, `journal`, `university`, `company`, `sports-body`, `reference`, `other` (0004) |
| country_code | varchar(8) | nullable → countries; the publisher's home country (0004) |
| active | boolean | |
| created_at | timestamptz | |

7 rows today: Wikipedia, Copernicus, ISRO, WHO, NASA, UNFCCC, CERN.

### News
**`articles`**: both curated stories and ingested reports.
| Column | Type | Null | Notes |
|---|---|---|---|
| id | integer | no | PK |
| slug | varchar(100) | no | unique; the public id (`chandrayaan-3`; ingested: `n-` + 16 hex characters of the SHA-256 of the canonical URL) |
| headline | varchar(300) | no | |
| summary | text | no | short original summary (curated) or the feed's snippet, at most 600 characters (ingested) |
| category_slug | varchar(64) | no | FK → categories.slug; indexed |
| date_value, date_precision | varchar(10), varchar(5) | no | fuzzy date: `YYYY`, `YYYY-MM` or `YYYY-MM-DD` with precision `year`, `month` or `day` |
| end_value, end_precision | varchar | yes | optional end of a span |
| date_start, date_end | date | no | first and last possible day, for range queries; index `(date_end, date_start)` |
| topics | JSON | no | list of strings |
| image_id, image_illustrative | varchar(120), boolean | yes / no | id from the photo manifest; whether the photo is illustrative only |
| significance, impact | integer | no | 1–5 editorial ratings |
| event_id | varchar(80) | yes | FK → events.id; indexed |
| origin | varchar(16) | no | `curated` or `ingested`; indexed |
| canonical_url | varchar(1000) | yes | unique; the duplicate key for ingested reports |
| published_at | timestamptz | yes | indexed |
| author, language | varchar | yes | |
| ingestion_run_id | integer | yes | FK → ingestion_runs.id |
| event_dated | boolean | no | whether `date_value` is the event's own date; false when it only repeats the publication day (0005) |
| discovery_id | integer | yes | FK → discovery_requests.id; set when retrieved for a historical search (0005) |
| search_text | text | yes | normalised searchable text; trigram GIN index (0005) |
| sort_at | timestamptz | yes | publication time, else the end of the story's date; indexed (0005) |
| created_at | timestamptz | no | indexed |

**`article_countries`**: PK `(article_id, country_code)`. `article_id` → articles ON DELETE CASCADE; `country_code` → countries (indexed). `position` keeps the order.

**`article_links`**: one source of an article. `id` PK, `article_id` → articles CASCADE (indexed), `source_id` → sources (indexed), `url` varchar(1000), `kind` varchar(16), `position`; unique (`article_id`, `url`). Since `0004`:
- `role`: `primary` (the original report or document), `secondary` (an independent report) or `background` (reference reading). Wikipedia is always `background`, never an original source.
- `source_type`: `news-report`, `official-page`, `official-document`, `press-release`, `statement`, `research-paper`, `court-ruling`, `data` or `reference`.
- `headline`, `author`, `published_value` + `published_precision`: only as printed on the page, once it has been read (for an ingested article's own link, as given by the publisher's feed).
- `verification` (`verified`, `unverified` (default) or `unreachable`; indexed), `checked_on`, `check_method` (`http` or `browser`). `verified` needs a recorded check; the seed refuses one without it and ingestion never sets it.
- On 2026-12-17: 69 Wikipedia links are background; the 11 official links (NASA ×3, CERN ×2, UNFCCC ×2, WHO ×2, ISRO, Copernicus) are primary; all 80 are unverified and have no headline or date yet (the Stage 4 source audit reads them).

**`events`**
| Column | Type | Notes |
|---|---|---|
| id | varchar(80) PK | e.g. `covid-19` |
| title, overview | varchar(200), text | |
| category_slug | → categories.slug | |
| countries | JSON | list of codes |
| timeline | JSON | list of `{label, date{value, precision}, storyId?}` |
| key_points | JSON | list of `{text, status: verified, reported or analysis}` |
| why_it_matters | text | |
| related | JSON | related event ids |
| origin | varchar(16) | |
| position | integer | |

6 rows.

**`ingestion_runs`**: one row per `POST /ingest/articles`.
| Column | Type | Notes |
|---|---|---|
| id | integer PK | |
| workflow | varchar(80) | |
| external_run_id | varchar(120) | n8n execution id; nullable |
| received_at | timestamptz | indexed |
| received, created, duplicates, rejected | integer | counts |
| problems | JSON | `[{index, reason}]` |

**`discovery_requests`** (0005): a search the archive couldn't answer, for the future n8n workflow. `id` PK, `key` varchar(64) unique (hash of the query), `query` JSON, `status` (`waiting`, `running`, `done`, `failed`; indexed), `message` varchar(300), `created_at`, `updated_at`. It never records who searched.

### Personal data (all cascade-delete with the user)
| Table | Columns | Keys |
|---|---|---|
| `bookmarks` | user_id, article_id, created_at | PK (user_id, article_id); FKs CASCADE |
| `follows` | user_id, kind (`countries`, `categories` or `topics`), value varchar(200), created_at | PK (user_id, kind, value) |
| `reading_logs` | id, user_id, article_id, started_at, timezone varchar(64), completed_at?, active_seconds?, local_day date?, counted bool, hidden bool | PK id; indexes (user_id, local_day), (user_id, started_at); FKs CASCADE |
| `user_prefs` | user_id PK, notify JSON, timezone varchar(64), updated_at | FK CASCADE |

**How `reading_logs` works**
- One row is created when a story is opened.
- `completed_at`, `active_seconds` and `local_day` are set when the server accepts a completed reading.
- `counted` is true only for the first accepted reading of that story on that local day.
- `hidden` is set by "clear history". It hides the row from history but keeps it for the streak.
- Uncompleted openings older than 30 days are deleted when the user opens another story.

## 4. Current contents (2026-12-16, development database; geography rows as of 2026-12-17)
| Table | Rows | Table | Rows |
|---|---|---|---|
| regions | 28 | articles | **70, all `curated`; 0 ingested** |
| countries | 251 | article_countries | 89 |
| places | 47 | article_places | 44 |
| organisations | 48 | article_organisations | 19 |
| categories | 20 | article_links | 80 |
| sources | 7 | events | 6 |
| ingestion_runs | 0 | users | 4 (all `@example.com` test accounts) |
| auth_sessions | 4 | otp_codes | 17 |
| bookmarks | 1 | follows | 0 |
| reading_logs | 11 | user_prefs | 0 |

The 4 users, and their sessions, codes, bookmark and reading logs, are leftovers from automated end-to-end tests on 2026-12-11 and 2026-12-16. They were not removed, because removal needs the user's permission.

## 5. Proposed but **not implemented**
Brief features with no tables yet:
- entities (people and organisations) and their links to articles and events;
- event relationships with typed reasons;
- claims and evidence;
- AI-analysis records and their review;
- admin roles and an audit log;
- source-health metrics;
- pinned events.

Search runs in the database on `articles.search_text` with a trigram index, and is paged there. The browser holds only the latest three days and the result pages it asked for.
