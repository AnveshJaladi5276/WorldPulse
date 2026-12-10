"use client";

import { useEffect, useState } from "react";
import { LoginScreen } from "@/components/auth/LoginScreen";

/**
 * Fallback for visitors who prefer reduced motion or whose browser has no WebGL: the logo alone
 * on black, then a simple fade to the login. No camera movement, no spinning gallery.
 */
export function StaticIntro({ reason }: { reason: "reduced-motion" | "no-webgl" | "forced" }) {
  const [open, setOpen] = useState(false);

  useEffect(() => {
    if (open) return;
    const go = () => setOpen(true);
    // Same direction as the 3D intro: the upward gesture enters, the opposite does nothing.
    let touchY: number | null = null;
    const onWheel = (e: WheelEvent) => {
      if (e.deltaY > 0) go();
    };
    const onTouchStart = (e: TouchEvent) => {
      touchY = e.touches[0]?.clientY ?? null;
    };
    const onTouchMove = (e: TouchEvent) => {
      const y = e.touches[0]?.clientY;
      if (y != null && touchY != null && touchY - y > 30) go();
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.target instanceof Element && e.target.closest("button, a, input")) return;
      if (["ArrowUp", "PageUp", "Enter"].includes(e.key)) {
        e.preventDefault();
        go();
      }
    };
    window.addEventListener("wheel", onWheel, { passive: true });
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("keydown", onKey);
    return () => {
      window.removeEventListener("wheel", onWheel);
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("keydown", onKey);
    };
  }, [open]);

  return (
    <main className="fixed inset-0 overflow-y-auto bg-void" data-intro-mode={reason}>
      <h1 className="sr-only">WORLD PULSE — The World, In Every Pulse</h1>

      <div
        className={`fixed inset-0 flex flex-col items-center justify-center gap-10 transition-opacity duration-500 ${
          open ? "pointer-events-none opacity-0" : "opacity-100"
        }`}
        aria-hidden={open}
        inert={open}
      >
        {/* eslint-disable-next-line @next/next/no-img-element -- the supplied logo artwork, static PNG */}
        <img src="/assets/logo/pulse-logo.png" alt="PULSE logo" width={883} height={664} className="h-auto w-[min(62vw,420px)]" />
        <button
          type="button"
          onClick={() => setOpen(true)}
          className="rounded-full border border-cream/40 px-6 py-2.5 text-xs tracking-[0.3em] text-cream/80 uppercase hover:border-cream hover:text-cream focus-visible:ring-2 focus-visible:ring-cream focus-visible:outline-none"
        >
          Enter
        </button>
      </div>

      <div
        className={`flex min-h-full items-center justify-center transition-opacity duration-500 ${open ? "opacity-100" : "opacity-0"}`}
        aria-hidden={!open}
        inert={!open}
      >
        <LoginScreen active={open} onReplay={() => setOpen(false)} />
      </div>
    </main>
  );
}
