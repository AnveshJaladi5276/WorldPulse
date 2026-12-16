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

export interface SpinState {
  /** Accumulated rotation about Earth's axis (radians). */
  angle: number;
  /** Current angular speed (rad/s). */
  speed: number;
  interacting: boolean;
  /** Clock time (s) until which rotation stays paused after an interaction. */
  holdUntil: number;
}

export function createSpin(angle = 0): SpinState {
  return { angle, speed: SPIN.speed, interacting: false, holdUntil: 0 };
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
