"use client";

import { useEffect, useMemo, useRef, type RefObject } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { timeline } from "@/lib/intro/timeline";
import { damp, lerp } from "@/lib/intro/easing";
import { distanceForSpan, logoWidthForArea } from "@/lib/intro/logoFit";
import { GAP_WIDTH_U, LOGO_ASPECT, LS_GAP_UV } from "@/lib/intro/logoConfig";
import { attachRenderer, consumeSnap, type ScrollStore } from "@/hooks/useScrollProgress";
import type { DeviceTier } from "@/hooks/useDeviceTier";
import type { LogoMesh } from "./PulseLogo";

/** Opening camera: elevated, looking down at the centre of the spiral. */
export const CAMERA = { fov: 46, fovEnd: 52, y: 7.2, z: 20.5 } as const;
const D0 = Math.hypot(CAMERA.y, CAMERA.z);
/** The logo is tilted to face the opening camera; the camera then travels along that axis. */
export const LOGO_TILT = Math.atan2(CAMERA.y, CAMERA.z);
/** How far the gallery rises (world units) — enough for the farthest cards to clear the frame. */
const GALLERY_RISE = 22;
/** Blur at full strength, in logo-width units. */
const MAX_BLUR = 0.014;

export interface SceneDirectorProps {
  tier: DeviceTier;
  scrollRef: RefObject<ScrollStore>;
  galleryLiftRef: RefObject<THREE.Group | null>;
  gallerySpinRef: RefObject<THREE.Group | null>;
  logoGroupRef: RefObject<THREE.Group | null>;
  logoRef: RefObject<LogoMesh | null>;
  /** Optional DOM readout for ?debug. */
  readoutRef: RefObject<HTMLElement | null>;
}

/**
 * Applies the scroll timeline to the scene every frame. Nothing here causes React renders:
 * all updates are direct mutations of three.js objects through refs.
 */
export function SceneDirector({
  tier,
  scrollRef,
  galleryLiftRef,
  gallerySpinRef,
  logoGroupRef,
  logoRef,
  readoutRef,
}: SceneDirectorProps) {
  const size = useThree((s) => s.size);
  const invalidate = useThree((s) => s.invalidate);
  const live = useRef({ p: 0, opacity: -1 });
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), e: new THREE.Euler(), tilt: new THREE.Euler(-LOGO_TILT, 0, 0) }), []);

  // Framing depends on the viewport: logo sizes for the opening and the 25% milestone, and the
  // final camera distance at which the L–S gap fills most of the screen.
  const fit = useMemo(() => {
    const aspect = size.width / Math.max(1, size.height);
    const milestone = logoWidthForArea({
      fovDeg: CAMERA.fov,
      viewportAspect: aspect,
      distance: D0,
      logoAspect: LOGO_ASPECT,
      areaFraction: 0.25,
      maxWidthFraction: 0.84,
    });
    const base = milestone * (tier === "low" ? 0.56 : 0.46);
    const dEnd = distanceForSpan(GAP_WIDTH_U * milestone, 0.72, CAMERA.fovEnd, aspect);
    return { milestone, base, dEnd };
  }, [size.width, size.height, tier]);

  // Re-attach (and snap) whenever framing changes, e.g. after a resize.
  useEffect(() => attachRenderer(scrollRef.current, invalidate), [scrollRef, invalidate, fit]);

  useFrame((state, dt) => {
    const camera = state.camera as THREE.PerspectiveCamera;
    const store = scrollRef.current;
    const s = live.current;
    if (consumeSnap(store)) {
      s.p = store.target;
    } else {
      s.p = damp(s.p, store.target, 9, Math.min(dt, 0.1));
      if (Math.abs(store.target - s.p) < 1e-5) s.p = store.target;
    }
    if (s.p !== store.target) invalidate(); // keep easing until we arrive

    const t = timeline(s.p);

    // Gallery: rises and turns, then fades so it is guaranteed gone at the milestone.
    const lift = galleryLiftRef.current;
    if (lift) {
      lift.position.y = t.galleryLift * GALLERY_RISE;
      lift.visible = t.galleryOpacity > 0;
    }
    const spin = gallerySpinRef.current;
    if (spin) {
      spin.rotation.y = t.galleryTurn;
      if (t.galleryOpacity !== s.opacity) {
        s.opacity = t.galleryOpacity;
        spin.traverse((o) => {
          const m = (o as THREE.Mesh).material as THREE.ShaderMaterial | undefined;
          if (m?.uniforms?.uOpacity) m.uniforms.uOpacity.value = t.galleryOpacity;
        });
      }
    }

    // Logo: grows from its opening size to the 25% milestone, then stays that size while the
    // camera travels toward it.
    const scale = lerp(fit.base, fit.milestone, t.logoGrow);
    logoGroupRef.current?.scale.setScalar(scale);
    const logo = logoRef.current;
    if (logo) {
      logo.material.uniforms.uBlur.value = t.blur * MAX_BLUR;
      logo.material.uniforms.uOpacity.value = t.logoOpacity;
    }

    // Camera: in the logo's own frame, dolly along its axis (exponential, so the approach feels
    // like constant speed) while the aim slides from the logo centre onto the L–S gap.
    const d = D0 * Math.pow(fit.dEnd / D0, t.zoom);
    const gx = (LS_GAP_UV.u - 0.5) * scale * t.gapAim;
    const gy = ((LS_GAP_UV.v - 0.5) / LOGO_ASPECT) * scale * t.gapAim;
    camera.position.copy(tmp.v.set(gx, gy, d).applyEuler(tmp.tilt));
    camera.quaternion.setFromEuler(tmp.e.set(-LOGO_TILT, 0, -0.06 * t.zoom));
    const fov = lerp(CAMERA.fov, CAMERA.fovEnd, t.zoom);
    if (Math.abs(camera.fov - fov) > 1e-4) {
      camera.fov = fov;
      camera.updateProjectionMatrix();
    }

    const readout = readoutRef.current;
    if (readout) readout.textContent = `${t.stage}  ${(s.p * 100).toFixed(1)}%`;
  });

  return null;
}
