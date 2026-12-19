# WORLD PULSE — API Documentation

_Read on 2026-12-16 from the running API's OpenAPI schema (`/openapi.json`) and the route source. There are **20 endpoints**. There are **no admin endpoints**._

**Base URLs**
- API, directly: `http://127.0.0.1:8000`.
- From the browser, through Next.js: `/api/auth/*`, `/api/news/*` and `/api/me/*` are forwarded to `/auth/*`, `/news/*` and `/me/*`.
- `/ingest/*` is **not** forwarded: `/api/ingest/...` returns 404 on the website.

**Interactive docs.** `/docs` (Swagger) is on in development and off when `WP_ENV=production`.

**Errors.** JSON `{"detail": "plain message"}`. Schema problems return FastAPI's 422 with `detail` as a list of `{type, loc, msg}`.

---

## 1. Authentication
| Method | Path | Auth | Body | Success | Errors |
|---|---|---|---|---|---|
| POST | `/auth/otp/request` | none | `{ "email": string }` | 200 `{ "resend_in_sec": 60, "expires_in_sec": 300 }`, only after the email provider accepted the message | 422 invalid email · 429 cooldown ("Please wait Ns…", with a `Retry-After` header), 5 per email per hour, or 20 per network per hour · 502 the email could not be sent (the code is unusable; retry allowed) · 503 site-wide daily cap (280) |
| POST | `/auth/otp/verify` | none | `{ "email": string, "code": "6 digits" }` | 200 `{ "email": … }` + `Set-Cookie: wp_session` (httpOnly, SameSite=Lax, 7 days) | 400 no active code · replaced · expired · wrong ("N attempts left") · 422 not 6 digits · 429 the 5th wrong try locks the code, or 15 wrong per email per hour |
| GET | `/auth/me` | `wp_session` cookie | — | 200 `{ "email": … }` | 401 "Not signed in." |
| POST | `/auth/logout` | cookie (optional) | — | 204; the session is revoked and the cookie cleared | — |

**Example: request a code**
```http
POST /api/auth/otp/request
Content-Type: application/json

{"email":"reader@example.com"}
```
```json
{"resend_in_sec":60,"expires_in_sec":300}
```

**The API never returns a code.**

**Real email delivery isn't configured yet:** Brevo variables are empty. Without the local outbox, `/auth/otp/request` answers 502.

---

## 2. News (public, read only)
| Method | Path | Query | Response |
|---|---|---|---|
| GET | `/news/status` | — | `{ curated, ingested, latestPublishedAt, lastIngestionAt }` |
| GET | `/news/taxonomy` | — | `{ regions:[{id,name,blurb,kind,parent?}], countries:[{code,name,region,subregion?,alpha3?,m49?,independent?,kind?,aliases?}], places:[{id,name,kind,label?,country,parent?,isoCode?,lat?,lon?,aliases?,origin}], organisations:[{id,name,acronym?,kind,aliases?,origin}], categories:[{slug,name,short,description,related,parent?}], aliases:[{alias,to}] }`. Only active categories, top level first; a subcategory has `parent`. Read categories from here: they are data, not code |
| GET | `/news/latest` | `tz` (IANA zone, default `UTC`) · `limit` 1–500 (default 200) · `offset` | `{ window:{from,to,timeZone}, total, items }`: only reports **published** today, yesterday or two days ago in that time zone, newest first. Never filled with older stories |
| GET | `/news/search` | the filters of `/news/articles`, plus `tz`, `dateField` = `any` (default), `published` or `event`, `year` (repeatable, up to 4), `monthDay` (`MM-DD`, any year), `event` · `sort` · `limit` 1–100 (default 24) · `offset` | `{ total, limit, offset, match: "exact"\|"closest"\|"none", items, discovery:{needed, available, message?, query?, request?} }`. Searches the whole database, with no day limit and no ceiling. `needed` means no stored story matches exactly |
| GET | `/news/facets` | — | story counts by country, region, category and so on, for the filters |
| GET | `/news/calendar` | `year`, `month?` | story counts by month or day, for the archive |
| GET | `/news/articles/{slug}/related` | `limit` 1–12 (default 4) | related stories |
| POST | `/news/discovery` | body `{ query }`: the `discovery.query` of a search, unchanged. Needs a session | the request `{ id, query, status, message, createdAt, updatedAt }`. Stored once per search. 503 unless `WP_DISCOVERY_ENABLED`; 429 when 200 are open |
| GET | `/news/discovery/{id}` | — | the same request: `waiting`, `running`, `done` or `failed` |
| GET | `/news/articles` | `ids` (comma-separated) · `q` (≤200 characters; every word must match the headline, summary, topics, or a category, country, place (or the place it is in), organisation or source name; case-insensitive) · `category` (matches the primary category, a secondary one, or any subcategory below it; old slugs work through the aliases; an unknown slug matches nothing) · `subcategory` (same rules) · `country` (alpha-2 or alpha-3 code, or a name or alias; an unknown value matches nothing) · `region` (a continent or a subregion such as `western-africa`) · `place` (a place id; a state also matches the places inside it) · `organisation` (id, acronym or name) · `publisher` (a publisher name, any case) · `verification` = `verified`, `partly-verified` or `needs-verification` (from the story's original, non-background sources) · `origin` = `curated` or `ingested` · `from`, `to` (ISO dates; match any overlap with the story's possible date span) · `sort` = `newest` (default), `oldest` or `significance` · `limit` 1–500 (default 50) · `offset` ≥0 | `{ total, items: Story[] }` |
| GET | `/news/articles/{slug}` | — | `Story`, or 404 "No such story." |
| GET | `/news/publishers` | — | `[{name, type?, homepage?, country?, stories, background}]`: `stories` counts stories that link to the publisher as an original source, `background` as background reading. Original sources first |
| GET | `/news/events` | — | `{ items: Event[] }` ordered by position |
| GET | `/news/events/{id}` | — | `Event`, or 404 "No such event." |

**The `Story` shape** (the same shape the frontend uses):
```json
{
  "id": "chandrayaan-3",
  "headline": "Chandrayaan-3 lands near the Moon's south pole",
  "summary": "India became the fourth country to soft-land on the Moon…",
  "category": "space-astronomy",
  "places": ["kennedy-space-center"],
  "organisations": [],
  "secondary": ["science-research"],
  "subcategories": ["space-astronomy--nasa", "space-astronomy--space-missions"],
  "countries": ["IN"],
  "date": { "value": "2023-08-23", "precision": "day" },
  "endDate": null,
  "sources": [ { "publisher": "Wikipedia", "url": "https://en.wikipedia.org/wiki/Chandrayaan-3", "kind": "reference",
                 "publisherType": "reference", "role": "background", "sourceType": "reference", "verification": "unverified" },
               { "publisher": "ISRO", "url": "https://www.isro.gov.in/Chandrayaan3_Details.html", "kind": "official",
                 "publisherType": "public-body", "role": "primary", "verification": "unverified" } ],
  "sourceStatus": "needs-verification",
  "topics": ["Moon","ISRO","India"],
  "image": { "id": "…", "illustrative": false },
  "significance": 4, "impact": 3,
  "origin": "curated",
  "eventId": "india-planetary"
}
```
**Story sources.** Each item of `sources` has `publisher`, `url` and `kind` (as before), plus `role` (`primary`, `secondary` or `background`), `verification` (`verified`, `unverified` or `unreachable`) and, when known, `publisherType`, `sourceType`, `headline`, `author`, `published` (fuzzy date) and `checked: {on, method}`. A headline, author or date appears only once it was read from the page. `sourceStatus` is `verified` when every original (non-background) source was checked, `partly-verified` when some were, and `needs-verification` otherwise; Wikipedia never counts.
- **Optional keys.** `endDate`, `image` and `eventId` appear only when they're set.
- **Ingested reports** also carry `publishedAt` (ISO, UTC) and `author`.

**The `Event` shape**
```
{ id, title, overview, category, countries[], timeline:[{label, date{value,precision}, storyId?}],
  keyPoints:[{text, status:"verified"|"reported"|"analysis"}], whyItMatters, related[] }
```

**Example**
```http
GET /api/news/articles?q=chandrayaan&limit=1
```
→ `{"total":1,"items":[{ …the story above… }]}`

**Validation example.** `GET /news/articles?sort=bad` → 422 with "Input should be 'newest', 'oldest' or 'significance'".

---

## 3. My Pulse (signed-in; `wp_session` cookie, otherwise 401 "Not signed in.")
| Method | Path | Body / query | Response | Errors |
|---|---|---|---|---|
| GET | `/me/pulse` | `?tz=Area/City` (optional; falls back to the saved time zone, then UTC) | `{ email, saved:[{id,at}], history:[{id,at}] (last 100, newest first), follows:{countries,categories,topics}, reads:{ "YYYY-MM-DD": [storyId…] }, notify:{breaking,followedTopics,followedCountries,eventUpdates,savedStories}, streak:{current,longest,today,readToday}, rule:{storiesPerDay:3,secondsPerStory:10} }`; `at` is epoch milliseconds | 401 |
| POST | `/me/bookmarks` | `{ id: storySlug, saved: bool }` | `{ id, saved }` (idempotent) | 404 unknown story |
| POST | `/me/follows` | `{ kind: "countries"\|"categories"\|"topics", value: 1–200 characters, on: bool }` | the body echoed back | 400 "You follow too many things already." (max 300) |
| POST | `/me/prefs` | `{ notify?: {key: bool}, timezone?: string }` | `{ notify, timezone }` | unknown notify keys are ignored; an invalid time zone becomes UTC |
| POST | `/me/history/clear` | — | 204 | hides history; streak days are kept |
| POST | `/me/reads` | `{ id: storySlug, timezone?: string }` | `{ readId, secondsNeeded: 10 }` | 404 unknown story · 429 more than 500 openings in 24 h |
| POST | `/me/reads/{readId}/complete` | `{ activeSeconds: 0–21600 }` | `{ counted: bool, day: "YYYY-MM-DD", streak:{…} }` | 404 not yours or doesn't exist · 409 "Already completed." · 409 older than 6 h · 422 "Not read long enough to count." |

**Rules for completing a reading** (all enforced on the server):
- At least 10 s have passed on the server clock since `/me/reads`, with 0.5 s tolerance.
- `activeSeconds` is at least 10.
- `activeSeconds` is no more than the elapsed time plus 2 s.
- The reading is under 6 h old.
- `counted` is false if that story was already counted on that local day.

---

## 4. Ingestion (automation only; see `docs/n8n-integration.md`)
**Header:** `Authorization: Bearer <WP_INGEST_TOKEN>`. If the token isn't set or is shorter than 32 characters, ingestion is off (503). A wrong token returns 401 "Invalid ingestion token.". The comparison is constant-time.

| Method | Path | Body / query | Response |
|---|---|---|---|
| POST | `/ingest/articles` | `{ workflow: 1–80 characters, runId?: ≤120 characters, discoveryId?, articles: [ ≤100 objects ] }` | `{ run:{id,workflow,received,created,duplicates,rejected,problems[]}, results:[{index,status:"created"\|"duplicate"\|"rejected", id?, reason?}] }` |
| GET | `/ingest/runs` | `?limit=1–100` (default 20) | recent runs, newest first, with counts and problems |
| GET | `/ingest/discovery` | `?status=waiting` (default), `running`, `done` or `failed` · `limit` 1–100 | `{ items: [request] }`: searches waiting for the future n8n workflow |
| POST | `/ingest/discovery/{id}` | `{ status: running, done or failed, message? }` | the request |

**Article object**

| Field | Rules |
|---|---|
| `url` | ≤2000 characters, http(s) only, no credentials. It is normalised: host lower-cased, default port dropped, `#fragment` dropped, tracking parameters (`utm_*`, `fbclid`, `gclid`…) dropped, trailing slash removed. The normalised URL is unique |
| `title` | Required. Tags are stripped; at most 300 characters are kept |
| `summary` | Tags are stripped; at most 600 characters are kept, ending in "…" when cut |
| `publishedAt` | ISO 8601 **with a time zone**; not more than 10 min in the future; not before 1900 |
| `eventDate` | Optional: `YYYY`, `YYYY-MM` or `YYYY-MM-DD`. Kept apart from `publishedAt` |
| `source` | `{name 1–160, homepage?, type?}`. `type` is a publisher type; it is kept only for a publisher that has none yet |
| `sourceType` | Optional: what the article's link is (`news-report`, `press-release`, …) |
| `links` | Optional, ≤10 more sources: `{url, publisher: {name, homepage?, type?}, role? (primary, secondary (default) or background), sourceType?, headline?, author?, published? (YYYY, YYYY-MM or YYYY-MM-DD)}`. Repeated links are stored once |
| `category` | An existing category or subcategory slug, or an old slug (alias). A subcategory files the story under its top-level category as well |
| `categories` | Optional, up to 10 more category or subcategory slugs (secondary) |
| `countries` | ≤10; ISO alpha-2 or alpha-3 codes, or names/aliases from `/news/taxonomy` |
| `places` | ≤20; an existing place id, or `{name, kind?, country, parent?, isoCode?, lat?, lon?, aliases?}` to register one (matched first by country, kind and name or alias). Its country must be one of the article's countries; `lat` and `lon` come together or not at all |
| `organisations` | ≤20; an existing id, acronym or name, or `{name, acronym?, kind?, aliases?}` to register one |
| `topics` | ≤10 items, each ≤60 characters |
| `author` | Optional, ≤200 characters |
| `language` | Optional, ≤12 characters |
| `significance`, `impact` | 1–5 (default 2) |
| `eventId` | Optional; must be an existing event |

The article's own link becomes its primary source with the feed's title, author and day. A Wikipedia link is always stored as background. Every link is stored as **unverified**: verification fields in a submission are ignored.

**Batch behaviour**
- Each item is validated on its own. A bad item is `rejected` with a reason, and the rest of the batch continues.
- Duplicate URLs, whether already stored or repeated inside the same batch, return `duplicate` with the existing id, so retries are safe.
- A batch of more than 100 articles, or a malformed body, is rejected as a whole with 422.
- Ingestion never modifies curated stories.

**Live status.** Ingestion is exercised only by the pytest suite. **No real n8n workflow has called it yet**, and the development database has 0 ingestion runs.

---

## 5. Health
| Method | Path | Response |
|---|---|---|
| GET | `/health` | `{"status":"ok"}` |

There is no database-connectivity check in `/health`.
