import { clamp01, damp } from "./easing";

/** Tuning for how the intro responds to scrolling. */
export const CONTROL = {
  /** Seconds without input before an unfinished scroll starts to relax back. */
  idleDelay: 0.55,
  /** Relax speed toward the start (higher = faster). Low, so it drifts back slowly. */
  relax: 0.85,
  /** How quickly the visible progress follows input (smoothing). */
  follow: 6,
} as const;

/**
 * Turns raw scroll/touch/key input into one smoothed progress value. No DOM or three.js here,
 * so it is unit-tested directly.
 *
 * - Only scrolling UP moves forward (scrolling down is ignored): `target` grows by the scroll
 *   amount and the visible `p` eases toward it. The signed amount is kept (`scrollRate`) so the spiral
 *   can move with the scroll.
 * - If input stops before the end, `target` slowly relaxes back to 0 (the camera pulls out).
 * - Reaching the end completes the intro (login open); further scrolling is ignored.
 */
export class IntroController {
  target = 0;
  p = 0;
  /** Smoothed rate of change of `p` per second: >0 while scrolling in, <0 while relaxing back. */
  velocity = 0;
  /** Smoothed signed scroll input per second: >0 scrolling down, <0 scrolling up. */
  scrollRate = 0;
  complete = false;
  private sinceInput = Infinity;
  private pendingScroll = 0;

  /** Scroll input in progress units; the sign is the scroll direction (+ down, − up). */
  push(delta: number) {
    // Scrolling down (delta > 0) does nothing.
    if (!Number.isFinite(delta) || delta >= 0 || this.complete) return;
    this.target = clamp01(this.target - delta);
    this.pendingScroll += delta;
    this.sinceInput = 0;
  }

  update(rawDt: number) {
    const dt = Math.min(Math.max(rawDt, 0), 0.1);
    if (dt === 0) return;
    this.sinceInput += dt;

    if (!this.complete) {
      if (this.target >= 1 && this.p > 0.999) {
        this.complete = true;
        this.p = this.target = 1;
      } else if (this.sinceInput > CONTROL.idleDelay && this.target < 1) {
        this.target = damp(this.target, 0, CONTROL.relax, dt);
        if (this.target < 1e-4) this.target = 0;
      }
    }

    const prev = this.p;
    this.p = damp(this.p, this.target, CONTROL.follow, dt);
    if (Math.abs(this.p - this.target) < 1e-5) this.p = this.target;
    this.velocity = damp(this.velocity, (this.p - prev) / dt, 8, dt);
    this.scrollRate = damp(this.scrollRate, this.pendingScroll / dt, 8, dt);
    this.pendingScroll = 0;
  }

  /** Jump straight to the login (skip link). */
  skip() {
    this.complete = true;
    this.p = this.target = 1;
    this.velocity = 0;
    this.scrollRate = 0;
  }

  /** Back to the opening spiral (replay). */
  reset() {
    this.complete = false;
    this.p = this.target = 0;
    this.velocity = 0;
    this.scrollRate = 0;
    this.pendingScroll = 0;
    this.sinceInput = Infinity;
  }
}
