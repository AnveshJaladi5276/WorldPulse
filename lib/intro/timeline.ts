import { clamp01, easeInOutCubic, easeInOutSine, easeOutCubic, range } from "./easing";

/** Seconds of the automatic sequence that plays once the scroll is complete. */
export const SEQ = {
  /** The logo stays on screen for a moment. */
  hold: 1.2,
  /** Camera dives into the L–S gap. */
  dive: 2.6,
  /** Login fades up out of the black. */
  reveal: 1.0,
} as const;
export const SEQ_TOTAL = SEQ.hold + SEQ.dive + SEQ.reveal;

export type Stage = "idle" | "approach" | "hold" | "dive" | "login";

export interface Pose {
  stage: Stage;
  /** 0 = outside the spiral, 1 = inside it, close to the logo. Follows the scroll. */
  approach: number;
  /** 0 → 1 camera travel from the logo into the L–S gap. */
  zoom: number;
  /** 0 = aim at logo centre, 1 = aim at the L–S gap. */
  gapAim: number;
  /** Depth-of-field softness on the logo strokes. */
  blur: number;
  galleryOpacity: number;
  logoOpacity: number;
  /** Login reveal. */
  login: number;
}

/**
 * Pure mapping from (scroll progress, seconds since completion) to every visual value.
 * `sinceComplete < 0` means the scroll has not been completed yet.
 */
export function pose(p: number, sinceComplete: number): Pose {
  const done = sinceComplete >= 0;
  const t = done ? sinceComplete : 0;
  const approach = done ? 1 : easeInOutSine(clamp01(p));
  const zoom = easeInOutSine(range(t, SEQ.hold, SEQ.hold + SEQ.dive));
  const login = done ? easeInOutSine(range(t, SEQ.hold + SEQ.dive - 0.25, SEQ_TOTAL)) : 0;

  let stage: Stage;
  if (!done) stage = p < 0.002 ? "idle" : "approach";
  else if (t < SEQ.hold) stage = "hold";
  else if (t < SEQ.hold + SEQ.dive) stage = "dive";
  else stage = "login";

  return {
    stage,
    approach,
    zoom,
    gapAim: easeInOutCubic(clamp01(zoom / 0.7)),
    blur: easeOutCubic(range(t, SEQ.hold + SEQ.dive * 0.7, SEQ.hold + SEQ.dive + SEQ.reveal * 0.4)),
    galleryOpacity: done ? 1 - easeInOutSine(range(t, SEQ.hold * 0.6, SEQ.hold + SEQ.dive * 0.45)) : 1,
    logoOpacity: 1 - 0.78 * login,
    login,
  };
}
