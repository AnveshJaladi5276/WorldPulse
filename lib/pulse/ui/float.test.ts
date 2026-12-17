import { describe, expect, it } from "vitest";
import { floatStyle } from "./float";

const num = (v: unknown) => parseFloat(String(v));

describe("floatStyle", () => {
  it("is stable for the same panel", () => {
    expect(floatStyle("headlines-title", 3)).toEqual(floatStyle("headlines-title", 3));
  });

  it("stays subtle: 9–13 s cycles and at most 3.5 px of travel", () => {
    for (const key of ["snapshot", "headlines-title", "breaking-title", "streak-title", "trending-title", "regions-title", "cats-title", "x", ""]) {
      for (const depth of [1, 2, 3] as const) {
        const s = floatStyle(key, depth) as Record<string, string>;
        expect(num(s["--float-dur"])).toBeGreaterThanOrEqual(9);
        expect(num(s["--float-dur"])).toBeLessThan(13);
        expect(num(s["--float-delay"])).toBeLessThanOrEqual(0);
        expect(num(s["--float-amp"])).toBeGreaterThan(1);
        expect(num(s["--float-amp"])).toBeLessThanOrEqual(3.5);
      }
    }
  });

  it("gives neighbouring panels different timings", () => {
    const durs = new Set(["snapshot", "headlines-title", "breaking-title", "trending-title", "regions-title"].map((k) => (floatStyle(k) as Record<string, string>)["--float-dur"]));
    expect(durs.size).toBeGreaterThan(3);
  });
});
