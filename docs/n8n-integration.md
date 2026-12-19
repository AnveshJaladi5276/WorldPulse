# n8n → World Pulse integration contract

Phase D is yours to build in n8n; this is the API those workflows talk to. n8n never touches PostgreSQL:

`RSS / GDELT → n8n (fetch, normalise, check) → POST /ingest/articles (FastAPI validates) → PostgreSQL`

## Connection
- **URL:** `http://127.0.0.1:8000/ingest/articles` (the API directly, not the website's `/api`).
- **Header:** `Authorization: Bearer <WP_INGEST_TOKEN>`. The token is in `backend/.env` (git-ignored). In n8n store it as a credential (Header Auth), never inside a workflow you export.
- **Method / body:** `POST`, JSON, at most **100 articles per request**.

## Request
```json
{
  "workflow": "WP-02 RSS Collector",
  "runId": "{{$execution.id}}",
  "discoveryId": null,
  "articles": [
    {
      "url": "https://publisher.example/world/2026/12/16/story",
      "title": "Headline as published",
      "summary": "The feed's own short description (HTML is stripped, max 600 characters kept)",
      "publishedAt": "2026-12-16T08:30:00Z",
      "eventDate": "optional: 2026-12-15, 2026-12 or 2026",
      "source": { "name": "Publisher Name", "homepage": "https://publisher.example", "type": "newspaper" },
      "sourceType": "news-report",
      "links": [
        { "url": "https://ministry.example.gov/statement", "publisher": { "name": "Example Ministry", "type": "public-body" },
          "role": "primary", "sourceType": "statement", "headline": "Title as printed", "published": "2026-12-16" }
      ],
      "category": "politics",
      "countries": ["IN"],
      "places": ["new-delhi", { "name": "Mumbai", "kind": "city", "country": "IN" }],
      "organisations": ["WHO", { "name": "Example Alliance", "acronym": "EXA" }],
      "topics": ["Elections"],
      "author": "optional",
      "language": "en",
      "significance": 2,
      "impact": 2,
      "eventId": "optional existing event id"
    }
  ]
}
```
| Field | Rules |
|---|---|
| `url` | http(s), no user:password. Normalised: lower-case host, no `#fragment`, tracking parameters (`utm_*`, `fbclid`, `gclid`, …) removed, no trailing `/`. This normalised link is the duplicate key |
| `title` | required; tags removed, max 300 characters kept |
| `summary` | optional; only the feed's own snippet — never scraped article text |
| `publishedAt` | ISO 8601 **with a time zone**; not in the future (10 min grace), not before 1900 |
| `eventDate` | optional: when the event happened, as `YYYY`, `YYYY-MM` or `YYYY-MM-DD`, only if the source states it. It never changes which reports count as latest; only `publishedAt` does |
| `category` | the main category: any slug from `GET /news/taxonomy` (top level or a subcategory such as `sports--cricket`). Older slugs such as `politics` still work |
| `categories` | optional, up to 10 more slugs (secondary categories or subcategories) |
| `countries` | max 10: ISO alpha-2 (`IN`) or alpha-3 (`IND`) codes, or a name or alias from `GET /news/taxonomy` (all 249 ISO 3166-1 countries and areas, plus `EU` and the historical `SU`) |
| `places` | optional, max 20. A place id from `GET /news/taxonomy`, or an object to register a new place: `{name, kind?: state/city/site/landmark/area (default city), country, parent?: existing place id, isoCode?, lat?, lon?, aliases?}`. It is matched first by country, kind and name or alias, so sending the same city again reuses it. The place's country must also be in `countries`. Send coordinates only when the feed gives them: they are never guessed |
| `organisations` | optional, max 20. An id, acronym or name from `GET /news/taxonomy` (`WHO`, `who`, `World Health Organization`), or `{name, acronym?, kind?, aliases?}` to register one |

| `source.type` | optional publisher type: `news-agency`, `newspaper`, `broadcaster`, `magazine`, `digital-news`, `public-body`, `intergovernmental`, `research`, `journal`, `university`, `company`, `sports-body`, `reference` or `other`. Kept only for a publisher that has no type yet |
| `sourceType` | optional: what the article's link is: `news-report`, `official-page`, `official-document`, `press-release`, `statement`, `research-paper`, `court-ruling` or `data` |
| `links` | optional, max 10 more sources of the same item (for example the official document a report is based on): `{url, publisher: {name, homepage?, type?}, role?: primary / secondary (default) / background, sourceType?, headline?, author?, published?: YYYY, YYYY-MM or YYYY-MM-DD}`. Send a headline, author or date only as the feed or page gives it |

Only send places and organisations that the item itself names. World Pulse never infers them from the text.

**Sources are never marked verified by ingestion.** The article's own link becomes its primary source with the feed's title, author and day, stored as unverified; any `verification` field sent is ignored. A Wikipedia link (as the article or in `links`) is always stored as background reading, never as an original source. The story page shows "Source verification needed" until a real check is recorded.
| `topics` | up to 10, each ≤ 60 characters |
| `significance`, `impact` | 1–5, default 2 |

## Response
```json
{
  "run": { "id": 12, "workflow": "WP-02 RSS Collector", "received": 3, "created": 1, "duplicates": 1, "rejected": 1, "problems": [{ "index": 2, "reason": "unknown category 'gossip'" }] },
  "results": [
    { "index": 0, "status": "created", "id": "n-3f2a…", "registered": { "places": ["in-mumbai"] } },
    { "index": 1, "status": "duplicate", "id": "n-9c1b…" },
    { "index": 2, "status": "rejected", "reason": "unknown category 'gossip'" }
  ]
}
```
- Every article is judged on its own; a bad one never fails the batch. An unknown country, place id or organisation, or a place outside the article's countries, rejects that item with a reason.
- `registered` lists the places and organisations the item added (stored with origin `ingested`).
- **Safe to retry:** sending the same link again returns `duplicate` with the existing id. A retry after a timeout cannot create a second copy.
- HTTP errors are only for the whole request: 401 bad token, 503 ingestion off (no token set), 422 malformed body or more than 100 articles.

## What readers see
- **Latest news:** the dashboard shows only reports published (`publishedAt`) today, yesterday or two days ago, by the reader's own calendar, newest first. Older stories never fill the gap: with 5 recent reports it shows 5, with none it says so.
- **Older news:** anything older leaves the dashboard by itself and stays in the database. Readers find it by searching the whole database: by date, date range, headline, topic, place, person or organisation. Nothing needs deleting in n8n.
- **Updates:** an open dashboard checks for new reports every 5 minutes and shows them without a reload.
- **Original link:** every card and story links to `url` (the article) and names `source.name`. The story also links to the publisher's website, taken from the address of `url`. So send the publisher's own article link, not an aggregator's redirect link.

## Historical retrieval (a later workflow, to build yourself)
When a search finds nothing in the database, World Pulse can list it for n8n to look up. This is off until your workflow exists: set `WP_DISCOVERY_ENABLED=true` in `backend/.env` (or in Render) once it does. Until then readers are told that searching publishers isn't connected, and nothing is listed.

1. A signed-in reader searches, nothing matches, and they ask World Pulse to look further. The search is stored once, without who asked.
2. `GET /ingest/discovery?status=waiting&limit=20` (same header) returns `{ "items": [{ "id": 7, "query": { "q": "…", "from": "2004-12-01", "to": "2004-12-31", "country": "IN" }, "status": "waiting", … }] }`. `query` has only the filters that were used.
3. `POST /ingest/discovery/7` with `{ "status": "running" }`, then search your configured publishers and primary sources.
4. Send what you found to `POST /ingest/articles` with `"discoveryId": 7` beside `workflow`. The usual validation and duplicate checks apply; a link that is already stored comes back as `duplicate` and isn't added twice. New ones are labelled "newly retrieved".
5. `POST /ingest/discovery/7` with `{ "status": "done" }`, or `{ "status": "failed", "message": "short reason shown to the reader" }`.

The reader's open search page checks the status and shows the new stories by itself. Articles published more than two days ago never enter the latest news, however recently they were retrieved.

## Monitoring
`GET /ingest/runs?limit=20` (same header) lists recent runs with their counts and rejection reasons, for WP-10.

## Suggested first workflow (WP-02, to build yourself)
Schedule Trigger → RSS Read (one publisher feed you're allowed to use) → Code/Set node mapping each item to the shape above (pick the category and countries) → split into batches of ≤100 → HTTP Request (POST, Header Auth credential) → IF any `rejected` → log the reasons.

Check each feed's terms before using it: only headlines, short descriptions and links are stored, and readers are always sent to the publisher.
