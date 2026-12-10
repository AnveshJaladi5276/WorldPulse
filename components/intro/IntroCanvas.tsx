"use client";

import { Suspense, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { SpiralGallery } from "./SpiralGallery";
import { PulseLogo, type LogoMesh } from "./PulseLogo";
import { CAMERA, LOGO_TILT, SceneDirector } from "./SceneDirector";
import { GapMarker } from "./GapMarker";
import { useDeviceTier } from "@/hooks/useDeviceTier";
import { NEWS_IMAGES } from "@/lib/assets/newsImages";
import type { ScrollStore } from "@/hooks/useScrollProgress";

interface IntroCanvasProps {
  scroll: RefObject<ScrollStore>;
  readout: RefObject<HTMLElement | null>;
  debug: boolean;
}

/** The 3D scene: news spiral, PULSE logo, and the scroll-driven camera. */
export default function IntroCanvas({ scroll, readout, debug }: IntroCanvasProps) {
  const tier = useDeviceTier();
  const layout = useMemo(
    () =>
      tier === "low"
        ? { radius: 6.4, turns: 1.5, pitch: 3.4, cardWidth: 1.8, phase: Math.PI, seed: 11 }
        : { radius: 10.6, turns: 2.0, pitch: 3.0, cardWidth: 2.45, phase: Math.PI, seed: 11 },
    [tier],
  );
  const count = tier === "low" ? 22 : NEWS_IMAGES.length;

  const galleryLift = useRef<THREE.Group>(null);
  const gallerySpin = useRef<THREE.Group>(null);
  const logoGroup = useRef<THREE.Group>(null);
  const logo = useRef<LogoMesh>(null);

  return (
    <Canvas
      flat
      frameloop="demand"
      dpr={tier === "low" ? [1, 1.5] : [1, 2]}
      camera={{ fov: CAMERA.fov, near: 0.02, far: 200, position: [0, CAMERA.y, CAMERA.z] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      style={{ position: "fixed", inset: 0, background: "#000" }}
      aria-hidden
    >
      <SceneDirector
        tier={tier}
        scrollRef={scroll}
        galleryLiftRef={galleryLift}
        gallerySpinRef={gallerySpin}
        logoGroupRef={logoGroup}
        logoRef={logo}
        readoutRef={readout}
      />

      <group ref={galleryLift}>
        {/* Tilt the ring so it reads as a sweeping spiral, as in the storyboard. */}
        <group rotation={[0.08, 0, -0.14]} position={[0, -0.4, 0]}>
          <SpiralGallery ref={gallerySpin} tier={tier} layout={layout} count={count} fog={[14, 34]} />
        </group>
      </group>

      {/* The logo faces the opening camera, so it reads flat and centred. */}
      <group rotation={[-LOGO_TILT, 0, 0]}>
        <group ref={logoGroup}>
          <Suspense fallback={null}>
            <PulseLogo ref={logo} />
          </Suspense>
          {debug && <GapMarker />}
        </group>
      </group>
    </Canvas>
  );
}
