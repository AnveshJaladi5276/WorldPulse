"use client";

import { Suspense, useMemo } from "react";
import { Canvas } from "@react-three/fiber";
import { SpiralGallery } from "./SpiralGallery";
import { PulseLogo } from "./PulseLogo";
import { useDeviceTier } from "@/hooks/useDeviceTier";
import { NEWS_IMAGES } from "@/lib/assets/newsImages";

const CAM_Y = 7.2;
const CAM_Z = 20.5;

/** Stage 1 composition: the news spiral with the logo alone at its centre. */
export default function IntroCanvas() {
  const tier = useDeviceTier();
  const layout = useMemo(
    () =>
      tier === "low"
        ? { radius: 6.4, turns: 1.5, pitch: 3.4, cardWidth: 1.8, phase: Math.PI, seed: 11 }
        : { radius: 10.6, turns: 2.0, pitch: 3.0, cardWidth: 2.45, phase: Math.PI, seed: 11 },
    [tier],
  );
  const count = tier === "low" ? 22 : NEWS_IMAGES.length;

  return (
    <Canvas
      flat
      dpr={tier === "low" ? [1, 1.5] : [1, 2]}
      camera={{ fov: 46, near: 0.05, far: 200, position: [0, CAM_Y, CAM_Z] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      onCreated={({ camera }) => camera.lookAt(0, 0, 0)}
      style={{ position: "fixed", inset: 0, background: "#000" }}
    >
      {/* Tilt the ring so it reads as a sweeping spiral, as in the storyboard. */}
      <group rotation={[0.08, 0, -0.14]} position={[0, -0.4, 0]}>
        <SpiralGallery tier={tier} layout={layout} count={count} fog={[14, 34]} />
      </group>
      {/* The logo faces the camera so it reads flat and centred, like the storyboard. */}
      <Suspense fallback={null}>
        <group rotation={[-Math.atan2(CAM_Y, CAM_Z), 0, 0]}>
          <PulseLogo width={tier === "low" ? 4.6 : 6.2} />
        </group>
      </Suspense>
    </Canvas>
  );
}
