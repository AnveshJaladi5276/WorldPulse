"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from "react";
import { loadNews, newsStatus, type NewsStatus } from "@/lib/pulse/api";
import { invalidateArchive, refreshCounts, rememberStories } from "@/lib/pulse/archive";
import { inWindow, latestWindow, type DayRange } from "@/lib/pulse/latest";
import { createNewsService, type NewsService } from "@/lib/pulse/newsService";
import { configureStore, pulseActions } from "@/lib/pulse/store";
import { createTaxonomy, type Taxonomy } from "@/lib/pulse/taxonomy";
import { createGeography, type Geography } from "@/lib/pulse/geo";
import type { PulseEvent, Story } from "@/lib/pulse/types";
import { useToday } from "./clock";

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
  /** The story open in the reader. It is part of the address, so Back closes it and the results are still there. */
  story: string | null;
}
const STORY = "story";

/** Routes live in the URL hash (#/explore?category=space) so back/forward and links work. */
export function parseRoute(hash: string): Route {
  const raw = hash.replace(/^#\/?/, "");
  const [path, qs = ""] = raw.split("?");
  const view = (VIEWS as readonly string[]).includes(path) ? (path as View) : "home";
  const { [STORY]: story = null, ...params } = Object.fromEntries(new URLSearchParams(qs));
  return { view, params, story };
}

export function href(view: View, params: Params = {}) {
  const qs = new URLSearchParams(Object.entries(params).filter(([, v]) => v !== "" && v != null)).toString();
  return `#/${view}${qs ? `?${qs}` : ""}`;
}

/** Moves the keyboard and screen reader to the page's heading, without scrolling. */
export function focusHeading() {
  const h = document.querySelector<HTMLElement>("#main h1");
  if (!h) return;
  h.tabIndex = -1;
  h.focus({ preventScroll: true });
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
  /** Puts the keyboard back on what opened the story, or at the top of the page if that is gone. */
  returnFocus: () => void;
  storyId: string | null;
  preview: boolean;
  /** Signed-in address (account mode), or null in the development preview. */
  email: string | null;
  /** Whether the latest news has loaded. */
  data: DataStatus;
  /** The days the latest news covers, on the reader's calendar (null until the browser says what day it is). */
  days: DayRange | null;
  reloadNews: () => void;
}

export interface DataStatus {
  /** error: the news service can't be reached, so nothing is shown in its place. */
  source: "loading" | "api" | "error";
  /** What the archive holds in all. */
  curated: number;
  ingested: number;
}

const Ctx = createContext<PulseCtx | null>(null);

/** How often an open dashboard asks whether new reports have arrived. */
const CHECK_EVERY = 5 * 60_000;
const versionOf = (s: NewsStatus) => [s.curated, s.ingested, s.latestPublishedAt, s.lastIngestionAt].join("|");

interface Dataset {
  stories: Story[];
  events: PulseEvent[];
  status: DataStatus;
  taxonomy?: Taxonomy;
  geography?: Geography;
}
const EMPTY: Dataset = { stories: [], events: [], status: { source: "loading", curated: 0, ingested: 0 } };

export function PulseProvider({ children, preview, email = null }: { children: ReactNode; preview: boolean; email?: string | null }) {
  // Personal data: the account when signed in, this device in the preview.
  configureStore(email ? "account" : "device");
  // Only the latest three days are loaded. Older news is fetched when it is searched for (archive.ts).
  const [dataset, setDataset] = useState<Dataset>(EMPTY);
  const today = useToday();
  const [attempt, setAttempt] = useState(0);
  const version = useRef<string | null>(null);
  useEffect(() => {
    if (!today) return;
    let live = true;
    loadNews()
      .then((d) => {
        if (!live) return;
        const next = versionOf(d.status);
        if (version.current === null) refreshCounts();
        else if (version.current !== next) invalidateArchive();
        version.current = next;
        rememberStories(d.stories);
        setDataset({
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
      .catch(() => live && version.current === null && setDataset({ ...EMPTY, status: { ...EMPTY.status, source: "error" } }));
    return () => {
      live = false;
    };
    // At midnight "today" moves on, and so does the window the API is asked for.
  }, [attempt, today]);
  const reloadNews = useCallback(() => {
    if (version.current === null) setDataset(EMPTY);
    setAttempt((n) => n + 1);
  }, []);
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
  const days = useMemo(() => (today ? latestWindow(today) : null), [today]);
  const service = useMemo(
    () =>
      createNewsService({
        stories: days ? dataset.stories.filter((s) => inWindow(s, days)) : [],
        events: dataset.events,
        taxonomy: dataset.taxonomy,
        geography: dataset.geography,
      }),
    [dataset, days],
  );
  const hash = useSyncExternalStore(subscribe, () => location.hash, () => "");
  const route = useMemo(() => parseRoute(hash), [hash]);
  const storyId = route.story;
  // Scroll positions by address, so going back to a list lands where the reader left it.
  const scrolls = useRef(new Map<string, number>());
  const shownPage = useRef<string | null>(null);
  const openedHere = useRef(false);
  const opener = useRef<HTMLElement | null>(null);
  const page = href(route.view, route.params);
  useEffect(() => {
    if (!storyId) openedHere.current = false;
  }, [storyId]);
  useEffect(() => {
    const back = shownPage.current !== null && shownPage.current !== page ? scrolls.current.get(page) : undefined;
    shownPage.current = page;
    if (back === undefined) return;
    scrolls.current.delete(page);
    const id = requestAnimationFrame(() => window.scrollTo({ top: back }));
    return () => cancelAnimationFrame(id);
  }, [page]);

  const navigate = useCallback((view: View, params: Params = {}) => {
    const next = href(view, params);
    if (location.hash !== next) {
      const { view: from, params: had } = parseRoute(location.hash);
      scrolls.current.set(href(from, had), window.scrollY);
      scrolls.current.delete(next);
      location.hash = next;
    }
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
    const { view, params, story } = parseRoute(location.hash);
    const next = href(view, { ...params, [STORY]: id });
    // A related story takes the place of the one being read: one step back always leaves the reader.
    if (story) location.replace(next);
    else {
      openedHere.current = true;
      opener.current = document.activeElement as HTMLElement | null;
      location.hash = next;
    }
  }, []);
  const returnFocus = useCallback(() => {
    const el = opener.current;
    opener.current = null;
    if (el?.isConnected && el !== document.body) el.focus({ preventScroll: true });
    else focusHeading();
  }, []);
  const closeStory = useCallback(() => {
    if (openedHere.current) return history.back();
    const { view, params } = parseRoute(location.hash);
    location.replace(href(view, params));
  }, []);

  const value = useMemo(
    () => ({ service, route, navigate, setParams, openStory, closeStory, returnFocus, storyId, preview, email, data, days: days, reloadNews }),
    [service, route, navigate, setParams, openStory, closeStory, returnFocus, storyId, preview, email, data, days, reloadNews],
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
