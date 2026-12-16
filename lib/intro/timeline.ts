import { easeInCubic, easeInOutCubic, easeInOutSine, easeOutCubic, range } from "./easing";

/**
 * Every stage is driven by scroll progress (0 → 1); nothing plays on its own.
 * Ranges are [start, end] of progress.
 */
export const PHASES = {
  /** Camera flies into the spiral toward the logo. */
  approach: [0, 0.45],
  /** The logo stays on screen for a stretch of scrolling. */
  hold: [0.45, 0.58],
  /** Camera dives into the top of the L–S channel and glides down it towards the light. */
  dive: [0.58, 0.92],
  /** Login fades up out of the black (overlaps the end of the dive). */
  reveal: [0.86, 1],
} as const;

export type Stage = "idle" | "approach" | "hold" | "dive" | "login";

export interface Pose {
  stage: Stage;
  /** 0 = outside the spiral, 1 = inside it, close to the logo. */
  approach: number;
  /** 0 → 1 camera travel from the logo into the L–S gap. */
  zoom: number;
  /** 0 = aim at the logo centre, 1 = lined up with the top of the L–S channel. */
  entry: number;
  /** 0 → 1 travel along the channel, from its top to the gap target where the light is. */
  glide: number;
  /** Strength of the light behind the L–S gap (rises through hold and dive). */
  glow: number;
  /** Full-screen wash of that light at the end of the dive; the login fades in over it. */
  flood: number;
  /** Depth-of-field softness on the logo strokes. */
  blur: number;
  galleryOpacity: number;
  logoOpacity: number;
  /** Login reveal. */
  login: number;
}

/** Pure mapping from scroll progress to every visual value; scrolling back reverses it exactly. */
export function pose(p: number): Pose {
  const approach = easeInOutSine(range(p, ...PHASES.approach));
  const zoom = easeInOutSine(range(p, ...PHASES.dive));
  const login = easeInOutSine(range(p, ...PHASES.reveal));

  let stage: Stage;
  if (p < 0.002) stage = "idle";
  else if (p < PHASES.hold[0]) stage = "approach";
  else if (p < PHASES.dive[0]) stage = "hold";
  else if (p < PHASES.reveal[0]) stage = "dive";
  else stage = "login";

  return {
    stage,
    approach,
    zoom,
    // Line up with the channel while the logo is still small, so the dive never heads into a letter.
    entry: easeInOutCubic(range(p, 0.52, 0.66)),
    glide: easeInOutSine(range(p, 0.62, 0.9)),
    glow: 0.5 * easeInOutSine(range(p, 0.46, 0.58)) + 0.5 * easeInCubic(range(p, 0.6, 0.9)),
    flood: easeInOutSine(range(p, 0.83, 0.9)),
    blur: easeOutCubic(range(p, 0.8, 0.95)),
    galleryOpacity: 1 - easeInOutSine(range(p, 0.5, 0.72)),
    logoOpacity: 1 - 0.78 * login,
    login,
  };
}
