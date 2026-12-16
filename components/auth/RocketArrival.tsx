"use client";

import { useCallback, useRef, useSyncExternalStore } from "react";
import { clearRocketHandoff, readRocketHandoff } from "@/lib/auth/rocketHandoff";
import { PageFrame } from "./AuthPage";
import { OtpCard } from "./OtpCard";
import { PageTurnTransition } from "./PageTurnTransition";

const RM = "(prefers-reduced-motion: reduce)";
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
const snapshot = () => (window.matchMedia(RM).matches ? null : readRocketHandoff());
const serverSnapshot = () => null;
const noop = () => {};

/**
 * Right after sign-in, the dashboard opens under a copy of the verified code page. The rocket
 * grabs that page's bottom-left corner and turns it away, revealing the dashboard. Only right after
 * a sign-in in this tab (see rocketHandoff); never on reload, later visits or with reduced motion.
 */
export function RocketArrival() {
  const handoff = useSyncExternalStore(subscribe, snapshot, serverSnapshot);
  const sheetRef = useRef<HTMLDivElement>(null);
  const cardRef = useRef<HTMLDivElement>(null);

  const done = useCallback(() => {
    clearRocketHandoff();
    listeners.forEach((l) => l());
  }, []);

  if (!handoff) return null;
  return (
    <>
      <div
        ref={sheetRef}
        aria-hidden
        inert
        className="fixed inset-0 z-[60] overflow-hidden bg-wp-bg font-body text-wp-fg"
      >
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
      <PageTurnTransition sheetRef={sheetRef} onDone={done} />
    </>
  );
}
