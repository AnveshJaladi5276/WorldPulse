/**
 * Shaders for the arrival journey. Everything is drawn in linear light into a half-float target;
 * the final pass bends it around the black hole, adds the Sun's glare and writes sRGB to the screen.
 */

const NOISE = /* glsl */ `
float hash3(vec3 p) {
  p = fract(p * 0.3183099 + 0.1);
  p *= 17.0;
  return fract(p.x * p.y * p.z * (p.x + p.y + p.z));
}
float noise3(vec3 x) {
  vec3 i = floor(x);
  vec3 f = fract(x);
  f = f * f * (3.0 - 2.0 * f);
  return mix(mix(mix(hash3(i + vec3(0, 0, 0)), hash3(i + vec3(1, 0, 0)), f.x),
                 mix(hash3(i + vec3(0, 1, 0)), hash3(i + vec3(1, 1, 0)), f.x), f.y),
             mix(mix(hash3(i + vec3(0, 0, 1)), hash3(i + vec3(1, 0, 1)), f.x),
                 mix(hash3(i + vec3(0, 1, 1)), hash3(i + vec3(1, 1, 1)), f.x), f.y), f.z);
}
float fbm3(vec3 p) {
  float v = 0.0;
  float a = 0.5;
  for (int i = 0; i < 5; i++) {
    v += a * noise3(p);
    p = p * 2.03 + vec3(1.7, 9.2, 3.1);
    a *= 0.5;
  }
  return v;
}
`;

export const fullscreenVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = vec4(position.xy, 0.0, 1.0);
}
`;

/**
 * Final pass. For each pixel a light ray is traced back from the camera through the Schwarzschild
 * geometry of the black hole (photon orbit equation, a = -1.5·h²·r/|r|⁵ in units of the
 * Schwarzschild radius). Rays that fall below the horizon are black; rays that cross the accretion
 * disc pick up its light (hotter inside, Doppler-brightened on the side spinning towards us); rays
 * that escape show the scene behind, so the page and stars are lensed into an Einstein ring.
 */
export const finalFragment = /* glsl */ `
precision highp float;
uniform sampler2D tScene;
uniform mat4 uInvProj;
uniform mat4 uCamWorld;
uniform mat4 uViewProj;
uniform vec3 uCamPos;
uniform vec3 uBH;
uniform float uM;
uniform float uDisk;
uniform float uTime;
uniform vec3 uDiskN;
uniform vec3 uDiskU;
uniform vec3 uDiskV;
uniform float uPageZ;
uniform float uTone;
uniform float uGlare;
uniform vec2 uGlareAt;
uniform float uAspect;
varying vec2 vUv;
${NOISE}

vec3 farStars(vec3 d) {
  vec3 q = d * 260.0;
  vec3 id = floor(q);
  float h = hash3(id);
  if (h < 0.996) return vec3(0.0);
  vec3 c = id + 0.5 + (vec3(hash3(id + 3.1), hash3(id + 7.7), hash3(id + 1.3)) - 0.5) * 0.6;
  float s = exp(-dot(q - c, q - c) * 9.0);
  return vec3(1.0, 0.95, 0.88) * s * (h - 0.996) * 220.0;
}

// Light from the accretion disc where the ray crosses it (X in Schwarzschild units).
vec4 disc(vec3 X, vec3 dir) {
  float x = dot(X, uDiskU);
  float y = dot(X, uDiskV);
  float r = length(vec2(x, y));
  if (r < 2.6 || r > 16.0) return vec4(0.0);
  float th = atan(y, x);
  float om = 2.2 * pow(r, -1.5); // Kepler: the inside turns faster
  float a = th - om * uTime;
  vec3 P = vec3(r * 1.7, cos(a) * 2.2, sin(a) * 2.2);
  float n = fbm3(P) * 0.65 + fbm3(vec3(r * 6.0, cos(a) * 0.8, sin(a) * 0.8)) * 0.55;
  float inner = smoothstep(2.6, 3.4, r);
  float outer = 1.0 - smoothstep(8.0, 16.0, r);
  float temp = pow(3.0 / r, 0.75);
  // Doppler beaming: the side moving towards the camera is brighter and bluer.
  vec3 tang = normalize(cross(uDiskN, X));
  float v = min(sqrt(0.5 / r), 0.62);
  float cosA = dot(tang, -normalize(dir));
  float g = sqrt(1.0 - v * v) / (1.0 - v * cosA);
  float beam = g * g * g;
  float t = clamp(temp * g, 0.0, 1.6);
  vec3 cool = vec3(0.85, 0.25, 0.05);
  vec3 warm = vec3(1.0, 0.56, 0.2);
  vec3 hot = vec3(1.0, 0.9, 0.78);
  vec3 col = mix(cool, warm, smoothstep(0.25, 0.65, t));
  col = mix(col, hot, smoothstep(0.65, 1.15, t));
  float I = (0.2 + 1.35 * n * n) * temp * temp * 3.2 * beam * inner * outer;
  return vec4(col * I, clamp(I * 0.8, 0.0, 0.96));
}

void main() {
  vec3 base;
  vec3 glow = vec3(0.0);
  float alpha = 0.0;
  if (uM <= 1e-5) {
    base = texture2D(tScene, vUv).rgb;
  } else {
    // Unproject at the near plane: at the far plane a tiny near / huge far range loses all precision.
    vec4 v = uInvProj * vec4(vUv * 2.0 - 1.0, -1.0, 1.0);
    vec3 dir = normalize((uCamWorld * vec4(normalize(v.xyz / v.w), 0.0)).xyz);
    vec3 p = (uCamPos - uBH) / uM;
    vec3 d = dir;
    vec3 h = cross(p, d);
    float h2 = dot(h, h);
    float b = sqrt(h2);
    bool captured = false;
    if (b < 40.0) {
      float r0 = length(p);
      if (r0 > 40.0) p += d * max(-dot(p, d) - sqrt(max(1600.0 - h2, 0.0)), 0.0);
      for (int i = 0; i < STEPS; i++) {
        float r = length(p);
        if (r < 1.0) { captured = true; break; }
        if (r > 41.0 && dot(p, d) > 0.0) break;
        float dt = clamp(0.06 * r, 0.012, 1.5);
        vec3 prev = p;
        d += -1.5 * h2 * p / pow(r, 5.0) * dt;
        p += d * dt;
        float s0 = dot(prev, uDiskN);
        float s1 = dot(p, uDiskN);
        if (s0 * s1 < 0.0 && uDisk > 0.001) {
          vec4 dc = disc(mix(prev, p, s0 / (s0 - s1)), d);
          glow += (1.0 - alpha) * dc.rgb * uDisk;
          alpha += (1.0 - alpha) * dc.a * uDisk;
          if (alpha > 0.995) break;
        }
      }
    } else {
      // Far from the hole: weak-field bending of 2/b, applied at the point of closest approach.
      float tc = max(-dot(p, d), 0.0);
      p += d * tc;
      vec3 toward = -(p - d * dot(p, d));
      float tl = length(toward);
      if (tl > 0.0 && tc > 0.0) d = normalize(d * cos(2.0 / b) + toward / tl * sin(2.0 / b));
    }
    base = vec3(0.0);
    if (!captured) {
      vec3 dW = normalize(d);
      vec3 E = uBH + p * uM;
      float L = 4000.0;
      if (dW.z < -1e-4) {
        float tl = (uPageZ - E.z) / dW.z;
        if (tl > 0.0) L = tl;
      }
      vec4 c = uViewProj * vec4(E + dW * L, 1.0);
      vec2 uv = c.xy / max(c.w, 1e-6) * 0.5 + 0.5;
      if (c.w > 0.0 && uv.x >= 0.0 && uv.y >= 0.0 && uv.x <= 1.0 && uv.y <= 1.0) base = texture2D(tScene, uv).rgb;
      else base = farStars(dW);
    }
  }
  vec3 col = glow + (1.0 - alpha) * base;

  // Soft highlight roll-off for the bright cosmos; off at the end so Earth matches the dashboard.
  col = mix(col, 1.0 - exp(-col * 1.15), uTone);

  // The Sun's glare between the galaxy and the solar system.
  vec2 q = (vUv - uGlareAt) * vec2(uAspect, 1.0);
  float rr = dot(q, q);
  col += vec3(1.0, 0.86, 0.66) * uGlare * (exp(-rr * mix(40.0, 1.2, uGlare)) * 1.6);
  col = mix(col, vec3(1.0, 0.95, 0.88), smoothstep(0.75, 1.0, uGlare));

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

/** The code page, falling into the hole: content spirals inwards from the centre outwards. */
export const pageFragment = /* glsl */ `
uniform sampler2D tPage;
uniform float uSwallow;
uniform float uAspect;
varying vec2 vUv;
void main() {
  vec2 q = (vUv - 0.5) * vec2(uAspect, 1.0);
  float r = length(q);
  float a = atan(q.y, q.x);
  float k = uSwallow;
  // What shows at radius r came from farther out (rs > r); the centre empties first.
  float rs = r * exp(k * 0.6 / (r + 0.25)) + k * k * k * 1.2;
  float as = a - k * 1.8 / (r + 0.08);
  vec2 qs = rs * vec2(cos(as), sin(as));
  vec2 uv = qs / vec2(uAspect, 1.0) + 0.5;
  if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) discard;
  vec3 c = texture2D(tPage, uv).rgb;
  // Stretched matter heats up as it falls.
  float heat = clamp((rs / max(r, 1e-3) - 1.0) * 0.35, 0.0, 1.0) * k;
  c = mix(c, c * vec3(1.6, 0.95, 0.6) + vec3(0.06, 0.025, 0.0), heat);
  gl_FragColor = vec4(c, 1.0);
  #include <colorspace_fragment>
}
`;

export const pageVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

/**
 * Stars as points. `size` is a physical size (world units) unless uFixed > 0 (then pixels).
 * Stars smaller than a pixel dim rather than vanish, so the galaxy's light adds up correctly.
 */
export const starVertex = /* glsl */ `
attribute float size;
uniform float uPx;
uniform float uMaxPx;
uniform float uBoost;
uniform float uFixed;
uniform float uFadePx;
varying vec3 vColor;
varying float vEnergy;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  float dist = -mv.z;
  float px = uFixed > 0.5 ? size : size * uPx / max(dist, 1e-5);
  float ps = clamp(px, 1.6, uMaxPx);
  vEnergy = px < ps ? (px * px) / (ps * ps) : 1.0;
  // Glowing gas fades as the camera flies through it instead of becoming a giant disc.
  if (uFadePx > 0.0) vEnergy *= 1.0 - smoothstep(uFadePx * 0.35, uFadePx, px);
  vColor = color * uBoost;
  gl_PointSize = ps;
  gl_Position = projectionMatrix * mv;
  if (dist < 1e-4) gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
}
`;

export const starFragment = /* glsl */ `
uniform float uSoft;
varying vec3 vColor;
varying float vEnergy;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float d2 = dot(c, c);
  if (d2 > 1.0) discard;
  float f = exp(-d2 * uSoft) + 0.06 * exp(-d2 * 2.0);
  gl_FragColor = vec4(vColor * f * vEnergy, 1.0);
  #include <colorspace_fragment>
}
`;

/** Dark dust: absorbs the light behind it (custom blending: dst · (1 − a)). */
export const dustFragment = /* glsl */ `
uniform float uOpacity;
varying vec3 vColor;
varying float vEnergy;
void main() {
  vec2 c = gl_PointCoord * 2.0 - 1.0;
  float d2 = dot(c, c);
  if (d2 > 1.0) discard;
  float a = exp(-d2 * 2.6) * uOpacity * vColor.r * min(vEnergy * 4.0, 1.0);
  gl_FragColor = vec4(0.0, 0.0, 0.0, a);
}
`;

/** Streaks behind the nearest stars while flying fast. */
export const streakVertex = /* glsl */ `
attribute float aEnd;
uniform vec3 uStreak;
varying vec3 vColor;
varying float vA;
void main() {
  // A streak never longer than a fraction of the star's distance: short trails, not lines across the sky.
  float L = length(uStreak);
  float dist = length(cameraPosition - (modelMatrix * vec4(position, 1.0)).xyz);
  vec3 s = L > 0.0 ? uStreak / L * min(L, dist * 0.12) : vec3(0.0);
  vec4 mv = modelViewMatrix * vec4(position + s * aEnd, 1.0);
  vColor = color;
  vA = 1.0 - aEnd;
  gl_Position = projectionMatrix * mv;
}
`;

export const streakFragment = /* glsl */ `
uniform float uGain;
varying vec3 vColor;
varying float vA;
void main() {
  gl_FragColor = vec4(vColor * vA * uGain, 1.0);
  #include <colorspace_fragment>
}
`;

/** A camera-facing glow (galaxy core, the Sun seen from far away, the Sun's corona). */
export const glowVertex = /* glsl */ `
varying vec2 vUv;
void main() {
  vUv = uv;
  vec4 mv = modelViewMatrix * vec4(0.0, 0.0, 0.0, 1.0);
  vec2 scale = vec2(length(modelMatrix[0].xyz), length(modelMatrix[1].xyz));
  mv.xy += position.xy * scale;
  gl_Position = projectionMatrix * mv;
}
`;

export const glowFragment = /* glsl */ `
uniform vec3 uColor;
uniform float uCore;
uniform float uHalo;
uniform float uIntensity;
varying vec2 vUv;
void main() {
  vec2 c = vUv * 2.0 - 1.0;
  float d = length(c);
  if (d > 1.0) discard;
  float f = exp(-d * d * uCore) + uHalo * exp(-d * 4.5) * (1.0 - d);
  gl_FragColor = vec4(uColor * f * uIntensity, 1.0);
  #include <colorspace_fragment>
}
`;

export const surfaceVertex = /* glsl */ `
varying vec3 vN;
varying vec3 vP;
varying vec3 vL;
void main() {
  vL = normalize(position);
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  vN = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

/** The Sun's surface: boiling granulation, darker towards the edge (limb darkening). */
export const sunFragment = /* glsl */ `
uniform float uTime;
varying vec3 vN;
varying vec3 vP;
varying vec3 vL;
${NOISE}
void main() {
  vec3 V = normalize(cameraPosition - vP);
  float mu = max(dot(normalize(vN), V), 0.0);
  float g = fbm3(vL * 9.0 + vec3(0.0, uTime * 0.08, 0.0));
  float spots = smoothstep(0.72, 0.8, fbm3(vL * 2.2 + 4.0)) * 0.5;
  vec3 col = mix(vec3(1.0, 0.5, 0.12), vec3(1.0, 0.9, 0.62), g) * (1.0 - spots);
  col *= 0.35 + 0.65 * pow(mu, 0.45);
  gl_FragColor = vec4(col * 3.2, 1.0);
  #include <colorspace_fragment>
}
`;

/** Planets: rocky worlds get mottled terrain, gas giants get bands; lit by the Sun. */
export const planetFragment = /* glsl */ `
uniform vec3 uSun;
uniform vec3 uA;
uniform vec3 uB;
uniform vec3 uC;
uniform float uBands;
uniform float uGas;
uniform float uSeed;
uniform float uHaze;
varying vec3 vN;
varying vec3 vP;
varying vec3 vL;
${NOISE}
void main() {
  vec3 n = normalize(vN);
  vec3 L = normalize(uSun - vP);
  vec3 V = normalize(cameraPosition - vP);
  float t;
  if (uGas > 0.5) {
    float w = fbm3(vL * vec3(3.0, 14.0, 3.0) + uSeed) - 0.5;
    t = sin((vL.y + w * 0.12) * uBands) * 0.5 + 0.5;
  } else {
    t = fbm3(vL * 3.5 + uSeed);
  }
  vec3 base = mix(uA, uB, smoothstep(0.25, 0.75, t));
  base = mix(base, uC, smoothstep(0.62, 0.85, fbm3(vL * 8.0 + uSeed * 1.7)) * 0.7);
  float ndl = dot(n, L);
  vec3 col = base * (0.012 + 1.05 * max(ndl, 0.0));
  float rim = pow(1.0 - max(dot(n, V), 0.0), 3.0);
  col += uA * rim * uHaze * smoothstep(-0.2, 0.5, ndl);
  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export const ringVertex = /* glsl */ `
varying vec2 vLocal;
varying vec3 vP;
void main() {
  vLocal = position.xy;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vP = w.xyz;
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

/** Saturn's rings: fine bands, the dark Cassini division, lit by the Sun. */
export const ringFragment = /* glsl */ `
uniform float uInner;
uniform float uOuter;
uniform vec3 uSun;
uniform vec3 uPlanet;
uniform float uPlanetR;
varying vec2 vLocal;
varying vec3 vP;
${NOISE}
void main() {
  float r = (length(vLocal) - uInner) / (uOuter - uInner);
  if (r < 0.0 || r > 1.0) discard;
  float bands = 0.55 + 0.45 * noise3(vec3(r * 60.0, 0.0, 0.0)) * noise3(vec3(r * 13.0, 3.0, 0.0));
  float cassini = smoothstep(0.015, 0.04, abs(r - 0.68));
  float a = bands * cassini * smoothstep(0.0, 0.05, r) * (1.0 - smoothstep(0.92, 1.0, r)) * mix(0.55, 0.95, r);
  // The planet's shadow across the rings.
  vec3 toSun = normalize(uSun - vP);
  vec3 oc = vP - uPlanet;
  float bq = dot(oc, toSun);
  float shadow = (bq < 0.0 && length(oc - toSun * bq) < uPlanetR) ? 0.15 : 1.0;
  vec3 col = vec3(0.86, 0.76, 0.6) * 0.95 * shadow;
  gl_FragColor = vec4(col * a, a);
  #include <colorspace_fragment>
}
`;
