"use client";

import { useEffect, useRef, useSyncExternalStore, type MouseEvent } from "react";
import { EarthBackground, useWebGLSupport } from "./globe/EarthBackground";
import { SearchSpotlight } from "./globe/SearchSpotlight";
import { focusHeading, parseRoute, PulseProvider, usePulse, VIEW_LABEL } from "./PulseProvider";
import { Header } from "./shell/Header";
import { StoryReader } from "./shell/StoryReader";
import { ArchiveView } from "./views/ArchiveView";
import { CategoriesView } from "./views/CategoriesView";
import { ExploreView } from "./views/ExploreView";
import { HomeView } from "./views/HomeView";
import { IntelligenceView } from "./views/IntelligenceView";
import { MyPulseView } from "./views/MyPulseView";

/**
 * WORLD PULSE dashboard: the full-screen Earth with the header, hero, news sections and views
 * over it. The latest three days are loaded at the start; older news is read from the API when searched.
 */
export function DashboardApp({ preview = false, email = null }: { preview?: boolean; email?: string | null }) {
  return (
    <PulseProvider preview={preview} email={email}>
      <Dashboard />
    </PulseProvider>
  );
}

function Dashboard() {
  const { route, navigate, storyId, preview, data, reloadNews } = usePulse();
  const webgl = useWebGLSupport();
  const home = route.view === "home";
  const scrolled = useScrolledPastHero();
  usePageChange();
  // Links between pages start the new page at its top and remember where this one was, as buttons do.
  const followLink = (e: MouseEvent) => {
    const link = (e.target as Element).closest?.<HTMLAnchorElement>('a[href^="#/"]');
    if (!link || e.defaultPrevented || e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) return;
    e.preventDefault();
    const { view, params } = parseRoute(link.getAttribute("href")!);
    navigate(view, params);
  };
  // While a story is open, nothing behind it can be reached.
  const behind = storyId !== null;
  return (
    <div className="wp-dash relative min-h-[100svh] bg-black font-body text-wp-fg">
      <div inert={behind}>
        <EarthBackground controls={home && !scrolled} />
      </div>
      <div data-arrival-hide>
        <Scrim home={home} />
      </div>

      {/* Everything above the globe: only real controls take the pointer, so empty space drags Earth. */}
      <div data-arrival-hide inert={behind} onClick={followLink} className="pointer-events-none relative z-10">
        {/* Not a real "#main" link: the address after # is the page. */}
        <a
          href="#main"
          onClick={(e) => {
            e.preventDefault();
            focusHeading();
          }}
          className="pointer-events-auto sr-only z-50 rounded-full bg-wp-fg px-5 py-3 text-[14px] font-semibold text-black focus:not-sr-only focus:fixed focus:top-3 focus:left-3"
        >
          Skip to content
        </a>
        {preview && (
          <p className="pointer-events-auto bg-[#151514]/90 px-4 py-1.5 text-center font-label text-[12px] tracking-[0.18em] text-wp-muted uppercase">
            Development preview — not signed in · never available in production
          </p>
        )}
        <Header />
        {data.source === "error" && (
          <p role="status" className="wp-glass-bar pointer-events-auto mx-2 mt-2 rounded-2xl px-4 py-2 text-center text-[12.5px] text-wp-fg/80 sm:mx-4">
            The news service can&apos;t be reached, so there is no news to show right now.{" "}
            <button type="button" onClick={reloadNews} className="underline underline-offset-2">
              Try again
            </button>
          </p>
        )}
        <main id="main">
          {route.view === "home" && <HomeView webgl={webgl !== false} />}
          {route.view === "explore" && <ExploreView />}
          {route.view === "categories" && <CategoriesView />}
          {route.view === "archive" && <ArchiveView />}
          {route.view === "intelligence" && <IntelligenceView />}
          {route.view === "my-pulse" && <MyPulseView />}
        </main>
        {webgl && <SearchSpotlight />}
        <footer className="wp-glass-bar pointer-events-auto border-x-0 border-b-0 px-5 py-6 text-center text-[12px] text-wp-muted">
          WORLD PULSE · The World, In Every Pulse. · Curated stories are real past events shown as demonstration data; reports from publishers link to the original. Earth
          imagery: Solar System Scope (CC BY 4.0).
        </footer>
      </div>
      <StoryReader />
    </div>
  );
}

const noop = () => () => {};

/** A new page gets its own title, and the keyboard and screen reader start at its heading. */
function usePageChange() {
  const { route, service } = usePulse();
  const { event, c } = route.params;
  const detail = route.view === "intelligence" && event ? service.event(event)?.title : route.view === "categories" && c ? service.taxonomy.name(c) : undefined;
  const title = `${detail ?? VIEW_LABEL[route.view]} — WORLD PULSE`;
  useEffect(() => {
    // Next writes the route's own title once more while the page is loading.
    const set = () => document.title !== title && (document.title = title);
    set();
    const watch = new MutationObserver(set);
    watch.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => watch.disconnect();
  }, [title]);
  // The server can't see the address: until the browser has read it, no page has been shown yet.
  const ready = useSyncExternalStore(noop, () => true, () => false);
  const page = ready ? [route.view, event, c].join("|") : null;
  const shown = useRef<string | null>(null);
  useEffect(() => {
    if (page === null) return;
    const changed = shown.current !== null && shown.current !== page;
    shown.current = page;
    // A globe search that came back to Home has its own place for the keyboard.
    if (changed && !document.activeElement?.closest("[data-keep-focus]")) focusHeading();
  }, [page]);
}

function subscribeScroll(cb: () => void) {
  window.addEventListener("scroll", cb, { passive: true });
  window.addEventListener("resize", cb);
  return () => {
    window.removeEventListener("scroll", cb);
    window.removeEventListener("resize", cb);
  };
}

/** True once the hero is mostly scrolled away (the globe's zoom buttons hide then). */
function useScrolledPastHero() {
  return useSyncExternalStore(subscribeScroll, () => window.scrollY > window.innerHeight * 0.5, () => false);
}

/** Darkens the globe as you scroll into the sections (and behind the inner views) so text stays readable. */
function Scrim({ home }: { home: boolean }) {
  const ref = useRef<HTMLDivElement>(null);
  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    if (!home) {
      el.style.setProperty("opacity", "0.5");
      return;
    }
    let raf = 0;
    const update = () => {
      raf = 0;
      const t = Math.min(1, window.scrollY / (window.innerHeight * 0.8));
      el.style.setProperty("opacity", String(t * 0.45));
    };
    const onScroll = () => {
      if (!raf) raf = requestAnimationFrame(update);
    };
    update();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [home]);
  return <div ref={ref} aria-hidden className="pointer-events-none fixed inset-0 z-[1] bg-black opacity-0" />;
}
