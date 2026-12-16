import { describe, expect, it } from "vitest";
import { MAX_STARS, SPIN_PERIOD, makeMeteor, makeSky, meteorAt, nextMeteorDelay, seeded, skyAngle, starPosition, twinkle } from "./sky";

const visibleAt = (w: number, h: number, angle: number) => {
  const sky = makeSky(w, h);
  return sky.stars.filter((s) => {
    const p = starPosition(sky, s, angle);
    return p.x >= 0 && p.x <= w && p.y >= 0 && p.y <= h;
  });
};

describe("night sky", () => {
  it("never explodes on a zero-size or odd canvas (a page being removed measures 0×0)", () => {
    for (const [w, h] of [[0, 0], [0, 720], [1280, 0], [NaN, NaN], [1, 1], [8000, 8000]]) {
      const sky = makeSky(w, h);
      expect(sky.stars.length).toBeLessThanOrEqual(MAX_STARS);
      expect(Number.isFinite(sky.rMax)).toBe(true);
    }
  });

  it("is the same for the same screen (both pages show the same stars)", () => {
    expect(makeSky(1280, 720)).toEqual(makeSky(1280, 720));
  });

  for (const [name, w, h] of [["desktop", 1280, 720], ["phone", 375, 812]] as const) {
    it(`${name}: fills the screen evenly at every point of its turn`, () => {
      for (const angle of [0, 1, 2.5, 4, 5.5]) {
        const n = visibleAt(w, h, angle).length;
        expect(n).toBeGreaterThan(130);
        expect(n).toBeLessThan(700);
      }
    });

    it(`${name}: has many faint stars, a few bright ones, and several colours`, () => {
      const stars = visibleAt(w, h, 0);
      const bright = stars.filter((s) => s.alpha > 0.7).length;
      const faint = stars.filter((s) => s.alpha < 0.35).length;
      expect(faint).toBeGreaterThan(bright * 4);
      expect(bright).toBeGreaterThan(0);
      expect(new Set(stars.map((s) => s.color)).size).toBeGreaterThanOrEqual(4);
    });
  }

  it("turns slowly and smoothly: stars drift a few pixels per second, never jump", () => {
    const sky = makeSky(1280, 720);
    const s = sky.stars[0];
    for (let ms = 0; ms < 20_000; ms += 1000) {
      const a = starPosition(sky, s, skyAngle(ms));
      const b = starPosition(sky, s, skyAngle(ms + 1000));
      const step = Math.hypot(b.x - a.x, b.y - a.y);
      expect(step).toBeGreaterThan(0);
      expect(step).toBeLessThan(6);
    }
    expect(skyAngle(SPIN_PERIOD * 1000)).toBeCloseTo(skyAngle(0), 9);
  });

  it("twinkles irregularly, more for bright stars and low in the sky, never vanishing", () => {
    const sky = makeSky(1280, 720);
    const bright = sky.stars.find((s) => s.alpha > 0.8)!;
    const faint = sky.stars.find((s) => s.alpha < 0.25)!;
    const spread = (s: typeof bright, y: number) => {
      let lo = Infinity, hi = -Infinity;
      for (let t = 0; t < 10; t += 0.01) {
        const v = twinkle(s, t, y, 720);
        lo = Math.min(lo, v);
        hi = Math.max(hi, v);
      }
      return { lo, hi, range: hi - lo };
    };
    expect(spread(bright, 360).range).toBeGreaterThan(spread(faint, 360).range);
    expect(spread(bright, 700).range).toBeGreaterThan(spread(bright, 10).range);
    expect(spread(bright, 700).lo).toBeGreaterThanOrEqual(0.15);
  });

  it("sends frequent shooting stars that streak down at a slant and burn out", () => {
    const rnd = seeded(7);
    let total = 0;
    for (let i = 0; i < 200; i++) total += nextMeteorDelay(rnd);
    expect(total / 200).toBeLessThan(2); // on average more than one every two seconds
    let fireballs = 0;
    for (let i = 0; i < 200; i++) {
      const m = makeMeteor(rnd, 1280, 720);
      if (m.fireball) fireballs++;
      expect(m.dy).toBeGreaterThan(0.2);
      const mid = meteorAt(m, m.life / 2)!;
      expect(mid.alpha).toBeGreaterThan(0);
      expect(mid.head.y).toBeGreaterThan(m.y);
      expect(Math.hypot(mid.head.x - mid.tail.x, mid.head.y - mid.tail.y)).toBeLessThanOrEqual(m.tail + 1e-6);
      expect(meteorAt(m, m.life + 0.01)).toBeNull();
      expect(meteorAt(m, m.life)!.alpha).toBeCloseTo(0, 6);
    }
    expect(fireballs).toBeGreaterThan(0);
    expect(fireballs).toBeLessThan(50);
  });
});
