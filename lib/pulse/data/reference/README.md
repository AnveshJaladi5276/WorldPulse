# Reference tables

Copied as-is (not edited by hand) and checked against the source pages by length and hash on 2026-12-17.

| File | Source | Used for |
|---|---|---|
| `un-m49.tsv` | UN Statistics Division, "Standard country or area codes for statistical use (M49)", https://unstats.un.org/unsd/methodology/m49/overview/ | Continent and subregion of each country or area; M49 codes |
| `iso-3166-1.tsv` | ISO 3166-1 "Current codes" table, as listed at https://en.wikipedia.org/wiki/ISO_3166-1 (a reference table, not a news source) | Alpha-2 and alpha-3 codes, ISO's "independent" column, ISO short names (kept as search aliases) |

Run `node scripts/build-world-geography.mjs` after changing either file; it regenerates `../worldCountries.ts`, then `npm run seed:export` updates the backend seed.
