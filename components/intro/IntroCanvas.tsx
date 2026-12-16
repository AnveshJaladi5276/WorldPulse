"use client";

import { Suspense, useRef, type RefObject } from "react";
import * as THREE from "three";
import { Canvas } from "@react-three/fiber";
import { SpiralGallery, type GalleryMotion } from "./SpiralGallery";
import { PulseLogo, type LogoMesh } from "./PulseLogo";
import { SceneDirector, useIntroFit } from "./SceneDirector";
import { GapMarker } from "./GapMarker";
import { LightGlow, type GlowMesh } from "./LightGlow";
import { useDeviceTier, type DeviceTier } from "@/hooks/useDeviceTier";
import { CAMERA } from "@/lib/intro/introFit";
import type { IntroController } from "@/lib/intro/introController";

interface IntroCanvasProps {
  controllerRef: RefObject<IntroController>;
  loginLayerRef: RefObject<HTMLElement | null>;
  /** Full-screen wash of the light at the end of the dive. */
  veilRef: RefObject<HTMLElement | null>;
  hintRef: RefObject<HTMLElement | null>;
  readoutRef: RefObject<HTMLElement | null>;
  onLoginShown: () => void;
  /** Stops rendering (the last frame stays on screen) once the login is open. */
  paused: boolean;
  reducedMotion: boolean;
  debug: boolean;
}

/** The 3D scene: endless news spiral, PULSE logo, and the camera. */
export default function IntroCanvas(props: IntroCanvasProps) {
  const tier = useDeviceTier();
  return (
    <Canvas
      flat
      frameloop={props.paused ? "never" : "always"}
      dpr={tier === "low" ? [1, 1.5] : [1, 2]}
      camera={{ fov: CAMERA.fov, near: 0.02, far: 200, position: [0, 0, 16] }}
      gl={{ antialias: true, powerPreference: "high-performance" }}
      style={{ position: "fixed", inset: 0, background: "#000" }}
      aria-hidden
    >
      <Scene {...props} tier={tier} />
    </Canvas>
  );
}

function Scene({ tier, debug, ...props }: IntroCanvasProps & { tier: DeviceTier }) {
  const fit = useIntroFit();
  const motionRef = useRef<GalleryMotion>({ spin: 0, rise: 0, opacity: 1, logoWidth: 0, logoHeight: 0 });
  const logoGroup = useRef<THREE.Group>(null);
  const logo = useRef<LogoMesh>(null);
  const glow = useRef<GlowMesh>(null);

  return (
    <>
      <SceneDirector
        reducedMotion={props.reducedMotion}
        controllerRef={props.controllerRef}
        motionRef={motionRef}
        logoGroupRef={logoGroup}
        logoRef={logo}
        glowRef={glow}
        loginLayerRef={props.loginLayerRef}
        veilRef={props.veilRef}
        hintRef={props.hintRef}
        readoutRef={props.readoutRef}
        onLoginShown={props.onLoginShown}
      />
      <SpiralGallery tier={tier} turns={fit.turns} pitch={fit.pitch} fog={fit.fog} motionRef={motionRef} />
      {/* The logo sits on the column's axis and always draws on top of the cards. */}
      <group ref={logoGroup}>
        <LightGlow ref={glow} />
        <Suspense fallback={null}>
          <PulseLogo ref={logo} />
        </Suspense>
        {debug && <GapMarker />}
      </group>
    </>
  );
}
