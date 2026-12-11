/**
 * The browser-side record of a completed sign-in, used to open the dashboard.
 * - Demo mode: this record IS the whole "session" — it is labelled demo everywhere it shows.
 * - Live mode: the real session is the backend's httpOnly cookie; this record only remembers
 *   which address signed in, for display. The backend stays the authority (Phase B).
 * Kept in sessionStorage, so it ends when the tab closes. No codes or secrets are stored.
 */
export interface SignInRecord {
  email: string;
  mode: "demo" | "live";
  signedInAt: number;
}

const KEY = "wp-session";

export function saveSignIn(record: SignInRecord) {
  try {
    sessionStorage.setItem(KEY, JSON.stringify(record));
  } catch {
    /* storage unavailable: the dashboard will send the user back to sign in */
  }
}

export function readSignIn(): SignInRecord | null {
  try {
    const raw = sessionStorage.getItem(KEY);
    if (!raw) return null;
    const v = JSON.parse(raw) as Partial<SignInRecord>;
    if (typeof v.email !== "string" || (v.mode !== "demo" && v.mode !== "live")) return null;
    return { email: v.email, mode: v.mode, signedInAt: Number(v.signedInAt) || 0 };
  } catch {
    return null;
  }
}

export function clearSignIn() {
  try {
    sessionStorage.removeItem(KEY);
  } catch {
    /* nothing to clear */
  }
}
