"use client";

import dynamic from "next/dynamic";

// WebGL only runs in the browser, so the canvas is excluded from the server render.
const IntroCanvas = dynamic(() => import("./IntroCanvas"), { ssr: false });

export function IntroExperience() {
  return (
    <main className="relative min-h-dvh bg-void">
      <h1 className="sr-only">WORLD PULSE — The World, In Every Pulse</h1>
      <IntroCanvas />
    </main>
  );
}
