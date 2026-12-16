# WORLD PULSE — Database Documentation

_This schema was read on 2026-12-16 from the live development database `world_pulse` (PostgreSQL 17.12 on Windows), using SQLAlchemy's inspector. Models: `backend/app/models.py` (auth) and `backend/app/news_models.py` (news and personal data). Everything below is the **implemented** schema; §5 lists what the brief proposes but doesn't exist yet._

## 1. How the schema is created
- **Creation.** `init_db()` runs `Base.metadata.create_all()` when the API starts. It creates missing tables and **never alters existing ones**. There is no migration tool yet (Alembic is planned).
- **Seeding.** `seed_curated()` then upserts the curated records from `backend/app/seed/curated.json`: regions, countries, categories, sources, articles with their countries and links, and events. Seeding runs at every start unless `WP_SEED_CURATED=false`. It is idempotent and never touches rows with `origin='ingested'`.
- **Timestamps.** All timestamp columns are `timestamp with time zone`.
- **Tests.** The backend tests use a separate database, `world_pulse_test`.

## 2. Entity relationships
```
regions 1──* countries 1──* article_countries *──1 articles
categories 1──* articles                       articles *──1 events (event_id, optional)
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
**`regions`**: `id` varchar(32) PK, `name` varchar(80), `blurb` varchar(200). 6 rows.

**`countries`**: `code` varchar(8) PK (ISO-style, plus historical `SU`), `name` varchar(120), `region_id` → regions.id. 36 rows.

**`categories`**: `slug` varchar(64) PK, `name` varchar(120), `short` varchar(60), `description` varchar(300), `related` JSON (list of slugs), `position` integer. 20 rows.

**`sources`**
| Column | Type | Notes |
|---|---|---|
| id | integer PK | |
| name | varchar(160) | unique |
| homepage | varchar(500) | nullable |
| kind | varchar(16) | `reference`, `official` or `publisher` |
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
| created_at | timestamptz | no | indexed |

**`article_countries`**: PK `(article_id, country_code)`. `article_id` → articles ON DELETE CASCADE; `country_code` → countries (indexed). `position` keeps the order.

**`article_links`**: `id` PK, `article_id` → articles CASCADE (indexed), `source_id` → sources, `url` varchar(1000), `kind` varchar(16), `position`.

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

## 4. Current contents (2026-12-16, development database)
| Table | Rows | Table | Rows |
|---|---|---|---|
| regions | 6 | articles | **70, all `curated`; 0 ingested** |
| countries | 36 | article_countries | 89 |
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

There is also no full-text search index; search uses `ILIKE` matching in `routes_news.py` (headline, summary, topics, and category, country and source names), and the frontend does its own search over all loaded stories.
