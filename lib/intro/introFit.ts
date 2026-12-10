import { lerp } from "./easing";
import { distanceForSpan, logoWidthForArea } from "./logoFit";

/**
 * The spiral: one open ribbon of cards climbing steeply around a wide axis (not a packed
 * pillar). Neighbouring cards almost touch along the ribbon; turns are far apart.
 */
export const HELIX = {
  radius: 4,
  cardsPerTurn: 14,
  /** Card width / height (slightly portrait; photos are centre-cropped to fit). */
  cardAspect: 0.9,
  /** Share of each card's slot along the ribbon that the card fills. */
  fill: 0.95,
  /** Vertical rise per turn, in card heights. */
  pitchInCards: 3.0,
} as const;
export const CARD = (() => {
  const width = ((2 * Math.PI * HELIX.radius) / HELIX.cardsPerTurn) * HELIX.fill;
  return { width, height: width / HELIX.cardAspect };
})();
export const CAMERA = { fov: 46, fovEnd: 52 } as const;

export interface IntroFit {
  /** Opening camera distance from the column axis. */
  d0: number;
  /** Camera distance while holding on the logo — inside the spiral. */
  dHold: number;
  /** Final distance, where the L–S gap fills most of the screen. */
  dEnd: number;
  turns: number;
  pitch: number;
  /** Column height (whole turns). */
  height: number;
  /** Logo width (world) at the start and at the hold. */
  logoStart: number;
  logoHold: number;
  /** View-depth fade range for the cards. */
  fog: [number, number];
}

/**
 * Framing for a viewport. Pure, so it is tested for desktop and phone shapes.
 * - The spiral spans ~47% of a landscape screen's width (~90% on a phone).
 * - It is tall enough to run past the top and bottom of the screen even at its far side.
 * - At the hold the camera is inside the spiral and the logo covers 25% of the screen.
 */
export function introFit(aspect: number, logoAspect: number, gapWidthU: number): IntroFit {
  const tanH = Math.tan((CAMERA.fov * Math.PI) / 360);
  const R = HELIX.radius;
  const span = aspect >= 1 ? 0.47 : 0.9;
  const d0 = Math.max(R + 6, (2 * R) / (span * 2 * tanH * aspect));
  const pitch = CARD.height * HELIX.pitchInCards;
  const backHeight = 2 * (d0 + R) * tanH; // visible height at the far side of the column
  const turns = Math.ceil(backHeight / 0.74 / pitch);
  const dHold = R * 0.75;
  const logoHold = logoWidthForArea({
    fovDeg: CAMERA.fov,
    viewportAspect: aspect,
    distance: dHold,
    logoAspect,
    areaFraction: 0.25,
    maxWidthFraction: 0.84,
  });
  return {
    d0,
    dHold,
    dEnd: distanceForSpan(gapWidthU * logoHold, 0.72, CAMERA.fovEnd, aspect),
    turns,
    pitch,
    height: turns * pitch,
    logoStart: 2 * R * (aspect >= 1 ? 0.6 : 0.68),
    logoHold,
    fog: [d0 - R * 0.4, d0 + R * 1.2],
  };
}

/** Camera distance from the logo. Exponential, so the travel feels like constant speed. */
export function cameraDistance(fit: IntroFit, approach: number, zoom: number): number {
  return fit.d0 * Math.pow(fit.dHold / fit.d0, approach) * Math.pow(fit.dEnd / fit.dHold, zoom);
}

/**
 * Logo width while approaching. Its on-screen size grows steadily from the opening size to the
 * 25% hold size while the camera physically travels through the spiral.
 */
export function logoWidthAt(fit: IntroFit, approach: number): number {
  const f = lerp(fit.logoStart / fit.d0, fit.logoHold / fit.dHold, approach);
  return f * cameraDistance(fit, approach, 0);
}
