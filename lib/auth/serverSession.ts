import { cookies } from "next/headers";
import { API_ORIGIN, SESSION_COOKIE } from "./apiOrigin";

/**
 * Server-side check of the visitor's session: asks the backend whether the httpOnly cookie is a
 * live session. Returns the signed-in email, or null (no cookie, expired/revoked, or backend down).
 */
export async function getSignedInEmail(): Promise<string | null> {
  const token = (await cookies()).get(SESSION_COOKIE)?.value;
  if (!token) return null;
  try {
    const res = await fetch(`${API_ORIGIN}/auth/me`, {
      headers: { cookie: `${SESSION_COOKIE}=${token}` },
      cache: "no-store",
      signal: AbortSignal.timeout(5_000),
    });
    if (!res.ok) return null;
    const data = (await res.json()) as { email?: unknown };
    return typeof data.email === "string" ? data.email : null;
  } catch {
    return null;
  }
}
