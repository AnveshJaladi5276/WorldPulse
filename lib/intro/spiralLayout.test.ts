import { describe, expect, it } from "vitest";
import { spiralLayout } from "./spiralLayout";

const opts = { count: 49, radius: 10.6, turns: 2, pitch: 3, cardWidth: 2.45, phase: Math.PI, seed: 11 };

describe("spiralLayout", () => {
  it("is deterministic for the same seed", () => {
    expect(spiralLayout(opts)).toEqual(spiralLayout(opts));
  });

  it("places one card per image, rising from bottom to top", () => {
    const cards = spiralLayout(opts);
    expect(cards).toHaveLength(49);
    expect(cards[0].position[1]).toBeLessThan(cards[48].position[1]);
    expect(cards[0].t).toBe(0);
    expect(cards[48].t).toBe(1);
  });

  it("keeps every card near the helix radius", () => {
    for (const c of spiralLayout(opts)) {
      const r = Math.hypot(c.position[0], c.position[2]);
      expect(r).toBeGreaterThan(opts.radius * 0.94);
      expect(r).toBeLessThan(opts.radius * 1.06);
    }
  });

  it("with phase π, both ends of the helix sit behind the centre (negative z)", () => {
    const cards = spiralLayout(opts);
    expect(cards[0].position[2]).toBeLessThan(0);
    expect(cards[48].position[2]).toBeLessThan(0);
  });
});
