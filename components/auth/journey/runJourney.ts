/**
 * Runs the arrival journey in its own WebGL canvas (see lib/auth/journey.ts for the stages):
 *
 * 1. "Deep" scene — the camera starts exactly where the page was: a plane showing the picture of
 *    the code page fills the view. A black hole grows in front of it; the final pass bends light
 *    around it, so the page is lensed while it spirals in. Then the hole collapses and vanishes, and
 *    the Milky Way (230k stars, dust lanes, glowing gas) fades in straight ahead, where it was. The
 *    camera dives on a log-scale path to the Sun, through a dense neighbourhood of stars that
 *    streak past.
 * 2. At the height of the Sun's glare: the "solar" scene — the Sun, planets and their orbits — and a
 *    flight to Earth that ends exactly where the dashboard globe starts (same lens, sun, tilt, spin
 *    and place on screen), at GLOBE_START_FACTOR times its resting distance.
 */
import * as THREE from "three";
import { COUNTS, RADIUS, makeGalaxy, rng, type Cloud } from "@/lib/auth/galaxy";
import { STAGES, clamp01, journey, logLerp, smooth, type JourneyFrame } from "@/lib/auth/journey";
import { globeLink } from "@/lib/pulse/globe/arrivalLink";
import { atmosphereFragment, cloudFragment, earthFragment, earthVertex } from "@/lib/pulse/globe/earthShaders";
import { ATMOSPHERE_RADIUS, FOV, GLOBE_CENTER_Y, START_LONGITUDE, SUN_DIR, TILT, restDistance } from "@/lib/pulse/globe/view";
import {
  dustFragment,
  finalFragment,
  fullscreenVertex,
  glowFragment,
  glowVertex,
  pageFragment,
  pageVertex,
  planetFragment,
  ringFragment,
  ringVertex,
  starFragment,
  starVertex,
  streakFragment,
  streakVertex,
  sunFragment,
  surfaceVertex,
} from "./shaders";

export interface JourneyOptions {
  container: HTMLElement;
  /** Picture of the verified code page, in device pixels, as on screen. */
  page: HTMLCanvasElement;
  tier: "high" | "low";
  onFrame: (frame: JourneyFrame, t: number) => void;
  onDone: () => void;
  /** Dev: hold the journey still at this time (seconds). */
  freezeAt?: number | null;
}

export interface JourneyControl {
  stop: () => void;
}

const DEEP_FOV = 50;
const BH_DIST = 10;
const PAGE_DIST = 30;
const GALAXY_ELEVATION = (38 * Math.PI) / 180;
const AU = 40; // Sun–Earth distance in the solar scene
const SUN_R = 6;

const toVec = (a: [number, number, number] | number[]) => new THREE.Vector3(a[0], a[1], a[2]);

function pointsMaterial(o: { soft: number; maxPx: number; boost: number; fixed?: boolean; fadePx?: number }) {
  return new THREE.ShaderMaterial({
    vertexShader: starVertex,
    fragmentShader: starFragment,
    uniforms: {
      uPx: { value: 1000 },
      uMaxPx: { value: o.maxPx },
      uBoost: { value: o.boost },
      uFixed: { value: o.fixed ? 1 : 0 },
      uFadePx: { value: o.fadePx ?? 0 },
      uSoft: { value: o.soft },
    },
    vertexColors: true,
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });
}

function geometryOf(c: Cloud) {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(c.positions, 3));
  g.setAttribute("color", new THREE.BufferAttribute(c.colors, 3));
  g.setAttribute("size", new THREE.BufferAttribute(c.sizes, 1));
  return g;
}

function glow(color: [number, number, number], core: number, halo: number, intensity: number) {
  const m = new THREE.ShaderMaterial({
    vertexShader: glowVertex,
    fragmentShader: glowFragment,
    uniforms: {
      uColor: { value: new THREE.Color(...color) },
      uCore: { value: core },
      uHalo: { value: halo },
      uIntensity: { value: intensity },
    },
    transparent: true,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
    depthTest: false,
  });
  return new THREE.Mesh(new THREE.PlaneGeometry(2, 2), m);
}

/** A sky of distant stars (fixed pixel sizes) that travels with the camera. */
function skyStars(count: number, seed: number) {
  const r = rng(seed);
  const pos = new Float32Array(count * 3);
  const col = new Float32Array(count * 3);
  const size = new Float32Array(count);
  const tints = [
    [0.7, 0.8, 1.0],
    [1.0, 1.0, 1.0],
    [1.0, 0.92, 0.8],
    [1.0, 0.78, 0.6],
  ];
  for (let i = 0; i < count; i++) {
    const u = r() * 2 - 1;
    const th = r() * Math.PI * 2;
    const s = Math.sqrt(1 - u * u) * 2500;
    pos.set([s * Math.cos(th), u * 2500, s * Math.sin(th)], i * 3);
    const b = 0.08 + Math.pow(r(), 6) * 1.6;
    const t = tints[Math.floor(r() * tints.length)];
    col.set([t[0] * b, t[1] * b, t[2] * b], i * 3);
    size[i] = 1.6 + Math.pow(r(), 4) * 2.6;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.BufferAttribute(pos, 3));
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.setAttribute("size", new THREE.BufferAttribute(size, 1));
  return g;
}

export function runJourney(o: JourneyOptions): JourneyControl {
  const { container, tier } = o;
  const counts = COUNTS[tier];
  const renderer = new THREE.WebGLRenderer({ antialias: false, alpha: false, powerPreference: "high-performance" });
  renderer.setPixelRatio(Math.min(window.devicePixelRatio || 1, tier === "low" ? 1.5 : 1.75));
  renderer.setClearColor(0x000000, 1);
  const canvas = renderer.domElement;
  canvas.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
  canvas.setAttribute("aria-hidden", "true");
  container.appendChild(canvas);

  let t = o.freezeAt ?? 0;
  const disposables: { dispose: () => void }[] = [renderer];
  const keep = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

  let W = container.clientWidth || window.innerWidth;
  let H = container.clientHeight || window.innerHeight;
  renderer.setSize(W, H, false);
  const buf = new THREE.Vector2();
  renderer.getDrawingBufferSize(buf);
  const target = keep(
    new THREE.WebGLRenderTarget(buf.x, buf.y, { type: THREE.HalfFloatType, samples: tier === "high" ? 4 : 0, depthBuffer: true }),
  );

  const camera = new THREE.PerspectiveCamera(DEEP_FOV, W / H, 0.0005, 6000);
  camera.position.set(0, 0, 0);

  // ---------- deep scene ----------
  const deep = new THREE.Scene();
  const sky = keep(skyStars(tier === "high" ? 7000 : 3500, 77));
  const skyMat = keep(pointsMaterial({ soft: 6, maxPx: 6, boost: 1, fixed: true }));
  const skyDeep = new THREE.Points(sky, skyMat);
  skyDeep.renderOrder = -2;
  deep.add(skyDeep);

  const pageTex = keep(new THREE.CanvasTexture(o.page));
  pageTex.colorSpace = THREE.SRGBColorSpace;
  pageTex.minFilter = THREE.LinearFilter;
  pageTex.generateMipmaps = false;
  const pageMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: pageVertex,
      fragmentShader: pageFragment,
      uniforms: { tPage: { value: pageTex }, uSwallow: { value: 0 }, uAspect: { value: W / H } },
      depthWrite: false,
      depthTest: false,
    }),
  );
  const page = new THREE.Mesh(keep(new THREE.PlaneGeometry(1, 1)), pageMat);
  page.position.set(0, 0, -PAGE_DIST);
  page.renderOrder = -1;
  deep.add(page);

  // Galaxy, straight ahead beyond where the black hole was, tilted to show its spiral.
  const galaxy = makeGalaxy(counts);
  const galaxyGroup = new THREE.Group();
  deep.add(galaxyGroup);
  const starBoost = tier === "high" ? 0.42 : 0.75;
  const gasBoost = tier === "high" ? 0.03 : 0.055;
  const starMat = keep(pointsMaterial({ soft: 7, maxPx: 7, boost: starBoost }));
  const nearMat = keep(pointsMaterial({ soft: 9, maxPx: 12, boost: 1.1 }));
  const starsPts = new THREE.Points(keep(geometryOf(galaxy.stars)), starMat);
  const gasMat = keep(pointsMaterial({ soft: 2.2, maxPx: 400, boost: gasBoost, fadePx: 260 }));
  const gasPts = new THREE.Points(keep(geometryOf(galaxy.gas)), gasMat);
  const dustMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: starVertex,
      fragmentShader: dustFragment,
      uniforms: { uPx: { value: 1000 }, uMaxPx: { value: 300 }, uBoost: { value: 1 }, uFixed: { value: 0 }, uFadePx: { value: 200 }, uOpacity: { value: 0.11 } },
      vertexColors: true,
      transparent: true,
      depthWrite: false,
      depthTest: false,
      blending: THREE.CustomBlending,
      blendEquation: THREE.AddEquation,
      blendSrc: THREE.ZeroFactor,
      blendDst: THREE.OneMinusSrcAlphaFactor,
    }),
  );
  const dustPts = new THREE.Points(keep(geometryOf(galaxy.dust)), dustMat);
  const localPts = new THREE.Points(keep(geometryOf(galaxy.local)), nearMat);
  const core = glow([1.0, 0.8, 0.55], 14, 0.35, 0.75);
  core.scale.setScalar(RADIUS * 0.3);
  const sunStar = glow([1.0, 0.93, 0.8], 70, 0.9, 2.2);
  sunStar.scale.setScalar(0.05);
  sunStar.position.copy(toVec(galaxy.sun));
  starsPts.renderOrder = 1;
  gasPts.renderOrder = 2;
  core.renderOrder = 3;
  dustPts.renderOrder = 4;
  localPts.renderOrder = 5;
  sunStar.renderOrder = 6;
  galaxyGroup.add(starsPts, gasPts, core, dustPts, localPts, sunStar);

  // Rush field + streaks: stars along the dive (in world space), denser near the Sun.
  const rushCount = tier === "high" ? 2600 : 1300;
  const rushGeo = keep(new THREE.BufferGeometry());
  const streakGeo = keep(new THREE.BufferGeometry());
  const rushMat = keep(pointsMaterial({ soft: 9, maxPx: 10, boost: 1 }));
  const streakMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: streakVertex,
      fragmentShader: streakFragment,
      uniforms: { uStreak: { value: new THREE.Vector3() }, uGain: { value: 0 } },
      vertexColors: true,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
      depthTest: false,
    }),
  );
  const rushPts = new THREE.Points(rushGeo, rushMat);
  const streaks = new THREE.LineSegments(streakGeo, streakMat);
  rushPts.renderOrder = 7;
  streaks.renderOrder = 7;
  deep.add(rushPts, streaks);

  // ---------- solar scene ----------
  const solar = new THREE.Scene();
  const skySolar = new THREE.Points(sky, skyMat);
  skySolar.renderOrder = -2;
  solar.add(skySolar);
  const sunDir = toVec(SUN_DIR);
  const sunPos = sunDir.clone().multiplyScalar(AU);
  const e1 = sunDir.clone().negate(); // Sun → Earth
  const up = new THREE.Vector3(0, 1, 0);
  const nrm = up.clone().sub(sunDir.clone().multiplyScalar(up.dot(sunDir))).normalize(); // orbital plane normal
  const e2 = new THREE.Vector3().crossVectors(nrm, e1).normalize();
  const orbitPoint = (radius: number, angle: number) =>
    sunPos.clone().add(e1.clone().multiplyScalar(Math.cos(angle) * radius)).add(e2.clone().multiplyScalar(Math.sin(angle) * radius));

  const sunMat = keep(new THREE.ShaderMaterial({ vertexShader: surfaceVertex, fragmentShader: sunFragment, uniforms: { uTime: { value: 0 } } }));
  const sunMesh = new THREE.Mesh(keep(new THREE.SphereGeometry(SUN_R, 64, 32)), sunMat);
  sunMesh.position.copy(sunPos);
  const corona = glow([1.0, 0.84, 0.6], 14, 0.55, 1.4);
  corona.scale.setScalar(SUN_R * 3.4);
  corona.position.copy(sunPos);
  corona.renderOrder = 5;
  (corona.material as THREE.ShaderMaterial).depthTest = true; // planets in front hide it
  solar.add(sunMesh, corona);

  const sphere = keep(new THREE.SphereGeometry(1, 64, 32));
  const planets: { radius: number; orbit: number; angle: number; a: number[]; b: number[]; c: number[]; gas?: number; bands?: number; haze?: number; ring?: boolean }[] = [
    { radius: 0.38, orbit: 0.39, angle: 2.3, a: [0.5, 0.48, 0.45], b: [0.68, 0.64, 0.6], c: [0.35, 0.33, 0.31] },
    { radius: 0.95, orbit: 0.72, angle: 2.7, a: [0.95, 0.86, 0.66], b: [0.88, 0.76, 0.55], c: [1.0, 0.93, 0.78], haze: 0.5 },
    { radius: 0.53, orbit: 1.52, angle: -2.6, a: [0.72, 0.36, 0.2], b: [0.85, 0.5, 0.3], c: [0.45, 0.25, 0.16] },
    { radius: 4.2, orbit: 2.6, angle: -2.45, a: [0.82, 0.7, 0.55], b: [0.95, 0.9, 0.82], c: [0.7, 0.42, 0.3], gas: 1, bands: 26, haze: 0.25 },
    { radius: 3.6, orbit: 3.5, angle: 1.95, a: [0.9, 0.82, 0.62], b: [0.97, 0.92, 0.75], c: [0.8, 0.7, 0.5], gas: 1, bands: 22, ring: true, haze: 0.2 },
    { radius: 1.9, orbit: 4.4, angle: -0.55, a: [0.6, 0.85, 0.9], b: [0.68, 0.9, 0.95], c: [0.55, 0.8, 0.88], gas: 1, bands: 8, haze: 0.4 },
    { radius: 1.85, orbit: 5.2, angle: 2.9, a: [0.3, 0.48, 0.95], b: [0.4, 0.6, 1.0], c: [0.25, 0.4, 0.85], gas: 1, bands: 10, haze: 0.4 },
  ];
  planets.forEach((p, i) => {
    const m = keep(
      new THREE.ShaderMaterial({
        vertexShader: surfaceVertex,
        fragmentShader: planetFragment,
        uniforms: {
          uSun: { value: sunPos },
          uA: { value: toVec(p.a) },
          uB: { value: toVec(p.b) },
          uC: { value: toVec(p.c) },
          uBands: { value: p.bands ?? 0 },
          uGas: { value: p.gas ?? 0 },
          uSeed: { value: i * 7.3 },
          uHaze: { value: p.haze ?? 0 },
        },
      }),
    );
    const mesh = new THREE.Mesh(sphere, m);
    mesh.scale.setScalar(p.radius);
    mesh.position.copy(orbitPoint(p.orbit * AU, p.angle));
    mesh.rotation.z = 0.1 * i;
    solar.add(mesh);
    if (p.ring) {
      const inner = p.radius * 1.25;
      const outer = p.radius * 2.35;
      const ringMat = keep(
        new THREE.ShaderMaterial({
          vertexShader: ringVertex,
          fragmentShader: ringFragment,
          uniforms: {
            uInner: { value: inner },
            uOuter: { value: outer },
            uSun: { value: sunPos },
            uPlanet: { value: mesh.position.clone() },
            uPlanetR: { value: p.radius },
          },
          transparent: true,
          premultipliedAlpha: true,
          side: THREE.DoubleSide,
          depthWrite: false,
        }),
      );
      const ring = new THREE.Mesh(keep(new THREE.RingGeometry(inner, outer, 160, 1)), ringMat);
      ring.position.copy(mesh.position);
      ring.lookAt(mesh.position.clone().add(nrm.clone().applyAxisAngle(e1, 0.47)));
      solar.add(ring);
    }
  });

  // Faint orbits in the plane.
  const orbitMat = keep(new THREE.LineBasicMaterial({ color: new THREE.Color(0.42, 0.5, 0.65), transparent: true, opacity: 0.28, depthWrite: false }));
  for (const orbit of [...planets.map((p) => p.orbit), 1]) {
    const pts: THREE.Vector3[] = [];
    for (let k = 0; k <= 256; k++) pts.push(orbitPoint(orbit * AU, (k / 256) * Math.PI * 2));
    solar.add(new THREE.Line(keep(new THREE.BufferGeometry().setFromPoints(pts)), orbitMat));
  }

  // Earth: the dashboard's own shaders and textures, tilted and spun the same way.
  const loader = new THREE.TextureLoader();
  const tex = (name: string, srgb = false) => {
    const t = keep(loader.load(`/assets/earth/sm-${name}.webp`));
    if (srgb) t.colorSpace = THREE.SRGBColorSpace;
    return t;
  };
  const sunUniform = { value: sunDir };
  const earthMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: earthVertex,
      fragmentShader: earthFragment,
      uniforms: { dayMap: { value: tex("day", true) }, nightMap: { value: tex("night", true) }, normalMap: { value: tex("normal") }, specMap: { value: tex("specular") }, sunDir: sunUniform },
    }),
  );
  const cloudMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: earthVertex,
      fragmentShader: cloudFragment,
      uniforms: { cloudMap: { value: tex("clouds") }, sunDir: sunUniform, opacity: { value: 0.9 } },
      transparent: true,
      depthWrite: false,
    }),
  );
  const atmoMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: earthVertex,
      fragmentShader: atmosphereFragment,
      uniforms: { sunDir: sunUniform, limb: { value: Math.sqrt(1 - 1 / ATMOSPHERE_RADIUS ** 2) } },
      side: THREE.BackSide,
      transparent: true,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const earthTilt = new THREE.Group();
  earthTilt.rotation.z = TILT;
  const earthSpin = new THREE.Group();
  earthTilt.add(earthSpin);
  const earthSphere = keep(new THREE.SphereGeometry(1, 96, 48));
  earthSpin.add(new THREE.Mesh(earthSphere, earthMat));
  const clouds = new THREE.Mesh(earthSphere, cloudMat);
  clouds.scale.setScalar(1.008);
  earthSpin.add(clouds);
  const atmo = new THREE.Mesh(earthSphere, atmoMat);
  atmo.scale.setScalar(ATMOSPHERE_RADIUS);
  solar.add(earthTilt, atmo);

  // ---------- final pass ----------
  const finalMat = keep(
    new THREE.ShaderMaterial({
      vertexShader: fullscreenVertex,
      fragmentShader: finalFragment,
      defines: { STEPS: tier === "high" ? 190 : 130 },
      uniforms: {
        tScene: { value: target.texture },
        uInvProj: { value: new THREE.Matrix4() },
        uCamWorld: { value: new THREE.Matrix4() },
        uViewProj: { value: new THREE.Matrix4() },
        uCamPos: { value: new THREE.Vector3() },
        uBH: { value: new THREE.Vector3(0, 0, -BH_DIST) },
        uM: { value: 0 },
        uDisk: { value: 0 },
        uTime: { value: 0 },
        uDiskN: { value: new THREE.Vector3() },
        uDiskU: { value: new THREE.Vector3() },
        uDiskV: { value: new THREE.Vector3() },
        uPageZ: { value: -PAGE_DIST },
        uTone: { value: 1 },
        uGlare: { value: 0 },
        uGlareAt: { value: new THREE.Vector2(0.5, 0.5) },
        uAspect: { value: W / H },
      },
      depthTest: false,
      depthWrite: false,
    }),
  );
  const post = new THREE.Scene();
  const quad = new THREE.Mesh(keep(new THREE.PlaneGeometry(2, 2)), finalMat);
  quad.frustumCulled = false;
  post.add(quad);
  const orthoCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);

  // Accretion disc, seen a little from above and slightly rolled.
  const diskN = new THREE.Vector3(0, 1, 0).applyAxisAngle(new THREE.Vector3(1, 0, 0), (8 * Math.PI) / 180).applyAxisAngle(new THREE.Vector3(0, 0, 1), (-9 * Math.PI) / 180);
  const diskU = new THREE.Vector3().crossVectors(diskN, new THREE.Vector3(0, 0, 1)).normalize();
  const diskV = new THREE.Vector3().crossVectors(diskN, diskU).normalize();
  finalMat.uniforms.uDiskN.value.copy(diskN);
  finalMat.uniforms.uDiskU.value.copy(diskU);
  finalMat.uniforms.uDiskV.value.copy(diskV);

  // ---------- layout (depends on the screen) ----------
  let massFull = 0.3;
  let galaxyCenter = new THREE.Vector3();
  let sunWorld = new THREE.Vector3();
  let rest = restDistance(W / H);
  const qLook = new THREE.Quaternion();
  const m4 = new THREE.Matrix4();

  function layout() {
    const aspect = W / H;
    camera.aspect = aspect;
    const halfH = Math.tan(((DEEP_FOV / 2) * Math.PI) / 180);
    page.scale.set(2 * halfH * PAGE_DIST * aspect, 2 * halfH * PAGE_DIST, 1);
    pageMat.uniforms.uAspect.value = aspect;
    finalMat.uniforms.uAspect.value = aspect;
    // Black hole: disc (≈15 Rs across its radius) spans most of the width, but not off a phone screen.
    const hw = halfH * BH_DIST * aspect;
    const hh = halfH * BH_DIST;
    massFull = (0.95 * Math.min(hw, hh * 1.45)) / 15;
    // Galaxy: fit it in view, straight ahead.
    const halfW = Math.atan(halfH * aspect);
    const dist = Math.max(RADIUS / (0.82 * Math.tan(halfW)), (RADIUS * Math.sin(GALAXY_ELEVATION) * 1.1) / (0.82 * halfH), RADIUS * 1.9);
    galaxyCenter = new THREE.Vector3(0, 0, -dist);
    galaxyGroup.position.copy(galaxyCenter);
    // Disc normal: up, tilted back towards the camera (we look down on it at GALAXY_ELEVATION).
    const n = new THREE.Vector3(0, Math.cos(GALAXY_ELEVATION), Math.sin(GALAXY_ELEVATION));
    const q1 = new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), n);
    // Spin it in its plane so the Sun sits on the near side, a little left: a long dive into the disc.
    const sunLocal = toVec(galaxy.sun);
    const want = new THREE.Vector3(-0.55, 0, 1).normalize(); // near side (+Z), a little left (−X)
    let best = 0;
    let bestScore = -Infinity;
    for (let k = 0; k < 360; k++) {
      const phi = (k / 360) * Math.PI * 2;
      const q = q1.clone().multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), phi));
      const s = sunLocal.clone().applyQuaternion(q).normalize();
      const score = s.dot(want);
      if (score > bestScore) {
        bestScore = score;
        best = phi;
      }
    }
    galaxyGroup.quaternion.copy(q1).multiply(new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), best));
    galaxyGroup.updateMatrixWorld(true);
    sunWorld = sunStar.getWorldPosition(new THREE.Vector3());
    rest = restDistance(aspect);
    buildRush();
  }

  function buildRush() {
    // Stars around the dive line from the camera's start to the Sun, spaced on a log scale.
    const r = rng(99);
    const start = new THREE.Vector3(0, 0, 0);
    const total = start.distanceTo(sunWorld);
    const dirTo = sunWorld.clone().sub(start).normalize();
    const side = new THREE.Vector3().crossVectors(dirTo, new THREE.Vector3(0, 1, 0)).normalize();
    const lift = new THREE.Vector3().crossVectors(side, dirTo).normalize();
    const pos = new Float32Array(rushCount * 3);
    const col = new Float32Array(rushCount * 3);
    const size = new Float32Array(rushCount);
    const lpos = new Float32Array(rushCount * 6);
    const lcol = new Float32Array(rushCount * 6);
    const end = new Float32Array(rushCount * 2);
    for (let i = 0; i < rushCount; i++) {
      const d = total * Math.exp(-r() * Math.log(total / 0.01)) * 0.92; // distance from the Sun
      const spread = d * (0.05 + r() * 0.18) + 0.004;
      const a = r() * Math.PI * 2;
      const p = sunWorld
        .clone()
        .sub(dirTo.clone().multiplyScalar(d))
        .add(side.clone().multiplyScalar(Math.cos(a) * spread))
        .add(lift.clone().multiplyScalar(Math.sin(a) * spread));
      const b = 0.4 + Math.pow(r(), 3) * 1.6;
      const warm = r() < 0.6;
      const c = warm ? [1.0, 0.92, 0.82] : [0.75, 0.84, 1.0];
      pos.set([p.x, p.y, p.z], i * 3);
      col.set([c[0] * b, c[1] * b, c[2] * b], i * 3);
      size[i] = d * 0.0016 + 0.00002;
      lpos.set([p.x, p.y, p.z, p.x, p.y, p.z], i * 6);
      lcol.set([c[0] * b, c[1] * b, c[2] * b, c[0] * b, c[1] * b, c[2] * b], i * 6);
      end.set([0, 1], i * 2);
    }
    rushGeo.setAttribute("position", new THREE.BufferAttribute(pos, 3));
    rushGeo.setAttribute("color", new THREE.BufferAttribute(col, 3));
    rushGeo.setAttribute("size", new THREE.BufferAttribute(size, 1));
    streakGeo.setAttribute("position", new THREE.BufferAttribute(lpos, 3));
    streakGeo.setAttribute("color", new THREE.BufferAttribute(lcol, 3));
    streakGeo.setAttribute("aEnd", new THREE.BufferAttribute(end, 1));
    rushGeo.computeBoundingSphere();
    streakGeo.computeBoundingSphere();
  }

  layout();

  if (new URLSearchParams(location.search).has("debug")) {
    (window as unknown as { __journey: unknown }).__journey = {
      renderer,
      target,
      camera,
      finalMat,
      seek: (v: number) => {
        t = v;
      },
    };
  }

  const onResize = () => {
    W = container.clientWidth || window.innerWidth;
    H = container.clientHeight || window.innerHeight;
    renderer.setSize(W, H, false);
    renderer.getDrawingBufferSize(buf);
    target.setSize(buf.x, buf.y);
    layout();
  };
  window.addEventListener("resize", onResize);

  // ---------- camera ----------
  const prevCam = new THREE.Vector3();
  const lookTarget = new THREE.Vector3();
  const solarStart = { pos: new THREE.Vector3(), look: new THREE.Vector3() };

  function placeDeep(f: JourneyFrame) {
    camera.fov = DEEP_FOV;
    camera.near = 0.0002;
    camera.far = 6000;
    camera.clearViewOffset();
    // Dive: distance to the Sun shrinks on a log scale.
    const k = logLerp(1, 0.012 / sunWorld.length(), f.galaxy);
    camera.position.copy(sunWorld).multiplyScalar(1 - k);
    lookTarget.copy(galaxyCenter).lerp(sunWorld, smooth(clamp01(f.galaxy * 1.5)));
    m4.lookAt(camera.position, lookTarget, new THREE.Vector3(0, 1, 0));
    qLook.setFromRotationMatrix(m4);
    camera.quaternion.copy(qLook);
    camera.updateProjectionMatrix();
  }

  function placeSolar(f: JourneyFrame, t: number) {
    const aspect = W / H;
    // Start: above the plane, looking across the inner system with Earth in front.
    solarStart.pos.copy(sunPos).add(nrm.clone().multiplyScalar(95)).add(e1.clone().multiplyScalar(150)).add(e2.clone().multiplyScalar(-35));
    solarStart.look.copy(sunPos).add(e1.clone().multiplyScalar(26));
    const endDist = rest * (t >= STAGES.handover[0] ? f.globeFactor : journey(STAGES.handover[0]).globeFactor);
    const s = f.solar;
    const dir0 = solarStart.pos.clone().normalize();
    const dir1 = new THREE.Vector3(0, 0, 1);
    const turn = smooth(clamp01((s - 0.15) / 0.85));
    const dir = dir0.clone().lerp(dir1, turn).normalize();
    const dist = t >= STAGES.handover[0] ? endDist : logLerp(solarStart.pos.length(), endDist, s);
    camera.position.copy(dir).multiplyScalar(dist);
    lookTarget.copy(solarStart.look).lerp(new THREE.Vector3(), smooth(clamp01(s * 1.25)));
    camera.up.copy(nrm).lerp(new THREE.Vector3(0, 1, 0), smooth(clamp01(s * 1.4))).normalize();
    camera.lookAt(lookTarget);
    camera.up.set(0, 1, 0);
    camera.fov = DEEP_FOV + (FOV - DEEP_FOV) * smooth(clamp01(s * 1.6));
    camera.near = 0.05;
    camera.far = 4000;
    // The dashboard draws Earth lower on the screen; ease into the same framing.
    const shift = (GLOBE_CENTER_Y - 0.5) * H * smooth(clamp01((s - 0.35) / 0.65));
    camera.setViewOffset(W, H, 0, -shift, W, H);
    camera.aspect = aspect;
    camera.updateProjectionMatrix();
  }

  // ---------- loop ----------
  let raf = 0;
  let stopped = false;
  let last = performance.now();
  let waited = 0;
  const pxPerUnit = () => (buf.y / 2) / Math.tan(((camera.fov / 2) * Math.PI) / 180);

  function frame(now: number) {
    if (stopped) return;
    let dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    // Hold near the end of the flight until the dashboard globe is on screen (at most a few seconds).
    if (!globeLink.ready() && t > STAGES.solar[0] + 0.9 && waited < 6) {
      waited += dt;
      dt *= 0.08;
    }
    if (o.freezeAt == null) t += dt;
    const f = journey(t);
    o.onFrame(f, t);

    if (f.overlay > 0.001) {
      const px = pxPerUnit();
      for (const m of [starMat, nearMat, gasMat, rushMat]) m.uniforms.uPx.value = px;
      dustMat.uniforms.uPx.value = px;
      finalMat.uniforms.uTime.value = t;

      if (f.scene === "deep") {
        placeDeep(f);
        // The Milky Way stays hidden behind the black hole and fades in once it has gone.
        const g = f.galaxyIn;
        galaxyGroup.visible = rushPts.visible = g > 0;
        starMat.uniforms.uBoost.value = starBoost * g;
        nearMat.uniforms.uBoost.value = 1.1 * g;
        gasMat.uniforms.uBoost.value = gasBoost * g;
        dustMat.uniforms.uOpacity.value = 0.11 * g;
        rushMat.uniforms.uBoost.value = g;
        skyDeep.position.copy(camera.position);
        page.visible = f.swallow < 0.999;
        pageMat.uniforms.uSwallow.value = f.swallow;
        // Streaks follow the camera's motion.
        const vel = camera.position.clone().sub(prevCam);
        streakMat.uniforms.uStreak.value.copy(vel).multiplyScalar(-2.2);
        streakMat.uniforms.uGain.value = f.galaxy > 0.02 ? 0.9 : 0;
        streaks.visible = f.galaxy > 0.0;
        // Up close the core's glow would fill the screen: fade it as we enter the disc.
        const toCore = camera.position.distanceTo(galaxyCenter);
        (core.material as THREE.ShaderMaterial).uniforms.uIntensity.value = 0.75 * g * smooth(clamp01((toCore - 25) / 60));
        // The Sun: a star that brightens and grows only at the very end (the glare takes over).
        const toSun = Math.max(camera.position.distanceTo(sunWorld), 1e-5);
        sunStar.scale.setScalar(toSun * (0.01 + 0.16 * smooth(clamp01((f.galaxy - 0.88) / 0.12))));
        renderer.setRenderTarget(target);
        renderer.render(deep, camera);
        finalMat.uniforms.uM.value = massFull * f.mass;
        finalMat.uniforms.uDisk.value = f.disk;
        finalMat.uniforms.uTone.value = 1;
      } else {
        placeSolar(f, t);
        skySolar.position.copy(camera.position);
        sunMat.uniforms.uTime.value = t;
        earthSpin.rotation.y = globeLink.angle() ?? START_LONGITUDE;
        orbitMat.opacity = 0.28 * (1 - smooth(clamp01((f.solar - 0.45) / 0.35)));
        renderer.setRenderTarget(target);
        renderer.render(solar, camera);
        finalMat.uniforms.uM.value = 0;
        finalMat.uniforms.uTone.value = 1 - smooth(clamp01((f.solar - 0.55) / 0.4));
      }
      prevCam.copy(camera.position);
      camera.updateMatrixWorld();
      finalMat.uniforms.uInvProj.value.copy(camera.projectionMatrixInverse);
      finalMat.uniforms.uCamWorld.value.copy(camera.matrixWorld);
      finalMat.uniforms.uViewProj.value.multiplyMatrices(camera.projectionMatrix, camera.matrixWorldInverse);
      finalMat.uniforms.uCamPos.value.copy(camera.position);
      finalMat.uniforms.uGlare.value = Math.max(f.glare, f.flash * 0.12);
      // Glare centred on the Sun ahead.
      finalMat.uniforms.uGlareAt.value.set(0.5, 0.5);
      renderer.setRenderTarget(null);
      renderer.render(post, orthoCam);
    }

    if (f.done && o.freezeAt == null) {
      o.onDone();
      return;
    }
    raf = requestAnimationFrame(frame);
  }
  raf = requestAnimationFrame((now) => {
    last = now;
    frame(now);
  });

  return {
    stop() {
      stopped = true;
      cancelAnimationFrame(raf);
      window.removeEventListener("resize", onResize);
      for (const d of disposables) d.dispose();
      canvas.remove();
    },
  };
}
