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

## Dive: down the L–S canyon towards the light (2026-12-16)

The dive never heads into a letter. The camera follows the dark channel between the L and the S:

- **Channel path:** `CANYON_PX` in `lib/intro/logoConfig.ts`: the channel's centre line traced on the
  original artwork, from its top (903, 288) down to the gap target (940, 425). `pxToUv` converts
  source pixels to logo UV using the two measured points in `logoMeta.json`. `lib/intro/canyon.ts`
  gives a smooth (Catmull-Rom) point and lean along it.
- **Camera:** `entry` (p 0.52–0.66) lines the camera up with the top of the channel while the logo
  is still small. `glide` (p 0.62–0.90) moves it down the channel to the gap target while it zooms in.
  The camera banks with the channel's curve (70% of its lean), so the walls pass on either side.
- **Light:** `components/intro/LightGlow.tsx` is a warm gold glow (`GLOW_COLOR`) just behind the logo,
  centred on the gap. The artwork has no background, so it only shows through the dark channel.
  - It appears during the logo hold (`glow`, p 0.46–0.58).
  - It brightens and widens as the camera nears (to p 0.90).
- **Into the sign-in:** a full-screen wash of the light (`flood`, p 0.83–0.90, a DOM layer under the
  sign-in) fills the screen. The sign-in page, which has its own solid background, then fades in over
  it (p 0.86–1), so it comes out of the light.
- Everything is a pure function of scroll progress, so scrolling back reverses it exactly.

## Interaction model (current)
- `lib/intro/introController.ts`: wheel/touch/key input pushes a virtual progress (no page scroll). Visible progress eases toward it; after 0.55 s without input an unfinished scroll relaxes slowly back to 0. Reaching 1 opens the login; scrolling back up from the login un-completes it.
- `lib/intro/timeline.ts` → `pose(p)`: pure mapping from scroll progress to every visual value, nothing time-based. Phases: approach 0–0.45, hold 0.45–0.58, dive 0.58–0.92 (canyon entry 0.52–0.66, glide 0.62–0.90, light wash 0.83–0.90), login reveal 0.86–1. Full journey ≈ 4.5 screen-heights of wheel scrolling.
- `lib/intro/introFit.ts`: `HELIX` = radius 4, 14 cards per turn (cards almost touching along the ribbon), rise per turn = 3 card heights, cards 0.9 wide:tall with the photo centre-cropped. Opening distance puts the spiral at ~47% of a landscape screen (90% on phones); the column is a whole number of turns tall so it wraps seamlessly; at the hold the camera is inside the spiral (0.75 × radius) and the logo covers 25% of the screen.
- `components/intro/SpiralGallery.tsx`: curved cards on a helix; each frame applies spin + rise, wraps cards top↔bottom, fades them at the column ends and as the camera flies through them.
- `components/intro/SceneDirector.tsx`: photo flow follows the scroll — rise = idle × (1 − 130 × signed scroll rate `scrollRate`, clamped ±50; high gain so the downward motion clearly beats the barber-pole look of the turning helix) (scroll up → the loop races upward), spin = idle × (1 − 10 × progress velocity) (turns the other way while scrolling); both damped and clamped. Cards are depth-sorted with the logo so it sits inside the spiral; cards crossing in front of it turn translucent. Also drives camera, logo and the login overlay's opacity.
- Logo SDF is two-channel (precise + wide-range) so the depth blur stays smooth.
- Auth: `lib/auth/client.ts` (`AuthClient`), `demoClient.ts` (no email, random code shown on screen, 5-minute expiry, 5 attempts), `fastApiClient.ts` (Phase B endpoints, only when `NEXT_PUBLIC_AUTH_API_URL` is set).
- Debug: `/?debug` shows the canyon path (blue), a crosshair on the L–S target and a stage/progress/flow readout. It also exposes `window.__introController` so a single frame can be inspected (debug only).

## Logo source (transparent PNG)
- `assets-source/logo/pulse-logo-transparent.png` — the user-supplied background-less logo (1672×941, white artwork, transparent background). Its alpha matches the original artwork pixel for pixel (IoU 1.0), so the existing trace, SDF textures and L–S gap target apply unchanged.
- In the 3D scene the logo has no black backing (`uGlobeFill = 0`); the spiral shows through the open areas of the artwork.
- The login page shows `public/assets/logo/pulse-logo.png`, the same PNG trimmed to the artwork (pixels untouched).
- Scroll direction: only the upward gesture drives the intro. On the user’s device that gesture arrives as wheel `deltaY > 0` (and a finger swiping up on touch), so `IntroExperience` negates wheel/touch deltas before `IntroController.push`, which advances only on negative input and keeps the signed amount in `scrollRate`. ↑ / PageUp also advance. Once the login is open, scrolling no longer affects the intro.
