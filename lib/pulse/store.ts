"use client";

import { useSyncExternalStore } from "react";
import { localDay } from "./dates";
import { recordRead, type ReadLog } from "./streak";

/**
 * Personal data (saved stories, history, follows, reading log, preferences). Until accounts are
 * connected it lives in this browser's localStorage, and the UI says so; the same shape will be
 * synced to the backend (bookmarks, reading_logs, user_streaks tables) with server-side checks.
 */
export interface NotificationPrefs {
  breaking: boolean;
  followedTopics: boolean;
  followedCountries: boolean;
  eventUpdates: boolean;
  savedStories: boolean;
}

export interface PulseState {
  saved: { id: string; at: number }[];
  history: { id: string; at: number }[];
  follows: { countries: string[]; categories: string[]; topics: string[] };
  reads: ReadLog;
  recentSearches: string[];
  notify: NotificationPrefs;
}

const KEY = "wp-pulse-v1";

export const EMPTY_STATE: PulseState = {
  saved: [],
  history: [],
  follows: { countries: [], categories: [], topics: [] },
  reads: {},
  recentSearches: [],
  notify: { breaking: true, followedTopics: true, followedCountries: true, eventUpdates: true, savedStories: false },
};

let state: PulseState = EMPTY_STATE;
let loaded = false;
const listeners = new Set<() => void>();

function load() {
  if (loaded || typeof window === "undefined") return;
  loaded = true;
  try {
    const raw = localStorage.getItem(KEY);
    if (raw) {
      const v = JSON.parse(raw) as Partial<PulseState>;
      state = {
        ...EMPTY_STATE,
        ...v,
        follows: { ...EMPTY_STATE.follows, ...v.follows },
        notify: { ...EMPTY_STATE.notify, ...v.notify },
      };
    }
  } catch {
    state = EMPTY_STATE;
  }
}

function set(next: PulseState) {
  state = next;
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    /* storage full or blocked: keep working in memory */
  }
  listeners.forEach((l) => l());
}

function subscribe(l: () => void) {
  load();
  listeners.add(l);
  const onStorage = (e: StorageEvent) => {
    if (e.key === KEY) {
      loaded = false;
      load();
      listeners.forEach((x) => x());
    }
  };
  window.addEventListener("storage", onStorage);
  return () => {
    listeners.delete(l);
    window.removeEventListener("storage", onStorage);
  };
}

function snapshot() {
  load();
  return state;
}

export function usePulseState(): PulseState {
  return useSyncExternalStore(subscribe, snapshot, () => EMPTY_STATE);
}

const toggle = (list: string[], v: string) => (list.includes(v) ? list.filter((x) => x !== v) : [...list, v]);

export const pulseActions = {
  toggleSaved(id: string) {
    const s = snapshot();
    const has = s.saved.some((x) => x.id === id);
    set({ ...s, saved: has ? s.saved.filter((x) => x.id !== id) : [{ id, at: Date.now() }, ...s.saved] });
  },
  opened(id: string) {
    const s = snapshot();
    set({ ...s, history: [{ id, at: Date.now() }, ...s.history.filter((x) => x.id !== id)].slice(0, 100) });
  },
  /** Called by the reader only after 10 s of active, visible reading. */
  finishedReading(id: string) {
    const s = snapshot();
    const reads = recordRead(s.reads, localDay(), id);
    if (reads !== s.reads) set({ ...s, reads });
  },
  toggleFollow(kind: keyof PulseState["follows"], value: string) {
    const s = snapshot();
    set({ ...s, follows: { ...s.follows, [kind]: toggle(s.follows[kind], value) } });
  },
  rememberSearch(text: string) {
    const t = text.trim();
    if (t.length < 2) return;
    const s = snapshot();
    set({ ...s, recentSearches: [t, ...s.recentSearches.filter((x) => x.toLowerCase() !== t.toLowerCase())].slice(0, 6) });
  },
  clearSearches() {
    set({ ...snapshot(), recentSearches: [] });
  },
  setNotify(key: keyof NotificationPrefs, on: boolean) {
    const s = snapshot();
    set({ ...s, notify: { ...s.notify, [key]: on } });
  },
  clearHistory() {
    set({ ...snapshot(), history: [] });
  },
};
