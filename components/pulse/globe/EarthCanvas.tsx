"use client";

import { Suspense, useEffect, useMemo, useRef, type ComponentRef, type RefObject } from "react";
import * as THREE from "three";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import { OrbitControls, useTexture } from "@react-three/drei";
import { atmosphereFragment, cloudFragment, earthFragment, earthVertex } from "@/lib/pulse/globe/earthShaders";
import { beginInteraction, createSpin, endInteraction, fitDistance, landingProgress, releaseSeek, seekPhase, startSeek, stepSpin } from "@/lib/pulse/globe/spin";
import { facingAngle, surfaceVector } from "@/lib/pulse/globe/countryPoints";
import { globeSearch, type GlobePlace, type PinOnScreen } from "@/lib/pulse/globe/searchLink";
import { globeLink } from "@/lib/pulse/globe/arrivalLink";
import { ATMOSPHERE_RADIUS, FOV, START_LONGITUDE, SUN_DIR, TILT as TILT_RAD } from "@/lib/pulse/globe/view";
import type { DeviceTier } from "@/hooks/useDeviceTier";

/** Imperative handle the page uses for the zoom buttons. */
export interface GlobeHandle {
  zoom: (direction: 1 | -1) => void;
  reset: () => void;
}

interface EarthCanvasProps {
  tier: DeviceTier;
  reducedMotion: boolean;
  handleRef: RefObject<GlobeHandle | null>;
  /** Vertical position of the globe's centre, as a fraction of the viewport height (0.5 = middle). */
  centerY: number;
  /** `?debug`: publish the spin state on <html data-globe-spin> for testing. */
  debug?: boolean;
}

const TILT = TILT_RAD;
const SUN = new THREE.Vector3(...SUN_DIR); // from the left; night side and city lights on the right
const VANISH = 0.6; // seconds for Earth to shrink away after a search that isn't about a place (and to return)
const CLOUD_DRIFT = 0.004; // rad/s, clouds slowly slide over the surface

/** Full-screen Earth: auto-rotates west→east, drag to turn, ctrl/pinch or buttons to zoom. */
export default function EarthCanvas({ tier, reducedMotion, handleRef, centerY, debug }: EarthCanvasProps) {
  return (
    <Canvas
      dpr={tier === "low" ? [1, 1.5] : [1, 1.75]}
      camera={{ fov: FOV, near: 0.05, far: 200, position: [0, 0, 4] }}
      gl={{ antialias: true, powerPreference: "high-performance", alpha: false }}
      style={{ position: "absolute", inset: 0, background: "#000" }}
      aria-hidden
    >
      <color attach="background" args={["#000000"]} />
      <Stars count={tier === "low" ? 700 : 1500} />
      <Suspense fallback={null}>
        <Earth tier={tier} reducedMotion={reducedMotion} handleRef={handleRef} centerY={centerY} debug={debug} />
      </Suspense>
    </Canvas>
  );
}

function Earth({ tier, reducedMotion, handleRef, centerY, debug }: EarthCanvasProps) {
  const p = tier === "low" ? "sm" : "lg";
  const [day, night, clouds, normal, spec] = useTexture([
    `/assets/earth/${p}-day.webp`,
    `/assets/earth/${p}-night.webp`,
    `/assets/earth/${p}-clouds.webp`,
    `/assets/earth/${p}-normal.webp`,
    `/assets/earth/${p}-specular.webp`,
  ]);
  const { gl, camera, size, clock } = useThree();
  const controls = useRef<ComponentRef<typeof OrbitControls>>(null);
  const spinGroup = useRef<THREE.Group>(null);
  const planet = useRef<THREE.Group>(null);
  const vanish = useRef(false);
  const presence = useRef(1); // 1 = Earth in full, 0 = gone
  const cloudMesh = useRef<THREE.Mesh>(null);
  const spin = useRef(createSpin(START_LONGITUDE));
  const zoomTarget = useRef<number | null>(null);
  // Search on the globe: the places pinned, and the camera move that goes with a landing.
  const places = useRef<GlobePlace[]>([]);
  const camMove = useRef<{ from: THREE.Vector3; to: THREE.Vector3 } | null>(null);
  const tmp = useMemo(() => ({ v: new THREE.Vector3(), q: new THREE.Vector3(), m: new THREE.Matrix4() }), []);

  useMemo(() => {
    const aniso = Math.min(8, gl.capabilities.getMaxAnisotropy());
    for (const t of [day, night]) t.colorSpace = THREE.SRGBColorSpace;
    for (const t of [day, night, clouds, normal, spec]) {
      t.anisotropy = aniso;
      t.needsUpdate = true;
    }
  }, [gl, day, night, clouds, normal, spec]);

  const earthMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: earthVertex,
        fragmentShader: earthFragment,
        uniforms: {
          dayMap: { value: day },
          nightMap: { value: night },
          normalMap: { value: normal },
          specMap: { value: spec },
          sunDir: { value: SUN },
        },
      }),
    [day, night, normal, spec],
  );
  const cloudMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: earthVertex,
        fragmentShader: cloudFragment,
        uniforms: { cloudMap: { value: clouds }, sunDir: { value: SUN }, opacity: { value: 0.9 } },
        transparent: true,
        depthWrite: false,
      }),
    [clouds],
  );
  const atmoMat = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: earthVertex,
        fragmentShader: atmosphereFragment,
        uniforms: { sunDir: { value: SUN }, limb: { value: Math.sqrt(1 - 1 / ATMOSPHERE_RADIUS ** 2) } },
        side: THREE.BackSide,
        transparent: true,
        blending: THREE.AdditiveBlending,
        depthWrite: false,
      }),
    [],
  );
  useEffect(() => () => [earthMat, cloudMat, atmoMat].forEach((m) => m.dispose()), [earthMat, cloudMat, atmoMat]);

  // Fit the globe to the screen; zoom range is relative to that.
  const aspect = size.width / size.height;
  const fit = fitDistance(FOV, aspect, aspect >= 1 ? 0.84 : 0.94);
  const minDist = Math.max(1.35, fit * 0.55);
  const maxDist = fit * 1.4;

  useEffect(() => {
    camera.position.setLength(fit);
    zoomTarget.current = null;
  }, [camera, fit]);

  // Move the globe's centre down the screen without moving the orbit target.
  useEffect(() => {
    const cam = camera as THREE.PerspectiveCamera;
    const shift = (centerY - 0.5) * size.height;
    cam.setViewOffset(size.width, size.height, 0, -shift, size.width, size.height);
    cam.updateProjectionMatrix();
    return () => {
      cam.clearViewOffset();
      cam.updateProjectionMatrix();
    };
  }, [camera, size.width, size.height, centerY]);

  // Mouse wheel scrolls the page; zoom only with ctrl/⌘ + wheel (also trackpad pinch) or touch pinch.
  // On touch screens a vertical swipe scrolls the page and a sideways drag turns the globe.
  useEffect(() => {
    const el = gl.domElement;
    const parent = el.parentElement;
    const onWheel = (e: WheelEvent) => {
      if (!e.ctrlKey && !e.metaKey) e.stopPropagation();
    };
    parent?.addEventListener("wheel", onWheel, { capture: true });
    el.style.setProperty("touch-action", "pan-y");
    return () => parent?.removeEventListener("wheel", onWheel, { capture: true });
  }, [gl]);

  useEffect(() => {
    handleRef.current = {
      zoom: (dir) => {
        const cur = zoomTarget.current ?? camera.position.length();
        zoomTarget.current = THREE.MathUtils.clamp(cur * (dir > 0 ? 0.8 : 1.25), minDist, maxDist);
      },
      reset: () => {
        zoomTarget.current = fit;
      },
    };
    return () => {
      handleRef.current = null;
    };
  }, [handleRef, camera, fit, minDist, maxDist]);

  // Tell the sign-in arrival journey the globe is on screen (it waits for this before handing over).
  useEffect(() => {
    globeLink.setReady(true);
    globeSearch.setAttached(true);
    return () => {
      globeLink.setReady(false);
      globeLink.setAngle(null);
      globeSearch.setAttached(false);
      globeSearch.publish({ phase: "idle", pins: [] });
    };
  }, []);

  /** Starts a search spin: lands with `target` turned towards the camera, the camera easing to face it. */
  const beginSearch = (target: GlobePlace | null, others: GlobePlace[], direct: boolean) => {
    const s = spin.current;
    places.current = target ? [target, ...others] : [];
    camMove.current = null;
    if (!target) {
      startSeek(s, null, direct);
      return;
    }
    const p = surfaceVector(target.lat, target.lon);
    // Camera direction in the globe's axis frame (undo the tilt), then the spin that faces it.
    const camDir = tmp.v.copy(camera.position).normalize();
    const q = tmp.q.copy(camDir).applyAxisAngle(new THREE.Vector3(0, 0, 1), -TILT);
    const a = facingAngle(p, [q.x, q.y, q.z]);
    startSeek(s, a, direct);
    // Where the place will be once landed (world space), clamped to the orbit's allowed elevation.
    const end = new THREE.Vector3(...p).applyAxisAngle(new THREE.Vector3(0, 1, 0), a).applyAxisAngle(new THREE.Vector3(0, 0, 1), TILT);
    const maxEl = Math.PI * 0.32;
    const el = THREE.MathUtils.clamp(Math.asin(THREE.MathUtils.clamp(end.y, -1, 1)), -maxEl, maxEl);
    const flat = Math.hypot(end.x, end.z) || 1;
    end.set((end.x / flat) * Math.cos(el), Math.sin(el), (end.z / flat) * Math.cos(el));
    camMove.current = { from: camDir.clone(), to: end };
    zoomTarget.current = Math.min(camera.position.length(), fit * 0.84);
  };

  useFrame((state, dt) => {
    const s = spin.current;
    if (globeLink.factor() === null) {
      const req = globeSearch.takeRequest();
      if (req) {
        vanish.current = req.vanish;
        beginSearch(req.target, req.others, req.direct || reducedMotion);
      }
      if (globeSearch.takeRelease()) {
        releaseSeek(s);
        vanish.current = false;
        places.current = [];
        camMove.current = null;
        zoomTarget.current = fit;
      }
    }
    const landing = seekPhase(s) === "land";
    stepSpin(s, dt, state.clock.elapsedTime, reducedMotion);
    if (spinGroup.current) spinGroup.current.rotation.y = s.angle;
    // Vanishing starts as the spin slows down; a new search or closing the results brings Earth back.
    const leaving = vanish.current && (seekPhase(s) === "idle" || (seekPhase(s) === "land" && landingProgress(s) > 0.5));
    const step = reducedMotion ? 1 : Math.min(dt, 0.1) / VANISH;
    presence.current = THREE.MathUtils.clamp(presence.current + (leaving ? -step : step), 0, 1);
    if (planet.current) {
      planet.current.visible = presence.current > 0;
      planet.current.scale.setScalar(Math.max(1e-3, THREE.MathUtils.smootherstep(presence.current, 0, 1)));
    }
    if (debug) document.documentElement.dataset.globeSpin = `${s.speed.toFixed(5)} ${s.interacting ? "drag" : "free"}`;
    if (cloudMesh.current && !reducedMotion) cloudMesh.current.rotation.y += CLOUD_DRIFT * Math.min(dt, 0.1);

    globeLink.setAngle(s.angle);
    // Arrival after sign-in: the journey flies the camera in from far away; controls wait until it lands.
    const arrival = globeLink.factor();
    if (controls.current) controls.current.enabled = arrival === null;
    if (arrival !== null) {
      camera.position.setLength(fit * arrival);
      zoomTarget.current = null;
      return;
    }

    // Search landing: swing the camera round with the spin so the place ends up straight ahead.
    const cm = camMove.current;
    if (cm && (landing || seekPhase(s) === "landed")) {
      const u = landingProgress(s);
      const d = camera.position.length();
      tmp.v.copy(cm.from).lerp(cm.to, u).normalize().multiplyScalar(d);
      camera.position.copy(tmp.v);
      camera.lookAt(0, 0, 0);
      if (u >= 1) camMove.current = null;
    }
    const seeking = seekPhase(s) === "spinup" || seekPhase(s) === "land";
    if (controls.current && seeking) controls.current.enabled = false;

    if (zoomTarget.current !== null) {
      const d = camera.position.length();
      const next = THREE.MathUtils.damp(d, zoomTarget.current, 6, dt);
      camera.position.setLength(next);
      if (Math.abs(next - zoomTarget.current) < 0.002) zoomTarget.current = null;
    }
    if (!seeking) controls.current?.update();

    // Where the pinned places are on screen (for the DOM pins and the result card).
    const pins: PinOnScreen[] = [];
    if (places.current.length && spinGroup.current) {
      spinGroup.current.updateWorldMatrix(true, false);
      const camDir = tmp.q.copy(camera.position).normalize();
      for (const pl of places.current) {
        const w = tmp.v.set(...surfaceVector(pl.lat, pl.lon)).applyMatrix4(spinGroup.current.matrixWorld);
        const facing = w.dot(camDir);
        w.project(camera);
        pins.push({ key: pl.key, x: ((w.x + 1) / 2) * size.width, y: ((1 - w.y) / 2) * size.height, facing });
      }
    }
    const phase = seekPhase(s);
    globeSearch.publish({ phase: vanish.current && phase === "idle" ? (presence.current === 0 ? "gone" : "land") : phase, pins });
  });

  return (
    <>
      <OrbitControls
        ref={controls}
        enablePan={false}
        enableDamping
        dampingFactor={0.08}
        rotateSpeed={0.45}
        zoomSpeed={0.6}
        minDistance={minDist}
        maxDistance={maxDist}
        minPolarAngle={Math.PI * 0.18}
        maxPolarAngle={Math.PI * 0.82}
        onStart={() => {
          zoomTarget.current = null;
          beginInteraction(spin.current);
        }}
        onEnd={() => endInteraction(spin.current, clock.elapsedTime)}
      />
      <group ref={planet}>
        <group rotation={[0, 0, TILT]}>
          <group ref={spinGroup}>
            <mesh material={earthMat}>
              <sphereGeometry args={[1, tier === "low" ? 96 : 160, tier === "low" ? 48 : 80]} />
            </mesh>
            <mesh ref={cloudMesh} material={cloudMat} scale={1.008}>
              <sphereGeometry args={[1, tier === "low" ? 72 : 128, tier === "low" ? 36 : 64]} />
            </mesh>
          </group>
        </group>
        <mesh material={atmoMat} scale={ATMOSPHERE_RADIUS}>
          <sphereGeometry args={[1, 96, 48]} />
        </mesh>
      </group>
    </>
  );
}

/** Tiny, faint, distant stars on a far sphere (fixed size in pixels). */
function Stars({ count }: { count: number }) {
  const geometry = useMemo(() => {
    let seed = 20261216;
    const rnd = () => {
      seed = (seed * 1664525 + 1013904223) >>> 0;
      return seed / 4294967296;
    };
    const pos = new Float32Array(count * 3);
    const col = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      const u = rnd() * 2 - 1;
      const t = rnd() * Math.PI * 2;
      const r = Math.sqrt(1 - u * u) * 80;
      pos.set([r * Math.cos(t), u * 80, r * Math.sin(t)], i * 3);
      const b = 0.25 + Math.pow(rnd(), 3) * 0.75; // mostly dim, a few brighter
      col.set([b, b, b * 0.97], i * 3);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    g.setAttribute("color", new THREE.BufferAttribute(col, 3));
    return g;
  }, [count]);
  useEffect(() => () => geometry.dispose(), [geometry]);
  return (
    <points geometry={geometry}>
      <pointsMaterial size={1.25} sizeAttenuation={false} vertexColors transparent opacity={0.9} depthWrite={false} />
    </points>
  );
}
