# Intro Architecture

_Living document — sections are added as each stage is built._

## Logo asset pipeline

```
assets-source/logo/pulse-logo-original.webp   (supplied artwork, never modified)
        │  scripts/trace-logo.mjs  (potrace, build-time only)
        ▼
public/assets/logo/pulse-logo.svg              (approved faithful vector, 98.8% pixel overlap)
        │  scripts/bake-logo-sdf.mjs  (exact Euclidean distance transform)
        ▼
public/assets/logo/pulse-sdf.png               2048×1535 SDF of the whole logo (spread 24 texels)
public/assets/logo/pulse-sdf-gap.png           1024×1024 SDF tile around the L–S gap (spread 48 texels)
lib/intro/logoMeta.json                        aspect, texture sizes, tile UV rect, gap target UV
```

Regenerate everything with `npm run assets:logo`.

**Why SDF:** the supplied raster is 1672×941 and lossy. The camera zooms until a single source
pixel spans ~30 screen pixels. A signed distance field lets the shader compute a sharp edge at
any magnification (`smoothstep` across one screen pixel), and widening that band produces a
physically plausible depth-of-field blur for the final "inside the gap" moment.

**Encoding:** 8-bit greyscale; 128 = edge, larger = inside the artwork.
`distance_texels = (value - 128) / 127 * spread`.

## L–S gap target

The camera aims at the centre of the black channel between the L and the S:

- **Source pixel:** (940, 425) on the original 1672×941 artwork.
- **Bounded by:** the L's inner stroke on the left (x ≈ 885–898), the S on the right (x ≈ 975–1007),
  and the L's foot below (y ≈ 455). The channel is ~110 px wide at y = 430.
- **UV (over the SVG viewBox, v from top):** see `gapTarget` in `lib/intro/logoMeta.json`.

To move the target, edit `GAP_PX` in `scripts/bake-logo-sdf.mjs` and re-run `npm run assets:logo`.
A `?debug=gap` crosshair overlay will be added with the WebGL logo (stage 5).

## Scroll & camera (stages 4–5)
- `hooks/useScrollProgress.ts`: one passive scroll listener writes progress (0–1) into a ref; no React renders while scrolling. Browser scroll-restore and resizes snap instead of easing.
- `components/intro/SceneDirector.tsx`: inside `useFrame`, damps progress (`1 - exp(-λ·dt)`, λ = 9), calls the pure `timeline(p)` and mutates three.js objects directly. The canvas uses `frameloop="demand"`, so it only renders while something changes.
- `lib/intro/timeline.ts`: all stage boundaries in one place (opening 0–3%, ascend 3–36%, focus 36–42%, zoom 42–84%, enter 84–92%, login 92–100%). Deterministic, so scrolling up replays it exactly in reverse.
- 25% milestone: `logoWidthForArea` solves the logo width so its bounding box covers 25% of the viewport at the opening camera distance (capped at 84% of screen width on tall phones).
- Camera: lives in the logo's frame. Distance falls exponentially from 21.7 units to the distance at which the L–S channel spans ~72% of the screen width (`distanceForSpan`); FOV widens 46° → 52°, roll −0.06 rad, and the aim slides from the logo centre to `LS_GAP_UV`.
- Logo SDF is two-channel: R = precise distance (spread 24 / 48 texels), G = wide-range distance (spread 96 / 192) used once R saturates, so depth blur stays smooth at large radii. The logo ignores the depth test so rising cards never cover it.
