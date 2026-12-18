import { describe, expect, it } from "vitest";
import { createSpin, landingProgress, releaseSeek, SEEK, seekPhase, startSeek, stepSpin } from "./spin";
import { COUNTRY_POINTS, facingAngle, surfaceVector } from "./countryPoints";
import { DEMO_STORIES } from "../data/demoStories";
import { COUNTRIES } from "../data/geography";

const TAU = Math.PI * 2;
const wrap = (a: number) => (((a % TAU) + TAU) % TAU);
function run(s: ReturnType<typeof createSpin>, seconds: number, dt = 1 / 60) {
  const speeds: number[] = [];
  for (let t = 0; t < seconds; t += dt) {
    const before = s.angle;
    stepSpin(s, dt, 100 + t);
    speeds.push((s.angle - before) / dt);
  }
  return speeds;
}

describe("search spin", () => {
  it("spins up fast, then lands exactly on the target and stays there", () => {
    const s = createSpin(3.75);
    startSeek(s, 1.234);
    expect(seekPhase(s)).toBe("spinup");
    run(s, SEEK.minSpinUp * 0.95);
    expect(s.speed).toBeGreaterThan(SEEK.fast * 0.9);
    const speeds = run(s, 3);
    expect(seekPhase(s)).toBe("landed");
    expect(wrap(s.angle)).toBeCloseTo(wrap(1.234), 6);
    // never turns backwards, and slows down without a jump at the end
    expect(Math.min(...speeds)).toBeGreaterThanOrEqual(-1e-6);
    run(s, 5);
    expect(wrap(s.angle)).toBeCloseTo(wrap(1.234), 6);
    expect(landingProgress(s)).toBe(1);
  });

  it("the whole search spin takes 2–3 s, about one and a half to two and a half turns", () => {
    for (const target of [0, 1, 2, 3, 4, 5, 6]) {
      const s = createSpin(0.7);
      startSeek(s, target);
      let t = 0;
      while (seekPhase(s) !== "landed" && t < 10) {
        stepSpin(s, 1 / 60, 100 + t);
        t += 1 / 60;
      }
      expect(t).toBeGreaterThanOrEqual(2);
      expect(t).toBeLessThanOrEqual(3);
      const turns = (s.angle - 0.7) / TAU;
      expect(turns).toBeGreaterThan(1);
      expect(turns).toBeLessThan(3);
    }
  });

  it("once it starts slowing down it never speeds up again", () => {
    for (const target of [0.3, 2.1, 4.4, 5.9]) {
      const s = createSpin(1.1);
      startSeek(s, target);
      let last = Infinity;
      for (let t = 0; t < 3.5; t += 1 / 60) {
        stepSpin(s, 1 / 60, 100 + t);
        if (seekPhase(s) === "land") {
          expect(s.speed).toBeLessThanOrEqual(last + 1e-9);
          last = s.speed;
        }
      }
      expect(seekPhase(s)).toBe("landed");
    }
  });

  it("speed is continuous when landing starts", () => {
    const s = createSpin(0);
    startSeek(s, 2);
    const speeds = run(s, 2.2);
    // no jump bigger than the spin-up's own steepest frame (fast / rampTau per second)
    const maxStep = (SEEK.fast / SEEK.rampTau / 60) * 1.05;
    for (let i = 1; i < speeds.length; i++) expect(Math.abs(speeds[i] - speeds[i - 1])).toBeLessThan(maxStep);
  });

  it("reduced motion turns the short way, with no fast spin", () => {
    const s = createSpin(0.2);
    startSeek(s, -0.5 + TAU * 3, true);
    expect(seekPhase(s)).toBe("land");
    const speeds = run(s, SEEK.turn + 0.1);
    expect(Math.max(...speeds.map(Math.abs))).toBeLessThan(1.5);
    expect(s.angle).toBeCloseTo(-0.5, 6);
  });

  it("with no result it slows down and then rotates as usual once released", () => {
    const s = createSpin(0);
    startSeek(s, null);
    run(s, 3);
    expect(seekPhase(s)).toBe("idle");
    run(s, 8);
    expect(s.speed).toBeGreaterThan(0.02);
  });

  it("release lets Earth turn again", () => {
    const s = createSpin(0);
    startSeek(s, 1, true);
    run(s, 2);
    expect(seekPhase(s)).toBe("landed");
    releaseSeek(s);
    run(s, 6);
    expect(s.speed).toBeGreaterThan(0.02);
  });
});

describe("country points", () => {
  it("covers every country that has a story (others have no point, so the globe never pins a guess)", () => {
    const used = new Set(DEMO_STORIES.flatMap((s) => s.countries));
    for (const c of COUNTRIES) if (used.has(c.code)) expect(COUNTRY_POINTS[c.code], c.code).toBeDefined();
  });

  it("turning to the facing angle brings each country to the front", () => {
    const front = [0, 0, 1];
    for (const [lat, lon] of Object.values(COUNTRY_POINTS)) {
      const p = surfaceVector(lat, lon);
      const a = facingAngle(p, front);
      // rotate about y by a: x' = x cos a + z sin a, z' = -x sin a + z cos a
      const z = -p[0] * Math.sin(a) + p[2] * Math.cos(a);
      const x = p[0] * Math.cos(a) + p[2] * Math.sin(a);
      expect(x).toBeCloseTo(0, 9);
      expect(z).toBeCloseTo(Math.cos((lat * Math.PI) / 180), 9);
    }
  });
});
