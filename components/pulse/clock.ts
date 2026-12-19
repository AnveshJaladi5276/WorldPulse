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

/** Today on the reader's calendar; changes at midnight. Null while server-rendering (the server can't know the reader's day). */
export const useToday = (): string | null => useSyncExternalStore(subscribeMinute, () => localDay(), () => null);
