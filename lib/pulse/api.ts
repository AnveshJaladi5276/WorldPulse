"use client";

import type { Category, CategoryAlias, Country, Organisation, Place, PulseEvent, Region, Story } from "./types";

/** Browser calls to the FastAPI backend through this site's /api proxy (same origin, cookie included). */

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
  ) {
    super(message);
  }
}

async function call<T>(path: string, init?: RequestInit & { json?: unknown }): Promise<T> {
  const res = await fetch(`/api${path}`, {
    ...init,
    method: init?.method ?? (init?.json !== undefined ? "POST" : "GET"),
    headers: init?.json !== undefined ? { "Content-Type": "application/json" } : undefined,
    body: init?.json !== undefined ? JSON.stringify(init.json) : init?.body,
    credentials: "same-origin",
    cache: "no-store",
  });
  if (!res.ok) {
    let detail = res.statusText;
    try {
      detail = ((await res.json()) as { detail?: string }).detail ?? detail;
    } catch {}
    throw new ApiError(res.status, String(detail));
  }
  return res.status === 204 ? (undefined as T) : ((await res.json()) as T);
}

export interface NewsStatus {
  curated: number;
  ingested: number;
  latestPublishedAt: string | null;
  lastIngestionAt: string | null;
}

/** Everything the dashboard shows, fetched once (the archive is small; views filter in memory). */
export interface TaxonomyData {
  categories: Category[];
  aliases: CategoryAlias[];
  regions: Region[];
  countries: Country[];
  places: Place[];
  organisations: Organisation[];
}

export const newsStatus = () => call<NewsStatus>("/news/status");

export async function loadNews(): Promise<{ stories: Story[]; events: PulseEvent[]; status: NewsStatus; taxonomy: TaxonomyData }> {
  const [status, events, taxonomy] = await Promise.all([
    call<NewsStatus>("/news/status"),
    call<{ items: PulseEvent[] }>("/news/events"),
    call<TaxonomyData>("/news/taxonomy"),
  ]);
  const stories: Story[] = [];
  for (let offset = 0; offset < 5000; offset += 500) {
    const page = await call<{ total: number; items: Story[] }>(`/news/articles?limit=500&offset=${offset}`);
    stories.push(...page.items);
    if (stories.length >= page.total || page.items.length === 0) break;
  }
  return { stories, events: events.items, status, taxonomy: {
      categories: taxonomy.categories,
      aliases: taxonomy.aliases ?? [],
      regions: taxonomy.regions ?? [],
      countries: taxonomy.countries ?? [],
      places: taxonomy.places ?? [],
      organisations: taxonomy.organisations ?? [],
    },
  };
}

export interface ServerPulse {
  email: string;
  saved: { id: string; at: number }[];
  history: { id: string; at: number }[];
  follows: { countries: string[]; categories: string[]; topics: string[] };
  reads: Record<string, string[]>;
  notify: Record<string, boolean>;
  streak: { current: number; longest: number; today: string; readToday: number };
}

export const timeZone = () => {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || "UTC";
  } catch {
    return "UTC";
  }
};

export const meApi = {
  pulse: () => call<ServerPulse>(`/me/pulse?tz=${encodeURIComponent(timeZone())}`),
  bookmark: (id: string, saved: boolean) => call("/me/bookmarks", { json: { id, saved } }),
  follow: (kind: string, value: string, on: boolean) => call("/me/follows", { json: { kind, value, on } }),
  prefs: (body: { notify?: Record<string, boolean>; timezone?: string }) => call("/me/prefs", { json: body }),
  clearHistory: () => call("/me/history/clear", { method: "POST" }),
  startRead: (id: string) => call<{ readId: number }>("/me/reads", { json: { id, timezone: timeZone() } }),
  completeRead: (readId: number, activeSeconds: number) =>
    call<{ counted: boolean; day: string }>(`/me/reads/${readId}/complete`, { json: { activeSeconds } }),
};
