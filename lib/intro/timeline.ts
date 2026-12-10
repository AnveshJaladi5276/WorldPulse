import { clamp01, easeInCubic, easeInOutCubic, easeInOutSine, easeOutCubic, range } from "./easing";

/**
 * The whole intro as one pure function of scroll progress (0 → 1).
 * Every visual quantity is derived here, so scrolling is deterministic and exactly reversible.
 *
 *   opening ─ ascend ─ logo focus ─ cinematic zoom ─ enter gap ─ login
 */
export const STAGES = {
  opening: [0, 0.03],
  ascend: [0.03, 0.36], //   gallery rises out of frame, logo grows
  focus: [0.36, 0.42], //    gallery gone, logo at ~25% of the screen (milestone)
  zoom: [0.42, 0.84], //     camera travels toward the logo and aims at the L–S gap
  enter: [0.84, 0.92], //    final approach into the gap, depth blur
  login: [0.92, 1], //       login revealed inside the gap
} as const;

export type StageName = keyof typeof STAGES;

export interface TimelineState {
  stage: StageName;
  /** Gallery rise, 0 (in place) → 1 (fully above the frame). */
  galleryLift: number;
  /** Extra rotation of the spiral around its axis while it rises (radians). */
  galleryTurn: number;
  /** Gallery card opacity (guarantees the gallery is gone at the milestone). */
  galleryOpacity: number;
  /** Logo growth, 0 (opening size) → 1 (milestone: ~25% of screen area). */
  logoGrow: number;
  /** Camera dolly progress, 0 (opening position) → 1 (inside the gap). */
  zoom: number;
  /** How far the camera's aim has moved from the logo centre to the L–S gap, 0 → 1. */
  gapAim: number;
  /** Depth-of-field softness on the logo, 0 → 1. */
  blur: number;
  /** Logo brightness multiplier (dims behind the login form). */
  logoOpacity: number;
  /** Login reveal, 0 → 1. */
  login: number;
}

export function stageAt(p: number): StageName {
  const x = clamp01(p);
  for (const name of Object.keys(STAGES) as StageName[]) {
    if (x < STAGES[name][1]) return name;
  }
  return "login";
}

export function timeline(progress: number): TimelineState {
  const p = clamp01(progress);
  const ascend = range(p, ...STAGES.ascend);
  const zoomT = range(p, STAGES.zoom[0], STAGES.enter[1]);
  const login = easeInOutSine(range(p, STAGES.login[0], 0.98));

  return {
    stage: stageAt(p),
    galleryLift: easeInCubic(ascend) * 0.85 + ascend * 0.15,
    galleryTurn: easeInOutSine(ascend) * 0.9,
    galleryOpacity: 1 - range(ascend, 0.82, 1),
    logoGrow: easeInOutCubic(ascend),
    zoom: easeInOutSine(zoomT),
    gapAim: easeInOutCubic(clamp01(zoomT / 0.7)),
    blur: easeOutCubic(range(p, 0.8, STAGES.login[0] + 0.03)),
    logoOpacity: 1 - 0.55 * login,
    login,
  };
}
