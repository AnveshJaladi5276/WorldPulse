"use client";

import { useSyncExternalStore } from "react";
import { localDay } from "@/lib/pulse/dates";

function subscribeMinute(cb: () => void) {
  const id = window.setInterval(cb, 60_000);
  document.addEventListener("visibilitychange", cb);
  return () => {
    window.clearInterval(id);
    document.removeEventListener("visibilitychange", cb);
  };
}

/** Current time to the minute (null while server-rendering). */
export const useNow = (): number | null => useSyncExternalStore(subscribeMinute, () => Math.floor(Date.now() / 60_000) * 60_000, () => null);

/** Today on the reader's calendar; changes at midnight. Null while server-rendering (the server can't know the reader's day). */
export const useToday = (): string | null => useSyncExternalStore(subscribeMinute, () => localDay(), () => null);
