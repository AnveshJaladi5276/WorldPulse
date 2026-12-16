import { describe, expect, it } from "vitest";
import { GLOBE_START_FACTOR, JOURNEY_END, STAGES, journey, logLerp } from "./journey";

const at = (t: number) => journey(t);
const samples = Array.from({ length: 900 }, (_, i) => (i / 899) * (JOURNEY_END + 0.5));

describe("arrival journey", () => {
  it("starts on the untouched code page", () => {
    const f = at(0);
    expect(f.domOpacity).toBe(1);
    expect(f.mass).toBe(0);
    expect(f.swallow).toBe(0);
    expect(f.galaxyIn).toBe(0);
    expect(f.overlay).toBe(1);
    expect(f.ui).toBe(0);
    expect(f.scene).toBe("deep");
    expect(f.globeFactor).toBeCloseTo(GLOBE_START_FACTOR);
  });

  it("ends on the dashboard exactly at rest", () => {
    const f = at(JOURNEY_END);
    expect(f.done).toBe(true);
    expect(f.overlay).toBe(0);
    expect(f.globeFactor).toBe(1);
    expect(f.ui).toBe(1);
    expect(f.mass).toBe(0);
    expect(f.galaxyIn).toBe(1);
    expect(f.scene).toBe("solar");
  });

  it("swallows the whole page, then the black hole vanishes before the Milky Way is fully there", () => {
    expect(at(STAGES.swallow[1]).swallow).toBe(1);
    expect(at(STAGES.swallow[1]).mass).toBeGreaterThan(0.5); // still there while the last of the page falls in
    expect(at(STAGES.vanish[1]).mass).toBe(0);
    expect(at(STAGES.vanish[1]).disk).toBe(0);
    expect(at(STAGES.vanish[1]).galaxyIn).toBeLessThan(0.3);
    expect(at(STAGES.galaxyIn[0]).galaxyIn).toBe(0);
    expect(at(STAGES.galaxy[0]).galaxy).toBe(0); // the flight starts once the galaxy is showing
    expect(at(STAGES.galaxy[0]).galaxyIn).toBeGreaterThan(0.4);
  });

  it("only moves forward: every progress value is monotonic", () => {
    const keys = ["swallow", "galaxyIn", "galaxy", "solar", "ui"] as const;
    for (const k of keys) {
      let prev = -1;
      for (const t of samples) {
        const v = at(t)[k];
        expect(v).toBeGreaterThanOrEqual(prev - 1e-12);
        prev = v;
      }
    }
    let prevFactor = Infinity;
    for (const t of samples) {
      expect(at(t).globeFactor).toBeLessThanOrEqual(prevFactor + 1e-12);
      prevFactor = at(t).globeFactor;
    }
  });

  it("has no jumps (continuous at every stage edge)", () => {
    const keys = ["domOpacity", "mass", "disk", "swallow", "galaxyIn", "galaxy", "glare", "flash", "solar", "overlay", "ui"] as const;
    const dt = 1e-3;
    for (const t of samples) {
      for (const k of keys) expect(Math.abs(at(t + dt)[k] - at(t)[k])).toBeLessThan(0.02);
    }
  });

  it("switches to the solar system at the height of the Sun's glare, and only then", () => {
    const peak = STAGES.glare[1];
    expect(at(peak - 0.01).scene).toBe("deep");
    expect(at(peak).scene).toBe("solar");
    expect(at(peak).glare).toBeCloseTo(1);
    expect(at(STAGES.glare[0]).glare).toBe(0);
    expect(at(STAGES.glare[2]).glare).toBe(0);
  });

  it("hands over while the dashboard globe is still far away, and shows the page only at the end", () => {
    expect(at(STAGES.handover[1]).overlay).toBe(0);
    expect(at(STAGES.handover[1]).globeFactor).toBeGreaterThan(2);
    expect(at(STAGES.handover[1]).ui).toBe(0);
  });

  it("logLerp moves through scales evenly", () => {
    expect(logLerp(1000, 1, 0)).toBeCloseTo(1000);
    expect(logLerp(1000, 1, 1)).toBeCloseTo(1);
    expect(logLerp(1000, 1, 0.5)).toBeCloseTo(Math.sqrt(1000));
    expect(logLerp(1000, 1, 2)).toBeCloseTo(1);
  });
});
