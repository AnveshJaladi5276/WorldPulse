import { clamp01 } from "./easing";

export interface Pt {
  u: number;
  v: number;
}

/** Uniform Catmull-Rom through the points; t ∈ [0, 1] over the whole path. */
export function pathPoint(pts: readonly Pt[], t: number): Pt {
  const n = pts.length - 1;
  const x = clamp01(t) * n;
  const i = Math.min(n - 1, Math.floor(x));
  const s = x - i;
  const p0 = pts[Math.max(0, i - 1)];
  const p1 = pts[i];
  const p2 = pts[i + 1];
  const p3 = pts[Math.min(n, i + 2)];
  const cr = (a: number, b: number, c: number, d: number) =>
    0.5 * (2 * b + (-a + c) * s + (2 * a - 5 * b + 4 * c - d) * s * s + (-a + 3 * b - 3 * c + d) * s * s * s);
  return { u: cr(p0.u, p1.u, p2.u, p3.u), v: cr(p0.v, p1.v, p2.v, p3.v) };
}

/**
 * Lean of the path at t, in radians from straight down (positive = heading right as it goes
 * down). `aspect` converts v to the same units as u. Averaged over a short window so the camera
 * banks smoothly instead of following every wiggle of the trace.
 */
export function pathLean(pts: readonly Pt[], t: number, aspect: number, window = 0.18): number {
  const a = pathPoint(pts, Math.max(0, t - window / 2));
  const b = pathPoint(pts, Math.min(1, t + window / 2));
  return Math.atan2(b.u - a.u, (a.v - b.v) / aspect);
}
