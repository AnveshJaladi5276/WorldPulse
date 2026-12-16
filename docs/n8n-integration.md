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
  "articles": [
    {
      "url": "https://publisher.example/world/2026/12/16/story",
      "title": "Headline as published",
      "summary": "The feed's own short description (HTML is stripped, max 600 characters kept)",
      "publishedAt": "2026-12-16T08:30:00Z",
      "source": { "name": "Publisher Name", "homepage": "https://publisher.example" },
      "category": "politics",
      "countries": ["IN"],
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
| `category` | one of the 20 slugs from `GET /news/taxonomy` |
| `countries` | ISO codes from `GET /news/taxonomy` (max 10) |
| `topics` | up to 10, each ≤ 60 characters |
| `significance`, `impact` | 1–5, default 2 |

## Response
```json
{
  "run": { "id": 12, "workflow": "WP-02 RSS Collector", "received": 3, "created": 1, "duplicates": 1, "rejected": 1, "problems": [{ "index": 2, "reason": "unknown category 'gossip'" }] },
  "results": [
    { "index": 0, "status": "created", "id": "n-3f2a…" },
    { "index": 1, "status": "duplicate", "id": "n-9c1b…" },
    { "index": 2, "status": "rejected", "reason": "unknown category 'gossip'" }
  ]
}
```
- Every article is judged on its own; a bad one never fails the batch.
- **Safe to retry:** sending the same link again returns `duplicate` with the existing id. A retry after a timeout cannot create a second copy.
- HTTP errors are only for the whole request: 401 bad token, 503 ingestion off (no token set), 422 malformed body or more than 100 articles.

## Monitoring
`GET /ingest/runs?limit=20` (same header) lists recent runs with their counts and rejection reasons, for WP-10.

## Suggested first workflow (WP-02, to build yourself)
Schedule Trigger → RSS Read (one publisher feed you're allowed to use) → Code/Set node mapping each item to the shape above (pick the category and countries) → split into batches of ≤100 → HTTP Request (POST, Header Auth credential) → IF any `rejected` → log the reasons.

Check each feed's terms before using it: only headlines, short descriptions and links are stored, and readers are always sent to the publisher.
