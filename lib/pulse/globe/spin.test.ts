import { describe, expect, it } from "vitest";
import { SPIN, beginInteraction, createSpin, endInteraction, fitDistance, stepSpin } from "./spin";

const run = (s: ReturnType<typeof createSpin>, from: number, seconds: number, still = false) => {
  let t = from;
  for (let i = 0; i < seconds * 60; i++) {
    t += 1 / 60;
    stepSpin(s, 1 / 60, t, still);
  }
  return t;
};

describe("Earth spin", () => {
  it("turns west→east (positive angle) at a calm, steady speed", () => {
    const s = createSpin();
    run(s, 0, 10);
    expect(s.angle).toBeGreaterThan(0);
    expect(s.angle).toBeCloseTo(SPIN.speed * 10, 3);
    expect((2 * Math.PI) / SPIN.speed).toBeGreaterThan(120); // a full turn takes minutes, not seconds
  });
  it("eases to a stop while the user drags (no jump)", () => {
    const s = createSpin();
    beginInteraction(s);
    const before = s.speed;
    stepSpin(s, 1 / 60, 1 / 60);
    expect(s.speed).toBeLessThan(before);
    expect(before - s.speed).toBeLessThan(0.002);
    run(s, 0, 6);
    expect(s.speed).toBe(0);
  });
  it("stays paused for the resume delay after release, then eases back to full speed", () => {
    const s = createSpin();
    beginInteraction(s);
    let t = run(s, 0, 5);
    endInteraction(s, t);
    t = run(s, t, SPIN.resumeDelay - 0.2);
    expect(s.speed).toBe(0);
    t = run(s, t, 0.5);
    expect(s.speed).toBeGreaterThan(0);
    expect(s.speed).toBeLessThan(SPIN.speed * 0.5);
    run(s, t, 8);
    expect(s.speed).toBeCloseTo(SPIN.speed, 4);
  });
  it("keeps Earth still with reduced motion", () => {
    const s = createSpin(1);
    run(s, 0, 10, true);
    expect(s.speed).toBe(0);
    expect(s.angle).toBeLessThan(1 + SPIN.speed * SPIN.ease * 1.1);
  });
  it("does not jump after a stalled frame", () => {
    const s = createSpin();
    stepSpin(s, 5, 5);
    expect(s.angle).toBeLessThanOrEqual(SPIN.speed * 0.1 + 1e-9);
  });
  it("fits the globe to the shorter side of the screen", () => {
    const wide = fitDistance(35, 16 / 9, 0.84);
    const tall = fitDistance(35, 9 / 19.5, 0.94);
    expect(tall).toBeGreaterThan(wide);
    // projected angular radius matches the requested fill
    expect(Math.asin(1 / wide)).toBeCloseTo(((35 * Math.PI) / 360) * 0.84, 6);
  });
});
