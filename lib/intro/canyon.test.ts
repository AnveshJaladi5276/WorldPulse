import { describe, expect, it } from "vitest";
import { pathLean, pathPoint } from "./canyon";
import { CANYON_UV, LOGO_ASPECT, LS_GAP_UV, logoMeta, pxToUv } from "./logoConfig";

describe("L–S channel path", () => {
  it("maps the measured artwork points back to their UVs", () => {
    const g = pxToUv(logoMeta.gapTarget.sourcePx.x, logoMeta.gapTarget.sourcePx.y);
    expect(g.u).toBeCloseTo(LS_GAP_UV.u, 6);
    expect(g.v).toBeCloseTo(LS_GAP_UV.v, 6);
    const c = pxToUv(logoMeta.globe.sourcePx.x, logoMeta.globe.sourcePx.y);
    expect(c.u).toBeCloseTo(logoMeta.globe.u, 6);
    expect(c.v).toBeCloseTo(1 - logoMeta.globe.v, 6);
  });

  it("starts at the channel top and ends exactly on the gap target", () => {
    const a = pathPoint(CANYON_UV, 0);
    expect(a.u).toBeCloseTo(CANYON_UV[0].u, 9);
    expect(a.v).toBeCloseTo(CANYON_UV[0].v, 9);
    const b = pathPoint(CANYON_UV, 1);
    expect(b.u).toBeCloseTo(LS_GAP_UV.u, 9);
    expect(b.v).toBeCloseTo(LS_GAP_UV.v, 9);
  });

  it("runs downward without jumps, and leans right by a modest angle", () => {
    let prev = pathPoint(CANYON_UV, 0);
    for (let t = 0.005; t <= 1; t += 0.005) {
      const p = pathPoint(CANYON_UV, t);
      expect(p.v).toBeLessThan(prev.v + 1e-9);
      expect(Math.hypot(p.u - prev.u, p.v - prev.v)).toBeLessThan(0.005);
      const lean = pathLean(CANYON_UV, t, LOGO_ASPECT);
      expect(lean).toBeGreaterThan(-0.1);
      expect(lean).toBeLessThan(0.6);
      prev = p;
    }
  });
});
