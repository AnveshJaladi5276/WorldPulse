import { describe, expect, it, vi } from "vitest";
import { fillCode, formatCountdown, maskEmail } from "./format";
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
