/**
 * Hand-off from the sign-in page to the dashboard so the rocket can turn the verified code page
 * away.
 *
 * - In memory: email, code and resend time. Survives the normal client-side navigation to
 *   /dashboard. The code is already used up; it is only drawn in the copied code boxes.
 * - In this tab's sessionStorage: only the email, resend time and when it was verified — never the
 *   code. This covers a full page load to /dashboard (for example after the dev server restarted),
 *   where memory is lost; the copied code boxes then show dots.
 * Both are cleared as soon as the turn has played, and ignored once older than MAX_AGE_MS, so a
 * reload or a later visit shows the dashboard without the rocket.
 */
export interface RocketHandoff {
  email: string;
  /** The six digits, or "" when only the sessionStorage copy survived. */
  code: string;
  /** When "Resend" becomes available, so the copied page shows the same countdown. */
  resendAt?: number;
}

const KEY = "wp:rocket";
/** The turn must start soon after the code is verified; older hand-offs are ignored. */
export const MAX_AGE_MS = 60_000;

let pending: { value: RocketHandoff; at: number } | null = null;

function storage(): Storage | null {
  try {
    return typeof window === "undefined" ? null : window.sessionStorage;
  } catch {
    return null; // storage blocked
  }
}

export function setRocketHandoff(value: RocketHandoff, now = Date.now()) {
  pending = { value, at: now };
  try {
    storage()?.setItem(KEY, JSON.stringify({ email: value.email, resendAt: value.resendAt, at: now }));
  } catch {
    // Storage full or blocked: memory alone still covers the normal navigation.
  }
}

/** Returns the same object on every call while it is valid (needed by useSyncExternalStore). */
export function readRocketHandoff(now = Date.now()): RocketHandoff | null {
  if (!pending) {
    try {
      const raw = storage()?.getItem(KEY);
      if (raw) {
        const saved = JSON.parse(raw) as { email?: unknown; resendAt?: unknown; at?: unknown };
        if (typeof saved.email === "string" && typeof saved.at === "number") {
          pending = {
            value: { email: saved.email, code: "", resendAt: typeof saved.resendAt === "number" ? saved.resendAt : undefined },
            at: saved.at,
          };
        }
      }
    } catch {
      // Unreadable: no turn.
    }
  }
  if (!pending || now - pending.at > MAX_AGE_MS || now < pending.at - 5_000) return null;
  return pending.value;
}

export function clearRocketHandoff() {
  pending = null;
  try {
    storage()?.removeItem(KEY);
  } catch {
    // ignore
  }
}
