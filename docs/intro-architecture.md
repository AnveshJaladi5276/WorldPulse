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

## Interaction model (current)
- `lib/intro/introController.ts`: wheel/touch/key input pushes a virtual progress (no page scroll). Visible progress eases toward it; after 0.55 s without input an unfinished scroll relaxes slowly back to 0. Reaching 1 completes the intro and starts a timed sequence.
- `lib/intro/timeline.ts` → `pose(p, sinceComplete)`: pure mapping to every visual value. Sequence after completion: hold 1.2 s on the logo → 2.6 s dive into the L–S gap → 1.0 s login reveal.
- `lib/intro/introFit.ts`: per-viewport framing. Opening distance puts the column at ~36% of a landscape screen (78% on phones); the column is a whole number of turns tall so it can wrap seamlessly; at the hold the camera is inside the column (0.75 × radius) and the logo covers 25% of the screen.
- `components/intro/SpiralGallery.tsx`: curved cards on a helix; each frame applies spin + rise, wraps cards top↔bottom, fades them at the column ends and as the camera flies through them.
- `components/intro/SceneDirector.tsx`: spiral flow = idle drift × (1 − 5 × scroll velocity), damped — scrolling in reverses the spin/rise, relaxing back swings it forward again. Also drives camera, logo and the login overlay's opacity.
- Logo SDF is two-channel (precise + wide-range) so the depth blur stays smooth.
- Auth: `lib/auth/client.ts` (`AuthClient`), `demoClient.ts` (no email, random code shown on screen, 5-minute expiry, 5 attempts), `fastApiClient.ts` (Phase B endpoints, only when `NEXT_PUBLIC_AUTH_API_URL` is set).
- Debug: `/?debug` shows a crosshair on the L–S target and a stage/progress/flow readout.
