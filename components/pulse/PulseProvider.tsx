"use client";

import { createContext, useCallback, useContext, useMemo, useState, useSyncExternalStore, type ReactNode } from "react";
import { DEMO_EVENTS, DEMO_STORIES } from "@/lib/pulse/data/demoStories";
import { createNewsService, type NewsService } from "@/lib/pulse/newsService";
import { pulseActions } from "@/lib/pulse/store";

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
}

const Ctx = createContext<PulseCtx | null>(null);

export function PulseProvider({ children, preview }: { children: ReactNode; preview: boolean }) {
  const service = useMemo(() => createNewsService({ mode: "demo", stories: DEMO_STORIES, events: DEMO_EVENTS }), []);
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
    () => ({ service, route, navigate, setParams, openStory, closeStory, storyId, preview }),
    [service, route, navigate, setParams, openStory, closeStory, storyId, preview],
  );
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export function usePulse() {
  const v = useContext(Ctx);
  if (!v) throw new Error("usePulse outside PulseProvider");
  return v;
}
