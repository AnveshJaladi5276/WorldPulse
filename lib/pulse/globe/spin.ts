/**
 * Earth's automatic west→east rotation, paused while the user drags and eased back in afterwards.
 * Pure and frame-rate independent, so it can be unit-tested.
 */
export const SPIN = {
  /** Radians per second: one full turn in about three minutes, calm rather than spinning. */
  speed: 0.034,
  /** Seconds after the user lets go before rotation starts again. */
  resumeDelay: 2.2,
  /** Time constant (s) for easing the speed up or down: no sudden jumps. */
  ease: 0.9,
} as const;

/**
 * Search on the globe: spin up fast, then slow down and stop with a chosen angle facing the viewer.
 * The whole spin takes 2–3 s: at least `minSpinUp` of fast spin, then the slow-down starts at the
 * moment a `land`-second slow-down ends exactly on the target (that moment comes round once per
 * turn, so within about a second), and the globe only ever slows down from there.
 */
export const SEEK = {
  /** Fast spin while "searching" (rad/s): about a turn every 0.42 s. */
  fast: 15,
  /** Shortest fast spin before the slow-down may start (s). */
  minSpinUp: 0.7,
  /** Safety net: start slowing by then whatever happens (s). */
  maxSpinUp: 1.7,
  /** Time constant (s) of the spin-up: a quick kick, not a slow wind-up. */
  rampTau: 0.15,
  /** Seconds to slow down from the fast spin and stop on the target. */
  land: 1.35,
  /** Seconds for a direct turn (reduced motion, or moving between results). */
  turn: 1.3,
} as const;

export interface Seek {
  phase: "spinup" | "land";
  /** Seconds into the current phase. */
  t: number;
  /** Angle to end on (any multiple of 2π is fine); null = just slow down and carry on. */
  target: number | null;
  /** Landing curve: start angle, distance, start speed × duration, duration. */
  a0: number;
  dist: number;
  m0: number;
  dur: number;
}

export interface SpinState {
  /** Accumulated rotation about Earth's axis (radians). */
  angle: number;
  /** Current angular speed (rad/s). */
  speed: number;
  interacting: boolean;
  /** Clock time (s) until which rotation stays paused after an interaction. */
  holdUntil: number;
  /** A search spin in progress. */
  seek: Seek | null;
  /** After landing on a result Earth stays put (still draggable) until released. */
  pinned: boolean;
}

export function createSpin(angle = 0): SpinState {
  return { angle, speed: SPIN.speed, interacting: false, holdUntil: 0, seek: null, pinned: false };
}

const TAU = Math.PI * 2;

/**
 * Starts a search spin. `direct` (reduced motion, or hopping between results) skips the fast spin
 * and turns the shortest way to the target.
 */
export function startSeek(s: SpinState, target: number | null, direct = false) {
  s.pinned = false;
  s.interacting = false;
  if (direct) beginLanding(s, target, true);
  else s.seek = { phase: "spinup", t: 0, target, a0: s.angle, dist: 0, m0: 0, dur: 0 };
}

/**
 * Slow-down shape: the landing covers `LAND_RATIO · v0 · duration`. Between 1/3 and 1/2 the Hermite
 * curve's speed falls all the way from v0 to 0 without ever rising or reversing; 0.42 also eases
 * gently into the stop.
 */
const LAND_RATIO = 0.42;

/** How far a slow-down from the current speed travels, wrapped onto the target. */
function landingDistance(s: SpinState, target: number) {
  const want = LAND_RATIO * s.speed * SEEK.land;
  const d = target - s.angle;
  return d - TAU * Math.round((d - want) / TAU);
}

function beginLanding(s: SpinState, target: number | null, direct: boolean, dist?: number) {
  if (direct) {
    let d = target === null ? 0 : (((target - s.angle) % TAU) + TAU) % TAU; // shortest way round
    if (d > Math.PI) d -= TAU;
    s.seek = { phase: "land", t: 0, target, a0: s.angle, dist: d, m0: 0, dur: SEEK.turn };
    return;
  }
  const v0 = Math.max(1e-3, s.speed);
  const d = dist ?? LAND_RATIO * v0 * SEEK.land;
  // Duration that keeps the curve's shape for this distance (≈ SEEK.land).
  const dur = Math.max(0.2, d / (LAND_RATIO * v0));
  s.seek = { phase: "land", t: 0, target, a0: s.angle, dist: d, m0: v0 * dur, dur };
}

/** Releases Earth after a search: it eases back into its usual slow rotation. */
export function releaseSeek(s: SpinState) {
  s.seek = null;
  s.pinned = false;
}

/** Where a search spin is: idle, spinning, landing, or landed (pinned on a result). */
export function seekPhase(s: SpinState): "idle" | "spinup" | "land" | "landed" {
  return s.seek ? s.seek.phase : s.pinned ? "landed" : "idle";
}

/** Progress (0..1) of the landing curve, eased, for moving the camera along with it. */
export function landingProgress(s: SpinState): number {
  if (!s.seek || s.seek.phase !== "land") return s.pinned ? 1 : 0;
  const u = Math.min(1, s.seek.t / s.seek.dur);
  return u * u * (3 - 2 * u);
}

export function beginInteraction(s: SpinState) {
  s.interacting = true;
}

export function endInteraction(s: SpinState, now: number) {
  s.interacting = false;
  s.holdUntil = now + SPIN.resumeDelay;
}

/** Advances the spin by `dt` seconds at clock time `now`. `still` (reduced motion) keeps Earth still. */
export function stepSpin(s: SpinState, dt: number, now: number, still = false) {
  const dtc = Math.min(Math.max(dt, 0), 0.1); // a stalled tab must not jump the globe
  const k = s.seek;
  if (k) {
    k.t += dtc;
    if (k.phase === "spinup") {
      s.speed += (SEEK.fast - s.speed) * (1 - Math.exp(-dtc / SEEK.rampTau));
      s.angle += s.speed * dtc;
      if (k.t >= SEEK.minSpinUp) {
        if (k.target === null) beginLanding(s, null, false);
        else {
          // Start slowing when a standard slow-down would end on the target (or at the latest).
          const d = landingDistance(s, k.target);
          const want = LAND_RATIO * s.speed * SEEK.land;
          if (Math.abs(d - want) <= s.speed * dtc || k.t >= SEEK.maxSpinUp) beginLanding(s, k.target, false, d > 0.2 ? d : d + TAU);
        }
      }
      return;
    }
    // Cubic Hermite from (a0, speed v0) to (a0 + dist, speed 0): smooth, no overshoot.
    const u = Math.min(1, k.t / k.dur);
    const h10 = u * u * u - 2 * u * u + u;
    const h11 = -2 * u * u * u + 3 * u * u;
    s.angle = k.a0 + h10 * k.m0 + h11 * k.dist;
    s.speed = ((3 * u * u - 4 * u + 1) * k.m0 + (-6 * u * u + 6 * u) * k.dist) / k.dur;
    if (u >= 1) {
      s.seek = null;
      s.speed = 0;
      s.pinned = k.target !== null;
    }
    return;
  }
  if (s.pinned) {
    s.speed = 0;
    return;
  }
  const target = still || s.interacting || now < s.holdUntil ? 0 : SPIN.speed;
  s.speed += (target - s.speed) * (1 - Math.exp(-dtc / SPIN.ease));
  if (Math.abs(s.speed) < 2e-4 && target === 0) s.speed = 0; // settle fully: under 1% of cruising speed
  s.angle += s.speed * dtc;
}

/**
 * Camera distance that makes a unit-radius globe fill `fill` of the viewport's shorter side
 * (exact for a sphere under perspective).
 */
export function fitDistance(fovDeg: number, aspect: number, fill: number) {
  const halfV = (fovDeg * Math.PI) / 360;
  const halfShort = aspect >= 1 ? halfV : Math.atan(Math.tan(halfV) * aspect);
  return 1 / Math.sin(halfShort * fill);
}
