"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { createAuthClient } from "@/lib/auth/fastApiClient";
import { BrandMark } from "@/components/auth/BrandPanel";

/**
 * The page a successful sign-in opens. The news dashboard itself is built in a later phase.
 * The page that renders this has already checked the session with the backend.
 */
export function Dashboard({ email }: { email: string }) {
  const router = useRouter();
  const [leaving, setLeaving] = useState(false);

  const signOut = async () => {
    setLeaving(true);
    await createAuthClient().signOut();
    router.replace("/");
    router.refresh();
  };

  return (
    <main className="min-h-[100svh] bg-wp-bg font-body text-wp-fg">
      <div className="mx-auto flex min-h-[100svh] max-w-[1320px] flex-col px-6 py-7 sm:px-10 md:py-9 lg:px-[clamp(2.5rem,5.5vw,6rem)]">
        <header className="flex flex-wrap items-center justify-between gap-4">
          <BrandMark />
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={signOut}
              disabled={leaving}
              className="rounded-full border border-wp-line px-4 py-2 text-xs font-semibold hover:bg-wp-soft focus-visible:ring-2 focus-visible:ring-wp-fg/40 focus-visible:outline-none"
            >
              {leaving ? "Signing out…" : "Sign out"}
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
            Signed in as <span className="font-semibold">{email}</span>.
          </p>
          <p className="mt-4 max-w-lg text-sm text-wp-muted">The news dashboard arrives in the next phase.</p>
        </section>
      </div>
    </main>
  );
}
