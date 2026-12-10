"use client";

import { useSyncExternalStore } from "react";

export type DeviceTier = "high" | "low";

const QUERY = "(max-width: 767px), (pointer: coarse) and (max-width: 1100px)";

function subscribe(cb: () => void) {
  const mq = window.matchMedia(QUERY);
  mq.addEventListener("change", cb);
  return () => mq.removeEventListener("change", cb);
}

/** "low" on phones and small touch tablets: fewer cards, smaller textures, lower pixel ratio. */
export function useDeviceTier(): DeviceTier {
  return useSyncExternalStore(
    subscribe,
    () => (window.matchMedia(QUERY).matches ? "low" : "high"),
    () => "high",
  );
}
