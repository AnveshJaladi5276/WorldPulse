# WORLD PULSE

**The World, In Every Pulse.** — a global news intelligence platform.

This repository currently contains **Phase A**: the scroll-driven cinematic intro (3D news spiral → PULSE logo → zoom through the L–S gap → login). See `DEVELOPMENT_STATUS.md` for what is actually done.

## Requirements
- Node.js 20+ (developed on Node 24)
- npm

## Setup & run
```bash
npm install
npm run dev        # http://localhost:3000
```

## Other commands
| Command | Purpose |
|---|---|
| `npm run build` | Production build |
| `npm start` | Serve the production build |
| `npm run lint` | ESLint |
| `npm run typecheck` | TypeScript check |
| `npm test` | Unit tests (Vitest) |
| `npm run assets:logo` | Re-generate the traced logo from `assets-source/logo/` |

## Folders
- `app/` — Next.js App Router entry
- `components/`, `hooks/`, `lib/` — intro, auth UI, utilities
- `assets-source/` — untouched original source artwork (logo, storyboard)
- `public/assets/` — generated, web-ready assets
- `scripts/` — build-time asset scripts (not shipped to the browser)

## Budget
₹0 — open-source dependencies only; no paid services.
