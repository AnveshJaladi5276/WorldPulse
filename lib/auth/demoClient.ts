import { EMAIL_PATTERN, OTP_LENGTH, type AuthClient, type RequestOtpResult, type VerifyOtpResult } from "./client";

const wait = (ms: number) => new Promise((r) => setTimeout(r, ms));

/**
 * Frontend-only stand-in for the real backend. It does NOT send email: it makes a random code
 * in the browser and returns it so the UI can show it openly in the demo banner. Nothing is
 * stored or sent anywhere, and there are no fixed or secret codes.
 */
export class DemoAuthClient implements AuthClient {
  readonly mode = "demo" as const;
  private pending: { email: string; code: string; expires: number; attempts: number } | null = null;

  constructor(private readonly latencyMs = 900) {}

  async requestOtp(email: string): Promise<RequestOtpResult> {
    await wait(this.latencyMs);
    if (!EMAIL_PATTERN.test(email)) return { ok: false, error: "Please enter a valid email address." };
    const digits = new Uint32Array(1);
    crypto.getRandomValues(digits);
    const code = String(digits[0] % 10 ** OTP_LENGTH).padStart(OTP_LENGTH, "0");
    this.pending = { email, code, expires: Date.now() + 5 * 60_000, attempts: 0 };
    return { ok: true, resendInSec: 30, demoCode: code };
  }

  async verifyOtp(email: string, code: string): Promise<VerifyOtpResult> {
    await wait(this.latencyMs);
    const p = this.pending;
    if (!p || p.email !== email) return { ok: false, error: "Request a new code first." };
    if (Date.now() > p.expires) return { ok: false, error: "This code has expired. Request a new one." };
    if (p.attempts >= 5) return { ok: false, error: "Too many attempts. Request a new code." };
    p.attempts++;
    if (code !== p.code) return { ok: false, error: "That code is not correct. Check it and try again." };
    this.pending = null;
    return { ok: true };
  }
}
