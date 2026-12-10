import { describe, expect, it } from "vitest";
import { helixLayout, wrapY } from "./spiralLayout";

const opts = { cardsPerTurn: 8, turns: 10, pitch: 1.83, seed: 11 };
const H = opts.turns * opts.pitch;

describe("helixLayout", () => {
  it("is deterministic for the same seed", () => {
    expect(helixLayout(opts)).toEqual(helixLayout(opts));
  });

  it("fills whole turns, rising through the column", () => {
    const cards = helixLayout(opts);
    expect(cards).toHaveLength(80);
    for (const c of cards) {
      expect(c.y).toBeGreaterThanOrEqual(-H / 2 - 0.1);
      expect(c.y).toBeLessThan(H / 2);
    }
    expect(cards[0].y).toBeLessThan(cards[79].y);
  });

  it("repeats every turn: one turn later is one pitch higher at the same angle", () => {
    const cards = helixLayout(opts);
    const a = cards[3], b = cards[3 + opts.cardsPerTurn];
    expect(b.y - a.y).toBeCloseTo(opts.pitch, 1);
    const da = (b.angle - a.angle) % (Math.PI * 2);
    expect(Math.min(Math.abs(da), Math.PI * 2 - Math.abs(da))).toBeLessThan(0.1);
  });
});

describe("wrapY", () => {
  it("keeps values inside the column and is periodic", () => {
    expect(wrapY(0, H)).toBeCloseTo(0);
    expect(wrapY(H / 2 + 0.5, H)).toBeCloseTo(-H / 2 + 0.5);
    expect(wrapY(-H / 2 - 0.5, H)).toBeCloseTo(H / 2 - 0.5);
    expect(wrapY(1.2 + 3 * H, H)).toBeCloseTo(1.2);
  });

  it("wrapping is seamless because the column holds whole turns", () => {
    // A card leaving the top re-enters at the bottom exactly where the helix continues.
    const cards = helixLayout({ ...opts, seed: 1 });
    const top = cards[cards.length - 1];
    const nextAfterTop = top.y + opts.pitch / opts.cardsPerTurn;
    expect(wrapY(nextAfterTop, H)).toBeCloseTo(cards[0].y, 0);
  });
});
