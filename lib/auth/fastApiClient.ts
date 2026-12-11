import type { AuthClient, RequestOtpResult, VerifyOtpResult } from "./client";
import { DemoAuthClient } from "./demoClient";

/**
 * Client for the future FastAPI backend (Phase B). Not active yet: it is used only when
 * NEXT_PUBLIC_AUTH_API_URL is set. Expected endpoints:
 *   POST {base}/auth/otp/request  { email }        → 200 { resend_in_sec } | 4xx { detail }
 *   POST {base}/auth/otp/verify   { email, code }  → 200 (sets an httpOnly session cookie) | 4xx { detail }
 * The server generates, stores (hashed) and emails the code; nothing secret lives in the browser.
 */
export class FastApiAuthClient implements AuthClient {
  readonly mode = "live" as const;
  constructor(private readonly baseUrl: string) {}

  private async post(path: string, body: unknown) {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "include",
      body: JSON.stringify(body),
      // A stalled connection becomes a clear network error instead of an endless spinner.
      signal: AbortSignal.timeout(15_000),
    });
    const data = await res.json().catch(() => ({}));
    return { ok: res.ok, data } as { ok: boolean; data: Record<string, unknown> };
  }

  async requestOtp(email: string): Promise<RequestOtpResult> {
    try {
      const { ok, data } = await this.post("/auth/otp/request", { email });
      if (!ok) return { ok: false, error: String(data.detail ?? "Could not send the code. Try again.") };
      return { ok: true, resendInSec: Number(data.resend_in_sec ?? 60) };
    } catch {
      return { ok: false, error: "Network error. Check your connection and try again." };
    }
  }

  async verifyOtp(email: string, code: string): Promise<VerifyOtpResult> {
    try {
      const { ok, data } = await this.post("/auth/otp/verify", { email, code });
      return ok ? { ok: true } : { ok: false, error: String(data.detail ?? "That code is not correct.") };
    } catch {
      return { ok: false, error: "Network error. Check your connection and try again." };
    }
  }
}

/** The live client when a backend URL is configured, otherwise the clearly-labelled demo. */
export function createAuthClient(): AuthClient {
  const base = process.env.NEXT_PUBLIC_AUTH_API_URL;
  return base ? new FastApiAuthClient(base.replace(/\/$/, "")) : new DemoAuthClient();
}
