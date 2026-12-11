"use client";

import { useRouter } from "next/navigation";
import { useEffect, useSyncExternalStore } from "react";
import { clearSignIn, readSignIn, type SignInRecord } from "@/lib/auth/session";
import { BrandMark } from "@/components/auth/BrandPanel";
import { ThemeSelector } from "@/components/theme/ThemeSelector";

const noop = () => () => {};
let cache: { raw: string | null; value: SignInRecord | null } = { raw: null, value: null };
/** Stable snapshot of the stored sign-in (useSyncExternalStore needs referential stability). */
function snapshot(): SignInRecord | null {
  let raw: string | null = null;
  try {
    raw = sessionStorage.getItem("wp-session");
  } catch {
    raw = null;
  }
  if (raw !== cache.raw) cache = { raw, value: readSignIn() };
  return cache.value;
}

/**
 * The page a successful sign-in opens. The news dashboard itself is built in a later phase;
 * this shows who is signed in (and whether it is a demo sign-in) and lets them sign out.
 * Without a sign-in it sends the visitor back to the start.
 */
export function Dashboard() {
  const router = useRouter();
  const session = useSyncExternalStore(noop, snapshot, () => undefined);

  useEffect(() => {
    if (session === null) router.replace("/");
  }, [session, router]);

  if (!session) return <div className="min-h-[100svh] bg-wp-bg" />;

  const signOut = () => {
    clearSignIn();
    router.replace("/");
  };

  return (
    <main className="min-h-[100svh] bg-wp-bg font-body text-wp-fg">
      <div className="mx-auto flex min-h-[100svh] max-w-[1320px] flex-col px-6 py-7 sm:px-10 md:py-9 lg:px-[clamp(2.5rem,5.5vw,6rem)]">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <BrandMark />
          <div className="flex items-center gap-3">
            <ThemeSelector />
            <button
              type="button"
              onClick={signOut}
              className="rounded-full border border-wp-line px-4 py-2 text-xs font-semibold hover:bg-wp-soft focus-visible:ring-2 focus-visible:ring-wp-fg/40 focus-visible:outline-none"
            >
              Sign out
            </button>
          </div>
        </header>

        <section className="flex flex-1 flex-col justify-center py-16">
          <p className="font-label text-[11px] tracking-[0.32em] text-wp-muted uppercase">Dashboard</p>
          <h1 className="mt-4 font-display text-[clamp(2.2rem,4.6vw,4rem)] leading-[0.95] font-black tracking-[-0.02em] uppercase">
            You&apos;re in.
          </h1>
          <span aria-hidden className="mt-6 block h-0.5 w-9 bg-wp-fg" />
          <p className="mt-6 max-w-lg text-[15px] leading-relaxed text-wp-fg/80">
            Signed in as <span className="font-semibold">{session.email}</span>.
          </p>
          {session.mode === "demo" ? (
            <p role="note" className="mt-4 max-w-lg rounded-md border border-dashed border-wp-line bg-wp-soft/50 px-3 py-2 text-xs text-wp-muted">
              <span className="font-semibold text-wp-fg">Demo sign-in</span> — no account exists and no email was sent. The news
              dashboard arrives in the next phase.
            </p>
          ) : (
            <p className="mt-4 max-w-lg text-sm text-wp-muted">The news dashboard arrives in the next phase.</p>
          )}
        </section>
      </div>
    </main>
  );
}
