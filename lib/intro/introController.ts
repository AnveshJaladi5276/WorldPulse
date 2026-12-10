import { clamp01, damp } from "./easing";
import { SEQ_TOTAL } from "./timeline";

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
 * Turns raw scroll/touch/key input into one smoothed progress value and the completion
 * sequence. No DOM or three.js here, so it is unit-tested directly.
 *
 * - Input pushes `target`; the visible `p` eases toward it.
 * - If input stops before the end, `target` slowly relaxes back to 0 (the camera pulls out).
 * - Reaching the end completes the intro: input is ignored and `sinceComplete` counts up,
 *   driving the hold → dive → login sequence.
 */
export class IntroController {
  target = 0;
  p = 0;
  /** Smoothed rate of change of `p` per second: >0 while scrolling in, <0 while relaxing. */
  velocity = 0;
  complete = false;
  sinceComplete = 0;
  private sinceInput = Infinity;

  push(delta: number) {
    if (this.complete || !Number.isFinite(delta) || delta === 0) return;
    this.target = clamp01(this.target + delta);
    this.sinceInput = 0;
  }

  update(rawDt: number) {
    const dt = Math.min(Math.max(rawDt, 0), 0.1);
    if (dt === 0) return;
    this.sinceInput += dt;

    if (!this.complete) {
      if (this.target >= 1 && this.p > 0.995) {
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

    if (this.complete) this.sinceComplete += dt;
  }

  /** Jump straight to the login (skip link). */
  skip() {
    this.complete = true;
    this.p = this.target = 1;
    this.velocity = 0;
    this.sinceComplete = SEQ_TOTAL;
  }

  /** Back to the opening spiral (replay). */
  reset() {
    this.complete = false;
    this.p = this.target = 0;
    this.velocity = 0;
    this.sinceComplete = 0;
    this.sinceInput = Infinity;
  }
}
