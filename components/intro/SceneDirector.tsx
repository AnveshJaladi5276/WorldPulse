"use client";

import { useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { pose } from "@/lib/intro/timeline";
import { damp, lerp } from "@/lib/intro/easing";
import { CAMERA, cameraDistance, introFit, logoWidthAt, type IntroFit } from "@/lib/intro/introFit";
import { GAP_WIDTH_U, LOGO_ASPECT, LS_GAP_UV } from "@/lib/intro/logoConfig";
import type { IntroController } from "@/lib/intro/introController";
import type { GalleryMotion } from "./SpiralGallery";
import type { LogoMesh } from "./PulseLogo";

/** Idle drift of the spiral: spin (rad/s) and upward rise (units/s). */
const IDLE = { spin: 0.16, rise: 0.3 } as const;
/**
 * How strongly scrolling drives the photos (per unit of progress/second). Scrolling down moves
 * the loop downward, scrolling up moves it upward — speed follows scroll speed. The spin turns
 * the opposite way while scrolling. The rise gain is high on purpose: turning a helix also looks
 * like vertical motion (a barber pole), so the scroll-driven movement must clearly outweigh it.
 */
const SCROLL_RISE = 130;
const MAX_RISE_FLOW = 50;
const SCROLL_SPIN = 10;
const MAX_FLOW = 14;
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
  const live = useRef({ riseFlow: 1, spinFlow: 1, loginShown: false });

  useFrame((state, rawDt) => {
    const dt = Math.min(rawDt, 0.1);
    const camera = state.camera as THREE.PerspectiveCamera;
    const c = controllerRef.current;
    c.update(dt);
    const t = pose(c.p);
    const s = live.current;

    // Spiral flow: drifts up and spins on its own. Scroll speed takes over: scrolling down sends
    // the photos downward (up sends them upward) while the spin turns the other way. Damped
    // so it accelerates and settles smoothly.
    const clampFlow = (x: number) => Math.max(-MAX_FLOW, Math.min(MAX_FLOW, x));
    const calm = 1 - 0.65 * t.zoom;
    const riseTarget = Math.max(-MAX_RISE_FLOW, Math.min(MAX_RISE_FLOW, 1 - SCROLL_RISE * c.scrollRate));
    s.riseFlow = damp(s.riseFlow, riseTarget * calm, 7, dt);
    s.spinFlow = damp(s.spinFlow, clampFlow(1 - SCROLL_SPIN * c.velocity) * calm, 4, dt);
    const motion = motionRef.current;
    const k = reducedMotion ? 0 : 1;
    motion.spin += IDLE.spin * s.spinFlow * k * dt;
    motion.rise += IDLE.rise * s.riseFlow * k * dt;
    motion.opacity = t.galleryOpacity;

    // Logo grows on screen while the camera flies into the spiral toward it.
    const w = logoWidthAt(fit, t.approach);
    logoGroupRef.current?.scale.setScalar(w);
    motion.logoWidth = w;
    motion.logoHeight = w / LOGO_ASPECT;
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
    if (hint) hint.style.opacity = String(Math.max(0, 1 - c.p * 8));
    const layer = loginLayerRef.current;
    if (layer) {
      layer.style.opacity = String(t.login);
      layer.style.visibility = t.login > 0 ? "visible" : "hidden";
      // No transform once fully shown: fixed-position children (the rocket overlay) must use the viewport.
      layer.style.transform = t.login >= 1 ? "none" : `translateY(${(1 - t.login) * 14}px)`;
    }
    if (!c.complete) s.loginShown = false;
    else if (!s.loginShown) {
      s.loginShown = true;
      onLoginShown();
    }
    const readout = readoutRef.current;
    if (readout) readout.textContent = `${t.stage}  p=${c.p.toFixed(3)}  rise=${s.riseFlow.toFixed(2)} spin=${s.spinFlow.toFixed(2)}`;
  });

  return null;
}
