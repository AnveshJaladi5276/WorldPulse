/**
 * Authentication boundary for the email + one-time-code login. The UI only talks to this
 * interface, so the demo client can later be swapped for the FastAPI backend without UI changes.
 */
export type RequestOtpResult =
  | {
      ok: true;
      /** Seconds before another code may be requested. */
      resendInSec: number;
      /** Demo mode only: the code to type, shown openly because no email is sent. */
      demoCode?: string;
    }
  | { ok: false; error: string };

export type VerifyOtpResult = { ok: true } | { ok: false; error: string };

export interface AuthClient {
  /** "demo" never sends email; "live" calls the backend. Shown to the user. */
  readonly mode: "demo" | "live";
  requestOtp(email: string): Promise<RequestOtpResult>;
  verifyOtp(email: string, code: string): Promise<VerifyOtpResult>;
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const OTP_LENGTH = 6;
