import { OTP_LENGTH } from "./client";

/**
 * Hides most of an email address for display: "anvesh6@gmail.com" → "a•••••6@gmail.com".
 * Always five dots, so the length of the name is not revealed.
 */
export function maskEmail(email: string): string {
  const value = email.trim();
  const at = value.lastIndexOf("@");
  if (at <= 0) return value;
  const local = value.slice(0, at);
  const domain = value.slice(at);
  const last = local.length > 1 ? local[local.length - 1] : "";
  return `${local[0]}•••••${last}${domain}`;
}

/**
 * Applies typed or pasted text to the six code boxes starting at `index`. Non-digits are
 * dropped; a pasted run of digits fills the following boxes. Returns the new digits and the
 * box that should receive focus next.
 */
export function fillCode(digits: readonly string[], index: number, text: string): { digits: string[]; focus: number } {
  const next = [...digits];
  const incoming = text.replace(/\D/g, "");
  if (!incoming) return { digits: next, focus: index };
  // A full code pasted anywhere fills from the first box.
  const start = incoming.length >= OTP_LENGTH ? 0 : index;
  let i = start;
  for (const ch of incoming) {
    if (i >= OTP_LENGTH) break;
    next[i++] = ch;
  }
  return { digits: next, focus: Math.min(i, OTP_LENGTH - 1) };
}

/** Seconds as "57s" / "1:05". */
export function formatCountdown(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return s < 60 ? `${s}s` : `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
}
