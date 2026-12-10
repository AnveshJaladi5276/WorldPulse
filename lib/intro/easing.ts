export const clamp01 = (x: number) => (x < 0 ? 0 : x > 1 ? 1 : x);

/** Maps x from [a, b] to [0, 1], clamped. */
export const range = (x: number, a: number, b: number) => clamp01((x - a) / (b - a));

export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;

export const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
export const easeInCubic = (t: number) => t * t * t;
export const easeOutCubic = (t: number) => 1 - Math.pow(1 - t, 3);
export const easeInOutSine = (t: number) => (1 - Math.cos(Math.PI * t)) / 2;

/**
 * Frame-rate independent exponential smoothing: moves `current` toward `target` so that the
 * remaining distance shrinks by the same fraction per second at any frame rate.
 */
export function damp(current: number, target: number, lambda: number, dt: number): number {
  return lerp(current, target, 1 - Math.exp(-lambda * dt));
}
