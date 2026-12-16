"use client";

import { useCallback, useEffect, useLayoutEffect, useRef, useSyncExternalStore } from "react";
import { clearArrivalHandoff, readArrivalHandoff } from "@/lib/auth/arrivalHandoff";
import { rasterize } from "@/lib/auth/rasterize";
import type { JourneyControl } from "./journey/runJourney";
import { globeLink } from "@/lib/pulse/globe/arrivalLink";
import { GLOBE_START_FACTOR } from "@/lib/auth/journey";
import { hasWebGL } from "@/lib/intro/webgl";
import { PageFrame } from "./AuthPage";
import { OtpCard } from "./OtpCard";

const RM = "(prefers-reduced-motion: reduce)";
const TIER = "(max-width: 767px), (pointer: coarse) and (max-width: 1100px)";
const listeners = new Set<() => void>();
const subscribe = (cb: () => void) => {
  listeners.add(cb);
  const mq = window.matchMedia(RM);
  mq.addEventListener("change", cb);
  return () => {
    listeners.delete(cb);
    mq.removeEventListener("change", cb);
  };
};
const snapshot = () => (window.matchMedia(RM).matches || !hasWebGL() ? null : readArrivalHandoff());
const serverSnapshot = () => null;
const noop = () => {};

/**
 * Right after sign-in, the dashboard opens under a copy of the verified code page. A black hole
 * swallows it, the camera turns to the Milky Way and flies through the solar system down to
 * Earth, landing on the dashboard's own globe. Only right after a sign-in in this tab (see
 * arrivalHandoff); never on reload, later visits, with reduced motion or without WebGL.
 * A click, tap or key press skips to the dashboard. Dev: `?journeyAt=<seconds>` holds one moment.
 */
export function CosmicArrival() {
  const handoff = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const rootRef = useRef<HTMLDivElement>(null);
  const sheetRef = useRef<HTMLDivElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);
  const control = useRef<JourneyControl | null>(null);

  const finish = useCallback(() => {
    control.current?.stop();
    control.current = null;
    globeLink.setFactor(null);
    delete document.documentElement.dataset.arrival;
    clearArrivalHandoff();
    listeners.forEach((l) => l());
  }, []);

  // Hide the dashboard's text before it is ever painted, and park the globe far away.
  useLayoutEffect(() => {
    if (!handoff) return;
    document.documentElement.dataset.arrival = "";
    globeLink.setFactor(GLOBE_START_FACTOR);
    return () => {
      delete document.documentElement.dataset.arrival;
      globeLink.setFactor(null);
    };
  }, [handoff]);

  useEffect(() => {
    if (!handoff) return;
    let cancelled = false;
    const freeze = new URLSearchParams(location.search).get("journeyAt");
    const freezeAt = freeze !== null && Number.isFinite(Number(freeze)) ? Number(freeze) : null;
    (async () => {
      const sheet = sheetRef.current;
      const stage = stageRef.current;
      if (!sheet || !stage) return;
      // Let the copied page and its sky paint once, then take a picture of it.
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const [picture, { runJourney }] = await Promise.all([rasterize(sheet), import("./journey/runJourney")]);
      if (cancelled) return;
      try {
        control.current = runJourney({
          container: stage,
          page: picture,
          tier: window.matchMedia(TIER).matches ? "low" : "high",
          freezeAt,
          onFrame: (f) => {
            sheet.style.opacity = String(f.domOpacity);
            sheet.style.visibility = f.domOpacity <= 0.001 ? "hidden" : "visible";
            const root = rootRef.current;
            if (root) {
              root.style.opacity = String(f.overlay);
              root.style.pointerEvents = f.overlay > 0.4 ? "auto" : "none";
            }
            globeLink.setFactor(f.done ? null : f.globeFactor);
            if (f.ui > 0) delete document.documentElement.dataset.arrival;
          },
          onDone: finish,
        });
      } catch {
        finish(); // WebGL failed: just show the dashboard
      }
    })();
    const skip = (e: Event) => {
      if (e instanceof KeyboardEvent && ["Shift", "Control", "Alt", "Meta"].includes(e.key)) return;
      finish();
    };
    window.addEventListener("keydown", skip);
    return () => {
      cancelled = true;
      window.removeEventListener("keydown", skip);
      control.current?.stop();
      control.current = null;
    };
  }, [handoff, finish]);

  if (!handoff) return null;
  return (
    <div
      ref={rootRef}
      onPointerDown={finish}
      className="fixed inset-0 z-[60] cursor-pointer overflow-hidden bg-black"
      title="Skip to the dashboard"
    >
      <div ref={stageRef} aria-hidden className="absolute inset-0" />
      <div ref={sheetRef} aria-hidden inert className="absolute inset-0 overflow-hidden bg-wp-bg font-body text-wp-fg">
        <PageFrame footer={null}>
          <OtpCard
            cardRef={cardRef}
            email={handoff.email}
            resendAt={handoff.resendAt ?? 0}
            busy={null}
            error={null}
            notice={null}
            success
            focusSignal={0}
            inert
            initialCode={handoff.code || "••••••"}
            onVerify={noop}
            onResend={noop}
            onBack={noop}
          />
        </PageFrame>
      </div>
      <p className="sr-only" role="status">
        Signed in. Opening your dashboard — press any key to skip.
      </p>
    </div>
  );
}
