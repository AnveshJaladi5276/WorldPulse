/**
 * A Milky Way built from points, shaped like the real one: a bar and warm bulge in the middle, two
 * major and two minor logarithmic spiral arms (pitch ≈ 13°), young blue stars and pink star-forming
 * gas along the arms, dark dust lanes on their inner edges, and the Sun about halfway out on a minor
 * arm (the Orion Spur). Galaxy frame: the disc lies in the XZ plane, Y is "up"; radius ≈ RADIUS.
 */

export const RADIUS = 60;
const BAR_END = 4.5;
const PITCH = Math.tan((13 * Math.PI) / 180);
const ARM_OFFSETS = [0, Math.PI, Math.PI / 2, (3 * Math.PI) / 2]; // two major, then two minor
const SUN_R = RADIUS * 0.53;
const SUN_ARM = 2; // a minor arm

export interface Cloud {
  count: number;
  positions: Float32Array;
  colors: Float32Array;
  /** Physical size (world units); the shader turns it into pixels. */
  sizes: Float32Array;
}

export interface Galaxy {
  stars: Cloud;
  dust: Cloud;
  gas: Cloud;
  /** Dense stars around the Sun, so the final approach rushes through a real neighbourhood. */
  local: Cloud;
  sun: [number, number, number];
}

export interface GalaxyCounts {
  stars: number;
  dust: number;
  gas: number;
  local: number;
}

export const COUNTS: Record<"high" | "low", GalaxyCounts> = {
  high: { stars: 230_000, dust: 26_000, gas: 4_000, local: 3_500 },
  low: { stars: 80_000, dust: 9_000, gas: 1_600, local: 1_800 },
};

export function rng(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function gaussian(r: () => number) {
  let u = 0;
  while (u === 0) u = r();
  return Math.sqrt(-2 * Math.log(u)) * Math.cos(2 * Math.PI * r());
}

/** Angle of an arm's centre line at radius r. */
export function armAngle(arm: number, r: number) {
  return ARM_OFFSETS[arm] + Math.log(Math.max(r, BAR_END) / BAR_END) / PITCH;
}

export function sunPosition(): [number, number, number] {
  const a = armAngle(SUN_ARM, SUN_R);
  return [Math.cos(a) * SUN_R, 0, Math.sin(a) * SUN_R];
}

function cloud(count: number): Cloud {
  return { count, positions: new Float32Array(count * 3), colors: new Float32Array(count * 3), sizes: new Float32Array(count) };
}

/** Star colours by type, roughly by temperature (O/B blue → M red). */
const YOUNG = [0.62, 0.74, 1.0];
const WHITE = [0.95, 0.95, 1.0];
const SUNLIKE = [1.0, 0.93, 0.8];
const OLD = [1.0, 0.8, 0.58];
const GIANT = [1.0, 0.6, 0.38];

function pick(r: () => number, young: number) {
  const x = r();
  if (x < young) return x < young * 0.5 ? YOUNG : WHITE;
  if (x < young + 0.04) return GIANT;
  return r() < 0.5 ? SUNLIKE : OLD;
}

export function makeGalaxy(counts: GalaxyCounts = COUNTS.high, seed = 1914): Galaxy {
  const r = rng(seed);
  const stars = cloud(counts.stars);
  const put = (c: Cloud, i: number, x: number, y: number, z: number, col: number[], b: number, size: number) => {
    c.positions[i * 3] = x;
    c.positions[i * 3 + 1] = y;
    c.positions[i * 3 + 2] = z;
    c.colors[i * 3] = col[0] * b;
    c.colors[i * 3 + 1] = col[1] * b;
    c.colors[i * 3 + 2] = col[2] * b;
    c.sizes[i] = size;
  };
  const brightness = () => 0.25 + Math.pow(r(), 5) * 2.2; // most faint, a few very bright

  for (let i = 0; i < counts.stars; i++) {
    const kind = r();
    if (kind < 0.17) {
      // Bar + bulge: old, warm, thick.
      const bar = 0.45;
      let x = gaussian(r) * (r() < 0.6 ? 5.5 : 2.6);
      let z = gaussian(r) * 2.2;
      [x, z] = [x * Math.cos(bar) - z * Math.sin(bar), x * Math.sin(bar) + z * Math.cos(bar)];
      const y = gaussian(r) * 1.5 * Math.exp(-Math.hypot(x, z) / 12);
      put(stars, i, x, y, z, r() < 0.7 ? OLD : SUNLIKE, brightness() * 1.25, 0.22 + r() * 0.2);
    } else if (kind < 0.74) {
      // Arm stars: exponential disc, gathered about the arm centre line; young near the middle.
      const arm = r() < 0.72 ? (r() < 0.5 ? 0 : 1) : r() < 0.5 ? 2 : 3;
      const rad = Math.min(RADIUS * 1.05, BAR_END + -Math.log(1 - r() * 0.985) * 17);
      // Arms are clumpy and feathered, not smooth tubes: width and brightness wander along them.
      const clump = 0.55 + 0.45 * Math.sin(rad * 0.83 + arm * 2.1) * Math.sin(rad * 0.31 + arm * 0.7);
      const feather = r() < 0.12;
      const across = gaussian(r) * (feather ? 2.6 : 1);
      const width = (0.7 + rad * 0.042 * (arm < 2 ? 1 : 0.75)) * (0.6 + 0.8 * clump);
      const a = armAngle(arm, rad) + (across * width) / rad + (feather ? 0.18 * Math.sign(across) * Math.abs(across) / 2.6 : 0);
      const rr = rad + gaussian(r) * 0.6;
      const y = gaussian(r) * (0.25 + rad * 0.006);
      const young = Math.abs(across) < 0.7 ? 0.55 : 0.18;
      put(stars, i, Math.cos(a) * rr, y, Math.sin(a) * rr, pick(r, young), brightness(), 0.16 + r() * 0.18);
    } else {
      // Smooth disc between the arms.
      const rad = BAR_END * 0.5 + -Math.log(1 - r() * 0.99) * 15;
      const a = r() * Math.PI * 2;
      put(stars, i, Math.cos(a) * rad, gaussian(r) * 0.45, Math.sin(a) * rad, pick(r, 0.08), brightness() * 0.85, 0.15 + r() * 0.12);
    }
  }

  // Dust: thin, on the inner (concave) edge of each arm.
  const dust = cloud(counts.dust);
  for (let i = 0; i < counts.dust; i++) {
    const arm = r() < 0.75 ? (r() < 0.5 ? 0 : 1) : r() < 0.5 ? 2 : 3;
    const rad = BAR_END + 1 + Math.pow(r(), 0.9) * (RADIUS * 0.95 - BAR_END);
    const a = armAngle(arm, rad) - (0.9 + rad * 0.03) / rad + (gaussian(r) * 0.7) / rad;
    const y = gaussian(r) * 0.12;
    put(dust, i, Math.cos(a) * rad, y, Math.sin(a) * rad, [1, 1, 1], 0.35 + r() * 0.45, 0.7 + r() * 1.4);
  }
  // The bulge has its own lane across the bar.
  // Gas: glowing star-forming regions (pink) and blue haze along the arms.
  const gas = cloud(counts.gas);
  for (let i = 0; i < counts.gas; i++) {
    const arm = r() < 0.7 ? (r() < 0.5 ? 0 : 1) : r() < 0.5 ? 2 : 3;
    const rad = BAR_END + 2 + Math.pow(r(), 0.8) * (RADIUS * 0.9 - BAR_END);
    const a = armAngle(arm, rad) + (gaussian(r) * 1.0) / rad;
    const pink = r() < 0.4;
    const col = pink ? [1.0, 0.34, 0.52] : [0.5, 0.64, 1.0];
    put(gas, i, Math.cos(a) * rad, gaussian(r) * 0.2, Math.sin(a) * rad, col, pink ? 1.6 : 0.45, pink ? 0.25 + r() * 0.7 : 1.4 + r() * 2.2);
  }

  // The solar neighbourhood: more stars the closer to the Sun, so the approach rushes through them.
  const sun = sunPosition();
  const local = cloud(counts.local);
  for (let i = 0; i < counts.local; i++) {
    const d = 0.03 + Math.pow(r(), 2.2) * 5;
    const th = r() * Math.PI * 2;
    const u = r() * 2 - 1;
    const s = Math.sqrt(1 - u * u);
    put(local, i, sun[0] + d * s * Math.cos(th), sun[1] + d * u * 0.5, sun[2] + d * s * Math.sin(th), pick(r, 0.2), 0.5 + Math.pow(r(), 3) * 2, 0.004 + r() * 0.006);
  }

  return { stars, dust, gas, local, sun };
}
