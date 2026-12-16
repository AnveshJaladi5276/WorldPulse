import { describe, expect, it, vi } from "vitest";
import { fillCode, formatCountdown, maskEmail } from "./format";
import { setArrivalHandoff, readArrivalHandoff, clearArrivalHandoff } from "./arrivalHandoff";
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

describe("arrival hand-off to the dashboard", () => {
  it("is kept in memory for the next page only, and expires", () => {
    clearArrivalHandoff();
    expect(readArrivalHandoff()).toBeNull();
    setArrivalHandoff({ email: "a@example.com", code: "123456" }, 1000);
    expect(readArrivalHandoff(1000 + 5000)?.email).toBe("a@example.com");
    // Same object each read (a stable snapshot for useSyncExternalStore).
    expect(readArrivalHandoff(1000 + 6000)).toBe(readArrivalHandoff(1000 + 7000));
    expect(readArrivalHandoff(1000 + 61_000)).toBeNull();
    clearArrivalHandoff();
    expect(readArrivalHandoff()).toBeNull();
  });

  it("survives a full page load through this tab's storage, without the code", async () => {
    const store = new Map<string, string>();
    const fake = {
      getItem: (k: string) => store.get(k) ?? null,
      setItem: (k: string, v: string) => void store.set(k, v),
      removeItem: (k: string) => void store.delete(k),
    };
    vi.stubGlobal("window", { sessionStorage: fake });
    try {
      setArrivalHandoff({ email: "a@example.com", code: "123456", resendAt: 99 }, 1000);
      expect([...store.values()].join("")).not.toContain("123456");
      // A full page load: fresh module state, only the stored copy is left.
      vi.resetModules();
      const fresh = await import("./arrivalHandoff");
      const after = fresh.readArrivalHandoff(1000 + 3000);
      expect(after).toEqual({ email: "a@example.com", code: "", resendAt: 99 });
      expect(fresh.readArrivalHandoff(1000 + 61_000)).toBeNull();
      fresh.clearArrivalHandoff();
      expect(store.size).toBe(0);
    } finally {
      vi.unstubAllGlobals();
    }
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

describe("live client responses", () => {
  const withFetch = async (status: number, body: unknown, run: (c: FastApiAuthClient, calls: [string, RequestInit][]) => Promise<void>) => {
    const real = globalThis.fetch;
    const calls: [string, RequestInit][] = [];
    globalThis.fetch = ((url: string, init: RequestInit) => {
      calls.push([url, init]);
      return Promise.resolve(new Response(body === undefined ? null : JSON.stringify(body), { status }));
    }) as typeof fetch;
    try {
      await run(new FastApiAuthClient("/api"), calls);
    } finally {
      globalThis.fetch = real;
    }
  };

  it("posts to the site's own /api path with cookies and never receives a code", () =>
    withFetch(200, { resend_in_sec: 45, expires_in_sec: 300 }, async (c, calls) => {
      const res = await c.requestOtp("a@b.co");
      expect(res).toEqual({ ok: true, resendInSec: 45 });
      expect(calls[0][0]).toBe("/api/auth/otp/request");
      expect(calls[0][1].credentials).toBe("include");
    }));
  it("reports a failed email delivery instead of opening the code page", () =>
    withFetch(502, { detail: "We couldn't send the verification email right now. Please try again." }, async (c) => {
      const res = await c.requestOtp("a@b.co");
      expect(res.ok).toBe(false);
      if (!res.ok) expect(res.error).toMatch(/couldn't send/);
    }));
  it("gives a sending error when the backend is down behind the proxy", () =>
    withFetch(500, undefined, async (c) => {
      const res = await c.requestOtp("a@b.co");
      if (!res.ok) expect(res.error).toMatch(/couldn't send/);
      else throw new Error("expected failure");
    }));
  it("passes the resend cooldown message through", () =>
    withFetch(429, { detail: "Please wait 42s before requesting a new code." }, async (c) => {
      expect(await c.requestOtp("a@b.co")).toEqual({ ok: false, error: "Please wait 42s before requesting a new code." });
    }));
  it("turns validation errors into plain messages", () =>
    withFetch(422, { detail: [{ loc: ["body", "email"], msg: "value is not a valid email address" }] }, async (c) => {
      expect(await c.requestOtp("x@y")).toEqual({ ok: false, error: "Please enter a valid email address." });
    }));
  it("signs out with a POST to /api/auth/logout", () =>
    withFetch(204, undefined, async (c, calls) => {
      await c.signOut();
      expect(calls[0][0]).toBe("/api/auth/logout");
      expect(calls[0][1].method).toBe("POST");
    }));
});
