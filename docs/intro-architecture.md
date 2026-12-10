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
