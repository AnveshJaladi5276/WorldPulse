import { describe, expect, it } from "vitest";
import { COUNTS, RADIUS, armAngle, makeGalaxy, sunPosition } from "./galaxy";

const small = { stars: 6000, dust: 800, gas: 200, local: 300 };

describe("Milky Way model", () => {
  it("is the same every time (seeded)", () => {
    const a = makeGalaxy(small);
    const b = makeGalaxy(small);
    expect(Array.from(a.stars.positions.slice(0, 30))).toEqual(Array.from(b.stars.positions.slice(0, 30)));
  });

  it("fills every buffer with finite numbers", () => {
    const g = makeGalaxy(small);
    for (const c of [g.stars, g.dust, g.gas, g.local]) {
      expect(c.positions.length).toBe(c.count * 3);
      expect(c.positions.every(Number.isFinite)).toBe(true);
      expect(c.colors.every((v) => Number.isFinite(v) && v >= 0)).toBe(true);
      expect(c.sizes.every((v) => v > 0)).toBe(true);
    }
  });

  it("is a thin disc about RADIUS across", () => {
    const g = makeGalaxy(small);
    let far = 0;
    let thick = 0;
    for (let i = 0; i < g.stars.count; i++) {
      const [x, y, z] = g.stars.positions.slice(i * 3, i * 3 + 3);
      if (Math.hypot(x, z) > RADIUS * 1.15) far++;
      if (Math.abs(y) > 4) thick++;
    }
    expect(far / g.stars.count).toBeLessThan(0.01);
    expect(thick / g.stars.count).toBeLessThan(0.01);
  });

  it("puts the Sun about halfway out, on an arm", () => {
    const [x, y, z] = sunPosition();
    const r = Math.hypot(x, z);
    expect(r / RADIUS).toBeGreaterThan(0.45);
    expect(r / RADIUS).toBeLessThan(0.6);
    expect(y).toBe(0);
    const onArm = Math.atan2(z, x) - armAngle(2, r);
    expect(Math.abs(Math.sin(onArm))).toBeLessThan(1e-9);
  });

  it("crowds the solar neighbourhood around the Sun", () => {
    const g = makeGalaxy(small);
    const [sx, sy, sz] = g.sun;
    let near = 0;
    for (let i = 0; i < g.local.count; i++) {
      const d = Math.hypot(g.local.positions[i * 3] - sx, g.local.positions[i * 3 + 1] - sy, g.local.positions[i * 3 + 2] - sz);
      expect(d).toBeLessThan(5.1);
      if (d < 1) near++;
    }
    expect(near / g.local.count).toBeGreaterThan(0.3);
  });

  it("uses fewer points on phones", () => {
    expect(COUNTS.low.stars).toBeLessThan(COUNTS.high.stars / 2);
  });
});
