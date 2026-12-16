/**
 * The sign-in night sky, as pure functions (drawn by components/auth/Starfield.tsx).
 *
 * - The whole sky slowly turns around a pole above the top of the screen, like stars wheeling
 *   overhead through the night (one turn per SPIN_PERIOD). Stars rise in from one side and set on
 *   the other, so the field is never the same twice.
 * - Stars differ in brightness (many faint, few bright) and colour (blue-white to warm orange),
 *   with a faint Milky Way: a band where faint stars crowd together and a soft glow.
 * - Twinkling is scintillation: a quick, irregular flicker, stronger for bright stars and lower
 *   down the screen (more air in the way, as near the horizon).
 * - Shooting stars appear at random, every ~0.6–2.6 s, now and then two together, occasionally a
 *   bright fireball.
 * The star layout is seeded from the screen size, and the sky's angle comes from the wall clock,
 * so two pages drawing the sky at the same moment (the code page and its copy on the dashboard)
 * show the same stars in the same place.
 */

export type Rnd = () => number;

export function seeded(seed: number): Rnd {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Seconds for the sky to turn once (30 minutes: a gentle but visible drift). */
export const SPIN_PERIOD = 1800;
/** Visible stars per screen pixel (with a floor, so phones are not sparse). */
const DENSITY = 1 / 2600;
const MIN_VISIBLE = 200;
/** Hard cap on stars generated for the whole turning sky (memory and frame-time safety). */
export const MAX_STARS = 6000;

/** Star colours by temperature: hot blue-white → white → yellow → orange. */
export const STAR_COLORS = ["#cad8ff", "#e6edff", "#f8f6ef", "#fff1d6", "#ffd9a8", "#ffc39a"] as const;
const COLOR_WEIGHTS = [0.1, 0.22, 0.38, 0.18, 0.08, 0.04];

export interface SkyStar {
  /** Polar position around the pole: distance (px) and angle (rad) at sky angle 0. */
  r: number;
  theta: number;
  /** Radius (px) and brightness 0–1. */
  size: number;
  alpha: number;
  color: string;
  /** Flicker strength, and two frequencies (Hz) / phases mixed for an irregular twinkle. */
  amp: number;
  f1: number;
  f2: number;
  p1: number;
  p2: number;
  /** The brightest few get soft four-point glints (the brand's sparkle). */
  spike: boolean;
}

export interface Sky {
  w: number;
  h: number;
  pole: { x: number; y: number };
  rMin: number;
  rMax: number;
  /** Direction of the Milky Way band from the pole at sky angle 0 (rad), and its half-width (rad). */
  band: number;
  bandWidth: number;
  stars: SkyStar[];
}

function pick<T>(items: readonly T[], weights: readonly number[], x: number): T {
  let acc = 0;
  for (let i = 0; i < items.length; i++) {
    acc += weights[i];
    if (x < acc) return items[i];
  }
  return items[items.length - 1];
}

/** A gaussian-ish value in about [-1, 1] (sum of uniforms). */
const bell = (rnd: Rnd) => (rnd() + rnd() + rnd() - 1.5) / 1.5;

export function makeSky(width: number, height: number, seed = 20261216): Sky {
  // A canvas being removed or hidden can measure 0×0; never divide by a zero area.
  const w = Math.max(1, Number.isFinite(width) ? width : 1);
  const h = Math.max(1, Number.isFinite(height) ? height : 1);
  const rnd = seeded(seed ^ Math.round(w) * 7919 ^ Math.round(h) * 104729);
  const pole = { x: w * 0.5, y: -h * 0.55 };
  const rMin = Math.max(1, -pole.y - 4);
  const rMax = Math.hypot(Math.max(pole.x, w - pole.x), h - pole.y) + 4;
  const annulus = Math.PI * (rMax * rMax - rMin * rMin);
  const visible = Math.max(MIN_VISIBLE, w * h * DENSITY);
  const count = Math.min(MAX_STARS, Math.round((visible * annulus) / (w * h)));
  const band = rnd() * Math.PI * 2;
  const bandWidth = 0.24;

  const stars: SkyStar[] = [];
  for (let i = 0; i < count; i++) {
    // 14% of stars crowd into the Milky Way band; the rest are spread evenly over the sky.
    const inBand = rnd() < 0.14;
    const theta = inBand ? band + bell(rnd) * bandWidth : rnd() * Math.PI * 2;
    const r = Math.sqrt(rMin * rMin + rnd() * (rMax * rMax - rMin * rMin));
    // Brightness follows a steep power law: lots of faint stars, a few bright ones.
    const m = Math.pow(rnd(), inBand ? 5.5 : 4);
    const size = 0.45 + m * 1.9;
    const alpha = 0.18 + m * 0.82;
    stars.push({
      r,
      theta,
      size,
      alpha,
      color: pick(STAR_COLORS, COLOR_WEIGHTS, rnd()),
      amp: 0.12 + m * 0.4,
      f1: 0.7 + rnd() * 2.2,
      f2: 1.9 + rnd() * 3.1,
      p1: rnd() * Math.PI * 2,
      p2: rnd() * Math.PI * 2,
      spike: m > 0.72,
    });
  }
  return { w, h, pole, rMin, rMax, band, bandWidth, stars };
}

/** Sky angle (rad) at wall-clock time `ms`: counter-clockwise, one turn per SPIN_PERIOD. */
export function skyAngle(ms: number): number {
  return -(((ms / 1000) % SPIN_PERIOD) / SPIN_PERIOD) * Math.PI * 2;
}

export function starPosition(sky: Sky, s: SkyStar, angle: number): { x: number; y: number } {
  const a = s.theta + angle;
  return { x: sky.pole.x + Math.cos(a) * s.r, y: sky.pole.y + Math.sin(a) * s.r };
}

/** Brightness multiplier at time t (s) for a star at height y: irregular flicker around 1. */
export function twinkle(s: SkyStar, t: number, y: number, h: number): number {
  const low = 1 + 0.7 * Math.min(1, Math.max(0, y / h)); // more flicker lower down
  const n = 0.6 * Math.sin(t * s.f1 * Math.PI * 2 + s.p1) + 0.4 * Math.sin(t * s.f2 * Math.PI * 2 + s.p2);
  return Math.max(0.15, 1 + s.amp * low * n);
}

export interface Meteor {
  x: number;
  y: number;
  /** Unit direction of travel. */
  dx: number;
  dy: number;
  speed: number; // px/s
  life: number; // s
  tail: number; // px
  brightness: number; // 0–1
  width: number; // px
  fireball: boolean;
}

/** A new shooting star somewhere in the sky, heading down at a slant (either way). */
export function makeMeteor(rnd: Rnd, w: number, h: number): Meteor {
  const fireball = rnd() < 0.1;
  const left = rnd() < 0.6; // most fall down-left, some down-right
  const slope = ((14 + rnd() * 38) * Math.PI) / 180;
  const dx = (left ? -1 : 1) * Math.cos(slope);
  const dy = Math.sin(slope);
  return {
    x: w * (left ? 0.25 + rnd() * 0.8 : -0.05 + rnd() * 0.8),
    y: h * rnd() * 0.65,
    dx,
    dy,
    speed: fireball ? 700 + rnd() * 400 : 900 + rnd() * 900,
    life: fireball ? 0.9 + rnd() * 0.6 : 0.35 + rnd() * 0.5,
    tail: fireball ? 220 + rnd() * 160 : 70 + rnd() * 150,
    brightness: fireball ? 1 : 0.45 + rnd() * 0.5,
    width: fireball ? 2.4 : 1 + rnd() * 0.8,
    fireball,
  };
}

/** Seconds until the next shooting star; now and then (15%) a second one follows almost at once. */
export function nextMeteorDelay(rnd: Rnd): number {
  return rnd() < 0.15 ? 0.12 + rnd() * 0.3 : 0.6 + rnd() * 2;
}

/** Where a meteor is `age` seconds after it appeared, or null once it has burnt out. */
export function meteorAt(m: Meteor, age: number) {
  if (age < 0 || age > m.life) return null;
  const travelled = m.speed * age;
  const head = { x: m.x + m.dx * travelled, y: m.y + m.dy * travelled };
  const len = Math.min(m.tail, travelled);
  const tail = { x: head.x - m.dx * len, y: head.y - m.dy * len };
  // Flares up fast, burns, then fades.
  const k = age / m.life;
  const alpha = m.brightness * Math.min(1, k / 0.15) * (1 - Math.pow(k, 2.2));
  return { head, tail, alpha };
}
