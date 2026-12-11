import type { AuthClient, RequestOtpResult, VerifyOtpResult } from "./client";

const NETWORK_ERROR = "Network error. Check your connection and try again.";

/**
 * Client for the World Pulse FastAPI backend (backend/). The browser calls it through the site's
 * own /api path (a Next.js rewrite), so the httpOnly session cookie is first-party.
 *   POST /api/auth/otp/request  { email }        → 200 { resend_in_sec } | 4xx/5xx { detail }
 *   POST /api/auth/otp/verify   { email, code }  → 200 (sets the httpOnly session cookie) | 4xx { detail }
 *   POST /api/auth/logout                        → 204 (session revoked, cookie cleared)
 * Codes never reach the browser except in the user's own inbox.
 */
export class FastApiAuthClient implements AuthClient {
  constructor(private readonly baseUrl: string) {}

  private async post(path: string, body?: unknown) {
    const res = await fetch(`${this.baseUrl}${path}`, {
      method: "POST",
      headers: body === undefined ? undefined : { "Content-Type": "application/json" },
      credentials: "include",
      body: body === undefined ? undefined : JSON.stringify(body),
      // A stalled connection becomes a clear network error instead of an endless spinner.
      signal: AbortSignal.timeout(15_000),
    });
    const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
    return { ok: res.ok, status: res.status, data, detail: detailOf(data) };
  }

  async requestOtp(email: string): Promise<RequestOtpResult> {
    try {
      const { ok, status, data, detail } = await this.post("/auth/otp/request", { email });
      if (ok) return { ok: true, resendInSec: Number(data.resend_in_sec) || 60 };
      return { ok: false, error: detail ?? (status >= 500 ? "We couldn't send the verification email right now. Please try again." : "Could not send the code. Try again.") };
    } catch {
      return { ok: false, error: NETWORK_ERROR };
    }
  }

  async verifyOtp(email: string, code: string): Promise<VerifyOtpResult> {
    try {
      const { ok, status, detail } = await this.post("/auth/otp/verify", { email, code });
      if (ok) return { ok: true };
      return { ok: false, error: detail ?? (status >= 500 ? "Something went wrong. Please try again." : "That code is not correct.") };
    } catch {
      return { ok: false, error: NETWORK_ERROR };
    }
  }

  async signOut(): Promise<void> {
    try {
      await this.post("/auth/logout");
    } catch {
      /* the cookie expires on its own; the dashboard still leaves */
    }
  }
}

/** FastAPI sends { detail: "text" } for our errors and { detail: [{ msg }] } for validation errors. */
function detailOf(data: Record<string, unknown>): string | null {
  const d = data.detail;
  if (typeof d === "string") return d;
  if (Array.isArray(d)) {
    const fields = d.map((e) => (e && typeof e === "object" ? (e as { loc?: unknown[] }).loc?.at(-1) : null));
    if (fields.includes("email")) return "Please enter a valid email address.";
    if (fields.includes("code")) return "Enter the 6-digit code from the email.";
  }
  return null;
}

export function createAuthClient(): AuthClient {
  return new FastApiAuthClient("/api");
}
