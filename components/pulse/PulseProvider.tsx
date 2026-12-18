"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { loadNews, newsStatus, type NewsStatus } from "@/lib/pulse/api";
import { DEMO_EVENTS, DEMO_STORIES } from "@/lib/pulse/data/demoStories";
import { createNewsService, type NewsService } from "@/lib/pulse/newsService";
import { configureStore, pulseActions } from "@/lib/pulse/store";
import { createTaxonomy, type Taxonomy } from "@/lib/pulse/taxonomy";
import { createGeography, type Geography } from "@/lib/pulse/geo";
import type { PulseEvent, Story } from "@/lib/pulse/types";

export const VIEWS = ["home", "explore", "categories", "archive", "intelligence", "my-pulse"] as const;
export type View = (typeof VIEWS)[number];
export type Params = Record<string, string>;

export const VIEW_LABEL: Record<View, string> = {
  home: "Home",
  explore: "Explore",
  categories: "Categories",
  archive: "Archive",
  intelligence: "Intelligence",
  "my-pulse": "My Pulse",
};

interface Route {
  view: View;
  params: Params;
}

/** Routes live in the URL hash (#/explore?category=space) so back/forward and links work. */
function parse(hash: string): Route {
  const raw = hash.replace(/^#\/?/, "");
  const [path, qs = ""] = raw.split("?");
  const view = (VIEWS as readonly string[]).includes(path) ? (path as View) : "home";
  return { view, params: Object.fromEntries(new URLSearchParams(qs)) };
}

export function href(view: View, params: Params = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null)).toString();
  return `#/${view}${qs ? `?${qs}` : ""}`;
}

function subscribe(cb: () => void) {
  window.addEventListener("hashchange", cb);
  return () => window.removeEventListener("hashchange", cb);
}

interface PulseCtx {
  service: NewsService;
  route: Route;
  navigate: (view: View, params?: Params) => void;
  /** Change the current view's params in place (filters): no new history entry, no scroll. */
  setParams: (params: Params) => void;
  openStory: (id: string) => void;
  closeStory: () => void;
  storyId: string | null;
  preview: boolean;
  /** Signed-in address (account mode), or null in the development preview. */
  email: string | null;
  /** Where the news came from: the API, or the bundled curated set when the API is unreachable. */
  data: DataStatus;
  reloadNews: () => void;
}

export interface DataStatus {
  source: "loading" | "api" | "bundled";
  curated: number;
  ingested: number;
}

const Ctx = createContext<PulseCtx | null>(null);

/** How often an open dashboard asks whether new reports have arrived. */
const CHECK_EVERY = 5 * 60_000;
const versionOf = (s: NewsStatus) => [s.curated, s.ingested, s.latestPublishedAt, s.lastIngestionAt].join("|");

const BUNDLED = { stories: DEMO_STORIES, events: DEMO_EVENTS };

export function PulseProvider({ children, preview, email = null }: { children: ReactNode; preview: boolean; email?: string | null }) {
  // Personal data: the account when signed in, this device in the preview.
  configureStore(email ? "account" : "device");
  // Start with the bundled curated records (identical to the seeded ones) so the page renders at
  // once, then switch to the API's data, which also includes ingested news.
  const [dataset, setDataset] = useState<{ stories: Story[]; events: PulseEvent[]; status: DataStatus; now?: number; taxonomy?: Taxonomy; geography?: Geography }>({
    ...BUNDLED,
    status: { source: "loading", curated: DEMO_STORIES.length, ingested: 0 },
  });
  const [attempt, setAttempt] = useState(0);
  const version = useRef<string | null>(null);
  useEffect(() => {
    let live = true;
    loadNews()
      .then((d) => {
        if (!live) return;
        version.current = versionOf(d.status);
        setDataset({
            now: Date.now(),
            stories: d.stories,
            events: d.events,
            status: { source: "api", curated: d.status.curated, ingested: d.status.ingested },
            // The database's category tree: categories added there appear without code changes.
            taxonomy: d.taxonomy.categories.length ? createTaxonomy(d.taxonomy.categories, d.taxonomy.aliases) : undefined,
            // An API from before Stage 2 sends no places: keep the bundled geography then.
            geography:
              d.taxonomy.countries.length && d.taxonomy.places.length
                ? createGeography({ regions: d.taxonomy.regions, countries: d.taxonomy.countries, places: d.taxonomy.places, organisations: d.taxonomy.organisations })
                : undefined,
        });
      })
      // Keep what is on screen if only a refresh failed.
      .catch(() => live && version.current === null && setDataset({ ...BUNDLED, status: { source: "bundled", curated: DEMO_STORIES.length, ingested: 0 } }));
    return () => {
      live = false;
    };
  }, [attempt]);
  const reloadNews = useCallback(() => setAttempt((n) => n + 1), []);
  // New reports appear by themselves: while the page is visible, check now and then (and when the
  // reader comes back to it), and reload only if something changed.
  useEffect(() => {
    let last = Date.now();
    const check = () => {
      if (document.visibilityState !== "visible" || Date.now() - last < CHECK_EVERY - 1000) return;
      last = Date.now();
      newsStatus().then(
        (s) => versionOf(s) !== version.current && reloadNews(),
        () => {},
      );
    };
    const id = window.setInterval(check, CHECK_EVERY);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(id);
      document.removeEventListener("visibilitychange", check);
    };
  }, [reloadNews]);
  const data = dataset.status;
  const service = useMemo(
    () => createNewsService({ mode: dataset.status.ingested > 0 ? "live" : "demo", stories: dataset.stories, events: dataset.events, taxonomy: dataset.taxonomy, geography: dataset.geography, now: dataset.now }),
    [dataset],
  );
  const hash = useSyncExternalStore(subscribe, () => location.hash, () => "");
  const route = useMemo(() => parse(hash), [hash]);
  const [storyId, setStoryId] = useState<string | null>(null);

  const navigate = useCallback((view: View, params: Params = {}) => {
    const next = href(view, params);
    if (location.hash !== next) location.hash = next;
    window.scrollTo({ top: 0 });
  }, []);
  const setParams = useCallback(
    (params: Params) => {
      const next = href(route.view, params);
      if (location.hash !== next) location.replace(next);
    },
    [route.view],
  );
  const openStory = useCallback((id: string) => {
    pulseActions.opened(id);
    setStoryId(id);
  }, []);
  const closeStory = useCallback(() => setStoryId(null), []);

  const value = useMemo(
    () => ({ service, route, navigate, setParams, openStory, closeStory, storyId, preview, email, data, reloadNews }),
    [service, route, navigate, setParams, openStory, closeStory, storyId, preview, email, data, reloadNews],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePulse() {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePulse outside PulseProvider");
  return v;
}

/** The category tree of the loaded data (names, subcategories, old-slug aliases). */
export const useTaxonomy = () => usePulse().service.taxonomy;
export const useGeography = () => usePulse().service.geo;
