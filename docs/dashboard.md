# Dashboard (Phase C)

## Preview without signing in (development only)
`npm run dev`, then open http://localhost:3000/preview/dashboard (add `?debug` to publish the globe's spin state on `<html data-globe-spin>` for tests).
The page returns 404 in any production build (`process.env.NODE_ENV === "production"`), so it can never bypass sign-in. The real dashboard will live at `/dashboard`, behind the server-side session check, once authentication is integrated.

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
