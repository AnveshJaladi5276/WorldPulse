/**
 * Geometry of the rocket-powered page turn, as a pure function of time.
 *
 * After the code is verified, the code page is a sheet covering the dashboard. The rocket grabs its bottom-left corner A and
 * pulls it diagonally towards (and past) the top-right corner. Like a real page fold, the crease is
 * the perpendicular bisector between A and where the corner has been pulled to:
 *
 *  - s(X) = (X − A)·u measures distance along the flight direction u (bottom-left → top-right);
 *  - the crease is the line s = p; everything with s < p has been lifted off — that part of the
 *    viewport shows the dashboard underneath;
 *  - the lifted part (the flap) is folded back over the crease onto the still-flat page, slightly
 *    foreshortened (factor k < 1) because it is lifted off the surface;
 *  - the flap's tip — the original corner A — is where the rocket is attached.
 *
 * p runs from slightly negative (rocket still outside the corner, nothing lifted) to the full
 * diagonal (crease past the top-right corner: the sheet has been turned completely).
 */

export interface Pt {
  x: number;
  y: number;
}
/** Polygon vertex; `crease` marks vertices that lie on the fold line (never rounded). */
export interface Vtx extends Pt {
  crease: boolean;
}

export const TURN = {
  /** Whole transition (ms). */
  duration: 2200,
  /** The crease reaches the far corner (ms); the rest is the trail fading and the page settling. */
  turnEnd: 2000,
};

/** Rocket drawing (see RocketIcon): view box and the point that holds the page corner. */
export const ROCKET = { w: 64, h: 140, anchorX: 32, anchorY: 110 };

export interface TurnGeometry {
  w: number;
  h: number;
}

export interface TurnFrame {
  /** Flight direction (unit) and diagonal length. */
  u: Pt;
  L: number;
  /** Crease position along u (clamped ≥ 0) and lift foreshortening. */
  p: number;
  k: number;
  /** Still-flat part of the sign-in page (viewport coords; extends well beyond the viewport). */
  sheet: Vtx[];
  /** Lifted part of the viewport, where the dashboard shows. */
  revealed: Vtx[];
  /** Back of the lifted page, folded over the crease. */
  flap: Vtx[];
  /** Points for the flap shading gradient: crease → tip. */
  crease: Pt;
  tip: Pt;
  /** Shadow under the lifted page, on the revealed side: from the crease back by `shadowWidth`. */
  shadowWidth: number;
  rocket: { x: number; y: number; angle: number; height: number; visible: boolean };
  trail: { x1: number; y1: number; x2: number; y2: number; opacity: number };
  /** 0 → 1 over the whole transition. */
  progress: number;
}

const clamp01 = (v: number) => Math.min(1, Math.max(0, v));
const range = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const smooth = (x: number) => x * x * (3 - 2 * x);
/**
 * Speed profile of the turn (relative units over 0…1): a quick launch, a steady pull while the
 * rocket is on screen holding the corner, then the rest of the page turns over and settles.
 * Speed is continuous, so position never jumps.
 */
const SPEED: [number, number][] = [
  [0, 0],
  [0.1, 1],
  [0.62, 1],
  [0.74, 2.2],
  [0.82, 2.2],
  [1, 0],
];
const speedAt = (x: number) => {
  for (let i = 1; i < SPEED.length; i++) {
    const [x1, v1] = SPEED[i];
    const [x0, v0] = SPEED[i - 1];
    if (x <= x1) return v0 + ((v1 - v0) * (x - x0)) / (x1 - x0);
  }
  return 0;
};
const EASE_STEPS = 1024;
const EASE_LUT = (() => {
  const lut = new Float64Array(EASE_STEPS + 1);
  for (let i = 1; i <= EASE_STEPS; i++) {
    const x0 = (i - 1) / EASE_STEPS;
    const x1 = i / EASE_STEPS;
    lut[i] = lut[i - 1] + ((speedAt(x0) + speedAt(x1)) / 2) * (x1 - x0);
  }
  const total = lut[EASE_STEPS];
  for (let i = 0; i <= EASE_STEPS; i++) lut[i] /= total;
  return lut;
})();
/** Fraction of the turn completed at time fraction x (0…1). */
export const turnEase = (x: number) => {
  const c = Math.min(1, Math.max(0, x)) * EASE_STEPS;
  const i = Math.min(EASE_STEPS - 1, Math.floor(c));
  return EASE_LUT[i] + (EASE_LUT[i + 1] - EASE_LUT[i]) * (c - i);
};

/** Rocket height for a viewport. */
export const rocketHeight = (w: number, h: number) => Math.round(Math.min(132, Math.max(72, Math.min(w, h) * 0.14)));

/** Keep the part of a convex polygon with sign·(s − p) ≥ 0 (Sutherland–Hodgman, one edge). */
export function clipPoly(poly: Vtx[], A: Pt, u: Pt, p: number, sign: 1 | -1): Vtx[] {
  const out: Vtx[] = [];
  const f = (v: Pt) => sign * ((v.x - A.x) * u.x + (v.y - A.y) * u.y - p);
  for (let i = 0; i < poly.length; i++) {
    const a = poly[i];
    const b = poly[(i + 1) % poly.length];
    const fa = f(a);
    const fb = f(b);
    if (fa >= 0) out.push(a);
    if ((fa >= 0) !== (fb >= 0)) {
      const t = fa / (fa - fb);
      out.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, crease: true });
    }
  }
  return out;
}

export function polyArea(poly: Pt[]): number {
  let a = 0;
  for (let i = 0; i < poly.length; i++) {
    const p = poly[i];
    const q = poly[(i + 1) % poly.length];
    a += p.x * q.y - q.x * p.y;
  }
  return Math.abs(a) / 2;
}

export function turnFrame(time: number, { w, h }: TurnGeometry): TurnFrame {
  const L = Math.hypot(w, h);
  const u = { x: w / L, y: -h / L };
  const A = { x: 0, y: h };
  const t = Math.min(Math.max(time, 0), TURN.duration);
  const x = range(t, 0, TURN.turnEnd);

  // Lifted steeply at first; flattens as the turn completes.
  const k = 0.74 + 0.22 * smooth(x);
  const rh = rocketHeight(w, h);
  // Start with the whole rocket (nose ≈ 0.75·height ahead of the anchor) outside the corner.
  const pStart = -(rh * 0.85) / (1 + k);
  const pRaw = pStart + (L - pStart) * turnEase(x);
  const p = Math.max(0, pRaw);

  const view: Vtx[] = [
    { x: 0, y: 0, crease: false },
    { x: w, y: 0, crease: false },
    { x: w, y: h, crease: false },
    { x: 0, y: h, crease: false },
  ];
  const big = 4 * Math.max(w, h);
  const box: Vtx[] = [
    { x: -big, y: -big, crease: false },
    { x: w + big, y: -big, crease: false },
    { x: w + big, y: h + big, crease: false },
    { x: -big, y: h + big, crease: false },
  ];

  const sheet = clipPoly(box, A, u, p, 1);
  const revealed = p > 0 ? clipPoly(view, A, u, p, -1) : [];
  const s = (v: Pt) => (v.x - A.x) * u.x + (v.y - A.y) * u.y;
  // Fold over the crease (reflection), foreshortened by k.
  const flap: Vtx[] = revealed.map((v) => {
    const d = p - s(v);
    return { x: v.x + (1 + k) * d * u.x, y: v.y + (1 + k) * d * u.y, crease: v.crease || d < 1e-6 };
  });
  const crease = { x: A.x + p * u.x, y: A.y + p * u.y };
  const tip = { x: A.x + (1 + k) * p * u.x, y: A.y + (1 + k) * p * u.y };

  // The rocket holds the corner: before the corner lifts it is still approaching it.
  const anchor = { x: A.x + (1 + k) * pRaw * u.x, y: A.y + (1 + k) * pRaw * u.y };
  const angle = (Math.atan2(u.x, -u.y) * 180) / Math.PI; // clockwise from "nose up"
  const sAnchor = (1 + k) * pRaw;
  const visible = sAnchor > -rh && sAnchor < L + rh;

  // Restrained glow trail behind the engine, as long as the distance flown (capped).
  const exhaust = (rh * (ROCKET.h - ROCKET.anchorY)) / ROCKET.h; // anchor → end of exhaust strokes
  const trailLen = Math.min(L * 0.32, Math.max(0, sAnchor - pStart * (1 + k)));
  const back = { x: -u.x, y: -u.y };
  const tx1 = anchor.x + back.x * exhaust * 0.9;
  const ty1 = anchor.y + back.y * exhaust * 0.9;
  const trailOpacity = (1 - range(t, TURN.turnEnd - 500, TURN.turnEnd)) * smooth(range(t, 0, 180));

  return {
    u,
    L,
    p,
    k,
    sheet,
    revealed,
    flap,
    crease,
    tip,
    shadowWidth: Math.min(70, p, L * 0.05),
    rocket: { x: anchor.x, y: anchor.y, angle, height: rh, visible },
    trail: { x1: tx1, y1: ty1, x2: tx1 + back.x * trailLen, y2: ty1 + back.y * trailLen, opacity: trailOpacity },
    progress: t / TURN.duration,
  };
}

/** SVG path for a polygon, rounding the corners that are not on the crease. */
export function roundedPath(poly: Vtx[], radius: number): string {
  if (poly.length < 3) return "";
  const n = poly.length;
  const parts: string[] = [];
  for (let i = 0; i < n; i++) {
    const prev = poly[(i - 1 + n) % n];
    const v = poly[i];
    const next = poly[(i + 1) % n];
    const lp = Math.hypot(prev.x - v.x, prev.y - v.y);
    const ln = Math.hypot(next.x - v.x, next.y - v.y);
    const r = v.crease ? 0 : Math.min(radius, lp * 0.45, ln * 0.45);
    if (r < 0.5) {
      parts.push(`${i === 0 ? "M" : "L"}${v.x.toFixed(1)} ${v.y.toFixed(1)}`);
      continue;
    }
    const a = { x: v.x + ((prev.x - v.x) / lp) * r, y: v.y + ((prev.y - v.y) / lp) * r };
    const b = { x: v.x + ((next.x - v.x) / ln) * r, y: v.y + ((next.y - v.y) / ln) * r };
    parts.push(`${i === 0 ? "M" : "L"}${a.x.toFixed(1)} ${a.y.toFixed(1)}`);
    parts.push(`Q${v.x.toFixed(1)} ${v.y.toFixed(1)} ${b.x.toFixed(1)} ${b.y.toFixed(1)}`);
  }
  return parts.join("") + "Z";
}

/** CSS clip-path polygon for the still-flat sheet, shifted into the sheet element's own coords. */
export function clipPathFor(poly: Pt[], offset: Pt): string {
  if (poly.length < 3) return "polygon(0 0, 0 0, 0 0)";
  return `polygon(${poly.map((v) => `${(v.x - offset.x).toFixed(1)}px ${(v.y - offset.y).toFixed(1)}px`).join(", ")})`;
}
