"use client";

import { EarthBackground } from "./globe/EarthBackground";

const NAV = ["Home", "Explore", "Categories", "Archive", "Intelligence", "My Pulse"] as const;

/**
 * WORLD PULSE dashboard. Stage 1: the full-screen Earth with the header and hero over it.
 * The news sections are built in the next stage.
 */
export function DashboardApp({ preview = false }: { preview?: boolean }) {
  return (
    <div className="relative min-h-[100svh] bg-black font-body text-wp-fg">
      <EarthBackground />

      {/* Everything above the globe: only real controls take the pointer, so empty space drags Earth. */}
      <div className="pointer-events-none relative z-10">
        {preview && (
          <p className="pointer-events-auto bg-[#151514]/90 px-4 py-1.5 text-center font-label text-[10.5px] tracking-[0.18em] text-wp-muted uppercase">
            Development preview — not signed in · never available in production
          </p>
        )}

        <header className="pointer-events-auto sticky top-0 z-20 border-b border-white/[0.07] bg-black/45 backdrop-blur-md">
          <div className="mx-auto flex h-16 max-w-[1440px] items-center gap-6 px-5 sm:px-8">
            <a href="#top" className="flex shrink-0 items-center gap-2.5" aria-label="WORLD PULSE home">
              <span aria-hidden className="wp-logo block aspect-[883/664] w-9" />
              <span className="font-display text-[15px] font-extrabold tracking-[0.18em]">WORLD PULSE</span>
            </a>
            <nav aria-label="Main" className="hidden flex-1 justify-center gap-1 lg:flex">
              {NAV.map((n, i) => (
                <a
                  key={n}
                  href="#top"
                  aria-current={i === 0 ? "page" : undefined}
                  className="rounded-full px-3.5 py-1.5 text-[13px] text-wp-fg/70 transition-colors hover:text-wp-fg aria-[current=page]:bg-white/[0.08] aria-[current=page]:text-wp-fg"
                >
                  {n}
                </a>
              ))}
            </nav>
          </div>
        </header>

        <section id="top" className="relative flex min-h-[calc(100svh-4rem)] flex-col items-center px-5 pt-[clamp(2.5rem,9vh,6rem)] text-center">
          <div aria-hidden className="pointer-events-none absolute inset-x-0 top-0 h-[60vh] bg-[radial-gradient(ellipse_60%_55%_at_50%_28%,rgb(0_0_0/0.72),transparent_75%)]" />
          <p className="relative font-label text-[11px] tracking-[0.42em] text-wp-muted uppercase">The world. Connected.</p>
          <h1 className="relative mt-4 font-display text-[clamp(2.4rem,7vw,5.6rem)] leading-[0.92] font-black tracking-[-0.01em] uppercase">
            The world, right now.
          </h1>
          <p className="relative mt-4 text-[clamp(0.95rem,1.4vw,1.15rem)] text-wp-fg/75">The World, In Every Pulse.</p>
          <form role="search" className="pointer-events-auto relative mt-8 w-full max-w-2xl" onSubmit={(e) => e.preventDefault()}>
            <label htmlFor="global-search" className="sr-only">
              Search World Pulse
            </label>
            <input
              id="global-search"
              type="search"
              placeholder="Search global news, countries, events, people and topics..."
              className="h-14 w-full rounded-full border border-white/15 bg-black/60 px-6 text-[15px] text-wp-fg backdrop-blur-md placeholder:text-wp-muted focus:border-wp-fg/50 focus:outline-none"
            />
          </form>
          <p className="relative mt-auto mb-6 font-label text-[10.5px] tracking-[0.3em] text-wp-muted/80 uppercase">
            Drag to turn Earth<span className="hidden sm:inline"> · ctrl + scroll or pinch to zoom</span>
          </p>
        </section>
      </div>
    </div>
  );
}
