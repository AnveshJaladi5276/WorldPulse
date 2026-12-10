"use client";

import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { pose, SEQ_TOTAL } from "@/lib/intro/timeline";
import { damp, lerp } from "@/lib/intro/easing";
import { CAMERA, cameraDistance, introFit, logoWidthAt, type IntroFit } from "@/lib/intro/introFit";
import { GAP_WIDTH_U, LOGO_ASPECT, LS_GAP_UV } from "@/lib/intro/logoConfig";
import type { IntroController } from "@/lib/intro/introController";
import type { GalleryMotion } from "./SpiralGallery";
import type { LogoMesh } from "./PulseLogo";

/** Idle drift of the spiral: spin (rad/s) and upward rise (units/s). */
const IDLE = { spin: 0.16, rise: 0.3 } as const;
/** How strongly scrolling reverses the spiral (per unit of progress/second). */
const SCROLL_REVERSE = 5;
const MAX_BLUR = 0.014;

export interface SceneDirectorProps {
  reducedMotion: boolean;
  controllerRef: RefObject<IntroController>;
  motionRef: RefObject<GalleryMotion>;
  logoGroupRef: RefObject<THREE.Group | null>;
  logoRef: RefObject<LogoMesh | null>;
  /** DOM elements driven per frame. */
  loginLayerRef: RefObject<HTMLElement | null>;
  hintRef: RefObject<HTMLElement | null>;
  readoutRef: RefObject<HTMLElement | null>;
  onLoginShown: () => void;
}

export function useIntroFit(): IntroFit {
  const size = useThree((s) => s.size);
  return useMemo(
    () => introFit(size.width / Math.max(1, size.height), LOGO_ASPECT, GAP_WIDTH_U),
    [size.width, size.height],
  );
}

/**
 * Runs the intro every frame: advances the scroll controller, drives the spiral's motion,
 * the camera, the logo and the DOM overlays. Nothing here re-renders React.
 */
export function SceneDirector({
  reducedMotion,
  controllerRef,
  motionRef,
  logoGroupRef,
  logoRef,
  loginLayerRef,
  hintRef,
  readoutRef,
  onLoginShown,
}: SceneDirectorProps) {
  const fit = useIntroFit();
  const live = useRef({ flow: 1, loginShown: false });

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const camera = state.camera as THREE.PerspectiveCamera;
    const c = controllerRef.current;
    c.update(dt);
    if (reducedMotion && c.complete && c.sinceComplete < SEQ_TOTAL - 0.8) c.sinceComplete = SEQ_TOTAL - 0.8;
    const t = pose(c.p, c.complete ? c.sinceComplete : -1);
    const s = live.current;

    // Spiral flow: drifts up and spins on its own; scrolling in reverses it, and when an
    // unfinished scroll relaxes back the flow swings forward again. Damped so every change of
    // direction is gradual.
    const flowTarget = c.complete ? 0.35 : Math.max(-3, Math.min(3, 1 - SCROLL_REVERSE * c.velocity));
    s.flow = damp(s.flow, flowTarget, 2.5, dt);
    const motion = motionRef.current;
    const k = reducedMotion ? 0 : 1;
    motion.spin += IDLE.spin * s.flow * k * dt;
    motion.rise += IDLE.rise * s.flow * k * dt;
    motion.opacity = t.galleryOpacity;

    // Logo grows on screen while the camera flies into the spiral toward it.
    const w = c.complete ? fit.logoHold : logoWidthAt(fit, t.approach);
    logoGroupRef.current?.scale.setScalar(w);
    const logo = logoRef.current;
    if (logo) {
      logo.material.uniforms.uBlur.value = t.blur * MAX_BLUR;
      logo.material.uniforms.uOpacity.value = t.logoOpacity;
    }

    // Camera: straight in along the axis, then aim slides onto the L–S gap for the dive.
    const d = cameraDistance(fit, t.approach, t.zoom);
    const gx = (LS_GAP_UV.u - 0.5) * w * t.gapAim;
    const gy = ((LS_GAP_UV.v - 0.5) / LOGO_ASPECT) * w * t.gapAim;
    camera.position.set(gx, gy, d);
    camera.rotation.set(0, 0, -0.06 * t.zoom);
    const fov = lerp(CAMERA.fov, CAMERA.fovEnd, t.zoom);
    if (Math.abs(camera.fov - fov) > 1e-4) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    // DOM overlays.
    const hint = hintRef.current;
    if (hint) hint.style.opacity = String(c.complete ? 0 : Math.max(0, 1 - c.p * 5));
    const layer = loginLayerRef.current;
    if (layer) {
      layer.style.opacity = String(t.login);
      layer.style.visibility = t.login > 0 ? "visible" : "hidden";
      layer.style.transform = `translateY(${(1 - t.login) * 14}px)`;
    }
    if (!c.complete) s.loginShown = false;
    else if (t.login >= 1 && !s.loginShown) {
      s.loginShown = true;
      onLoginShown();
    }
    const readout = readoutRef.current;
    if (readout) readout.textContent = `${t.stage}  p=${c.p.toFixed(3)}  flow=${s.flow.toFixed(2)}`;
  });

  return null;
}
