import { describe, expect, it, vi } from "vitest";
import { fillCode, formatCountdown, maskEmail } from "./format";
import { FLIGHT, flightFrame, rocketU, type FlightGeometry } from "./rocketFlight";
import { DemoAuthClient } from "./demoClient";
import { FastApiAuthClient } from "./fastApiClient";

describe("maskEmail", () => {
  it("keeps the first and last character of the name and the whole domain", () => {
    expect(maskEmail("anvesh6@gmail.com")).toBe("a•••••6@gmail.com");
    expect(maskEmail("  bo@x.org ")).toBe("b•••••o@x.org");
  });
  it("never reveals the name length and copes with odd input", () => {
    expect(maskEmail("a@x.io")).toBe("a•••••@x.io");
    expect(maskEmail("averyveryverylongname@x.io")).toBe("a•••••e@x.io");
    expect(maskEmail("no-at-sign")).toBe("no-at-sign");
  });
});

describe("fillCode (six code boxes)", () => {
  const empty = ["", "", "", "", "", ""];
  it("types one digit and moves to the next box", () => {
    expect(fillCode(empty, 0, "4")).toEqual({ digits: ["4", "", "", "", "", ""], focus: 1 });
  });
  it("ignores anything that is not a digit", () => {
    expect(fillCode(empty, 2, "a")).toEqual({ digits: empty, focus: 2 });
  });
  it("a pasted full code fills every box, wherever it is pasted", () => {
    expect(fillCode(empty, 3, "12-34 56")).toEqual({ digits: ["1", "2", "3", "4", "5", "6"], focus: 5 });
  });
  it("a partial paste fills from the current box and stops at the end", () => {
    expect(fillCode(empty, 4, "789").digits).toEqual(["", "", "", "", "7", "8"]);
  });
});

describe("formatCountdown", () => {
  it("formats seconds", () => {
    expect(formatCountdown(57)).toBe("57s");
    expect(formatCountdown(0.2)).toBe("1s");
    expect(formatCountdown(65)).toBe("1:05");
    expect(formatCountdown(-3)).toBe("0s");
  });
});

describe("rocket flight", () => {
  const sizes: [string, number, number][] = [
    ["desktop", 1440, 900],
    ["tablet", 820, 1180],
    ["phone", 375, 812],
  ];
  for (const [name, w, h] of sizes) {
    const g: FlightGeometry = { w, h, target: { x: w * 0.55, y: h * 0.2, width: Math.min(420, w - 32), height: 460 } };

    it(`${name}: rocket starts off-screen bottom-left and leaves off-screen top-right`, () => {
      const a = flightFrame(0, g).rocket;
      expect(a.x).toBeLessThan(0);
      expect(a.y).toBeGreaterThan(h);
      const b = flightFrame(FLIGHT.rocketEnd, g).rocket;
      expect(b.x - b.size).toBeGreaterThan(w);
      expect(b.y + b.size).toBeLessThan(0);
    });

    it(`${name}: rocket always points up and to the right along its path`, () => {
      for (let t = 0; t <= FLIGHT.rocketEnd; t += 50) {
        const deg = (flightFrame(t, g).rocket.angle * 180) / Math.PI;
        expect(deg).toBeLessThan(0);
        expect(deg).toBeGreaterThan(-90);
      }
    });

    it(`${name}: panel enters from outside, rides with the rocket, then lands exactly in place`, () => {
      const start = flightFrame(0, g).panel;
      const cx = g.target.x + g.target.width / 2 + start.tx;
      const cy = g.target.y + g.target.height / 2 + start.ty;
      const halfW = (g.target.width / 2) * start.scale;
      const halfH = (g.target.height / 2) * start.scale;
      expect(cx + halfW < 0 || cy - halfH > h).toBe(true);
      // While carried it stays close behind the rocket.
      const mid = flightFrame(450, g);
      const pcx = g.target.x + g.target.width / 2 + mid.panel.tx;
      const pcy = g.target.y + g.target.height / 2 + mid.panel.ty;
      expect(Math.hypot(mid.rocket.x - pcx, mid.rocket.y - pcy)).toBeLessThan(Math.max(w, h) * 0.45);
      expect(mid.panel.rotate).toBeLessThan(0);
      expect(mid.streak.opacity).toBeGreaterThan(0.5);
      const end = flightFrame(FLIGHT.duration, g);
      expect(end.panel).toMatchObject({ tx: 0, ty: 0, scale: 1, rotate: 0, tiltX: 0, tiltY: 0, opacity: 1, glow: 0 });
      expect(end.streak.opacity).toBe(0);
      expect(end.outgoing.opacity).toBe(0);
      expect(end.brandOpacity).toBeCloseTo(1, 5);
      expect(end.done).toBe(true);
    });

    it(`${name}: moves smoothly (no jumps between frames)`, () => {
      let prev = flightFrame(0, g);
      for (let t = 8; t <= FLIGHT.duration; t += 8) {
        const f = flightFrame(t, g);
        expect(Math.hypot(f.rocket.x - prev.rocket.x, f.rocket.y - prev.rocket.y)).toBeLessThan(Math.max(w, h) * 0.02);
        expect(Math.hypot(f.panel.tx - prev.panel.tx, f.panel.ty - prev.panel.ty)).toBeLessThan(Math.max(w, h) * 0.02);
        expect(Math.abs(f.panel.scale - prev.panel.scale)).toBeLessThan(0.02);
        prev = f;
      }
    });

    it(`${name}: rocket keeps the same size for the whole flight`, () => {
      expect(flightFrame(0, g).rocket.size).toBe(flightFrame(1200, g).rocket.size);
    });
  }

  it("launch: starts from rest, speed is continuous, reaches the end", () => {
    expect(rocketU(0)).toBe(0);
    expect(rocketU(FLIGHT.rocketEnd)).toBeCloseTo(1, 10);
    let prevStep = 0;
    for (let t = 10; t <= FLIGHT.rocketEnd; t += 10) {
      const step = rocketU(t) - rocketU(t - 10);
      expect(step).toBeGreaterThanOrEqual(prevStep - 1e-9);
      prevStep = step;
    }
  });
});

describe("demo auth client", () => {
  it("issues a random 6-digit code and verifies only that code", async () => {
    const c = new DemoAuthClient(0);
    const r = await c.requestOtp("a@b.co");
    expect(r.ok).toBe(true);
    if (!r.ok) return;
    expect(r.demoCode).toMatch(/^\d{6}$/);
    const wrong = r.demoCode === "000000" ? "111111" : "000000";
    expect((await c.verifyOtp("a@b.co", wrong)).ok).toBe(false);
    expect((await c.verifyOtp("a@b.co", r.demoCode!)).ok).toBe(true);
    // Single use.
    expect((await c.verifyOtp("a@b.co", r.demoCode!)).ok).toBe(false);
  });
  it("rejects an invalid email", async () => {
    expect((await new DemoAuthClient(0).requestOtp("not-an-email")).ok).toBe(false);
  });
  it("an expired code is refused", async () => {
    vi.useFakeTimers();
    try {
      const c = new DemoAuthClient(0);
      const p = c.requestOtp("a@b.co");
      await vi.runAllTimersAsync();
      const r = await p;
      if (!r.ok) throw new Error("request failed");
      vi.setSystemTime(Date.now() + 5 * 60_000 + 1);
      const v = c.verifyOtp("a@b.co", r.demoCode!);
      await vi.runAllTimersAsync();
      const res = await v;
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error).toMatch(/expired/i);
    } finally {
      vi.useRealTimers();
    }
  });
  it("locks after five wrong attempts", async () => {
    const c = new DemoAuthClient(0);
    const r = await c.requestOtp("a@b.co");
    if (!r.ok) throw new Error("request failed");
    const wrong = r.demoCode === "000000" ? "111111" : "000000";
    for (let i = 0; i < 5; i++) await c.verifyOtp("a@b.co", wrong);
    const res = await c.verifyOtp("a@b.co", r.demoCode!);
    expect(res.ok).toBe(false);
    if (!res.ok) expect(res.error).toMatch(/too many/i);
  });
});

describe("live (FastAPI) client", () => {
  it("turns a failed connection into a clear network error", async () => {
    const real = globalThis.fetch;
    globalThis.fetch = (() => Promise.reject(new TypeError("Failed to fetch"))) as typeof fetch;
    try {
      const c = new FastApiAuthClient("https://api.invalid");
      const a = await c.requestOtp("a@b.co");
      const b = await c.verifyOtp("a@b.co", "123456");
      expect(a.ok || b.ok).toBe(false);
      if (!a.ok) expect(a.error).toMatch(/network/i);
      if (!b.ok) expect(b.error).toMatch(/network/i);
    } finally {
      globalThis.fetch = real;
    }
  });
  it("passes the server's message through on a rejected code", async () => {
    const real = globalThis.fetch;
    globalThis.fetch = (() => Promise.resolve(new Response(JSON.stringify({ detail: "Code expired" }), { status: 400 }))) as typeof fetch;
    try {
      const res = await new FastApiAuthClient("https://api.invalid").verifyOtp("a@b.co", "123456");
      expect(res).toEqual({ ok: false, error: "Code expired" });
    } finally {
      globalThis.fetch = real;
    }
  });
});
