/**
 * The arrival journey after sign-in: a black hole swallows the verified code page, the camera turns
 * 90° to the right to face the Milky Way, flies into our spiral arm to the Sun, through the solar
 * system to Earth, and hands over to the dashboard's own globe.
 *
 * `journey(t)` is a pure function of the time since the journey started (seconds), so every stage
 * can be checked in tests and frozen in the browser (`?journeyAt=<s>`).
 */

/** Stage boundaries in seconds. */
export const STAGES = {
  domFade: [0.35, 0.6], // the real DOM copy hands over to its WebGL picture
  mass: [0.3, 1.5], // the black hole grows
  disk: [0.6, 1.9], // its accretion disc lights up
  swallow: [0.75, 2.6], // the page and its stars spiral in
  turn: [2.35, 3.45], // camera turns 90° to the right
  galaxy: [3.0, 5.35], // fly into the Milky Way to the Sun
  glare: [5.05, 5.35, 5.7], // rise, peak (scene switch), fall
  solar: [5.35, 6.75], // solar system → Earth, arriving exactly where the dashboard globe starts
  handover: [6.75, 7.15], // the journey fades out over the dashboard's globe
  globeZoom: [6.75, 8.3], // the dashboard globe finishes the approach
  ui: [7.75, 8.35], // header, title and search fade in
} as const;

export const JOURNEY_END = 8.35;

/** How far away the dashboard globe starts, as a multiple of its resting distance. */
export const GLOBE_START_FACTOR = 12;

export const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const range = (t: number, [a, b]: readonly [number, number] | readonly number[]) => clamp01((t - a) / (b - a));
export const smooth = (x: number) => x * x * (3 - 2 * x);
export const easeInOutCubic = (x: number) => (x < 0.5 ? 4 * x * x * x : 1 - (-2 * x + 2) ** 3 / 2);
export const easeOutCubic = (x: number) => 1 - (1 - x) ** 3;
export const easeInCubic = (x: number) => x * x * x;

export type Scene = "deep" | "solar";

export interface JourneyFrame {
  /** Opacity of the real DOM copy of the code page on top. */
  domOpacity: number;
  /** Black hole mass, 0..1 of its full size. */
  mass: number;
  /** Accretion disc brightness 0..1. */
  disk: number;
  /** How much of the page has fallen in, 0..1 (1 = all gone). */
  swallow: number;
  /** Camera yaw in radians; negative turns right. */
  yaw: number;
  /** Progress of the flight into the galaxy, 0..1 (eased). */
  galaxy: number;
  /** Sun glare over everything, 0..1. */
  glare: number;
  scene: Scene;
  /** Progress of the flight through the solar system to Earth, 0..1 (eased). */
  solar: number;
  /** Opacity of the whole journey layer. */
  overlay: number;
  /** Distance factor for the dashboard globe (1 = its normal place), or 1 once done. */
  globeFactor: number;
  /** Opacity of the dashboard's header, title and search. */
  ui: number;
  done: boolean;
}

export function journey(t: number): JourneyFrame {
  const [g0, gPeak, g1] = STAGES.glare;
  const glare = t < gPeak ? smooth(range(t, [g0, gPeak])) : 1 - smooth(range(t, [gPeak, g1]));
  // The dashboard globe glides in on a log scale: equal times cover equal zoom ratios, slowing at the end.
  const z = easeOutCubic(range(t, STAGES.globeZoom));
  return {
    domOpacity: 1 - smooth(range(t, STAGES.domFade)),
    mass: smooth(range(t, STAGES.mass)),
    disk: smooth(range(t, STAGES.disk)),
    swallow: easeInOutCubic(range(t, STAGES.swallow)),
    yaw: (-Math.PI / 2) * easeInOutCubic(range(t, STAGES.turn)),
    galaxy: easeInOutCubic(range(t, STAGES.galaxy)),
    glare,
    scene: t < gPeak ? "deep" : "solar",
    solar: smooth(range(t, STAGES.solar)),
    overlay: 1 - smooth(range(t, STAGES.handover)),
    globeFactor: Math.pow(GLOBE_START_FACTOR, 1 - z),
    ui: smooth(range(t, STAGES.ui)),
    done: t >= JOURNEY_END,
  };
}

/**
 * Distance along a flight that covers a huge range of scales: interpolates on a log scale, so
 * the approach feels like steady speed through ever-smaller worlds.
 */
export function logLerp(from: number, to: number, x: number) {
  return Math.exp(Math.log(from) + (Math.log(to) - Math.log(from)) * clamp01(x));
}
