/**
 * Hand-off from the sign-in page to the dashboard so the rocket can turn the verified code page
 * away. Memory only (never stored or logged): it survives the client-side navigation to
 * /dashboard and nothing else, so a reload or a direct visit shows the dashboard without the turn.
 * The code is already used up by the time it is kept here; it is only drawn in the code boxes.
 */
export interface RocketHandoff {
  email: string;
  code: string;
  /** When "Resend" becomes available, so the copied page shows the same countdown. */
  resendAt?: number;
}

/** The turn must start soon after the code is verified; older hand-offs are ignored. */
const MAX_AGE_MS = 20_000;

let pending: { value: RocketHandoff; at: number } | null = null;

export function setRocketHandoff(value: RocketHandoff, now = Date.now()) {
  pending = { value, at: now };
}

export function readRocketHandoff(now = Date.now()): RocketHandoff | null {
  if (!pending || now - pending.at > MAX_AGE_MS) return null;
  return pending.value;
}

export function clearRocketHandoff() {
  pending = null;
}
