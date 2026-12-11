/**
 * Authentication boundary for the email + one-time-code sign-in. The UI only talks to this
 * interface; the server generates, hashes, emails and checks every code.
 */
export type RequestOtpResult =
  | {
      ok: true;
      /** Seconds before another code may be requested. */
      resendInSec: number;
    }
  | { ok: false; error: string };

export type VerifyOtpResult = { ok: true } | { ok: false; error: string };

export interface AuthClient {
  requestOtp(email: string): Promise<RequestOtpResult>;
  verifyOtp(email: string, code: string): Promise<VerifyOtpResult>;
  signOut(): Promise<void>;
}

export const EMAIL_PATTERN = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
export const OTP_LENGTH = 6;
