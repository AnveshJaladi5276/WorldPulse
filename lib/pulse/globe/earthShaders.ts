/**
 * Earth surface, clouds and atmosphere. Lighting is done in world space with one fixed sun:
 * day side from the day map, night side shows city lights, oceans get a soft sun glint.
 */

export const earthVertex = /* glsl */ `
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vPosW = w.xyz;
  vNormalW = normalize(mat3(modelMatrix) * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;

export const earthFragment = /* glsl */ `
uniform sampler2D dayMap;
uniform sampler2D nightMap;
uniform sampler2D normalMap;
uniform sampler2D specMap;
uniform vec3 sunDir;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;

// Normal mapping without tangents (screen-space derivatives).
vec3 perturb(vec3 n, vec3 p, vec2 uv, vec3 mapN) {
  vec3 dp1 = dFdx(p), dp2 = dFdy(p);
  vec2 du1 = dFdx(uv), du2 = dFdy(uv);
  vec3 dp2perp = cross(dp2, n), dp1perp = cross(n, dp1);
  vec3 T = dp2perp * du1.x + dp1perp * du2.x;
  vec3 B = dp2perp * du1.y + dp1perp * du2.y;
  float invmax = inversesqrt(max(dot(T, T), dot(B, B)));
  return normalize(mat3(T * invmax, B * invmax, n) * mapN);
}

void main() {
  vec3 n0 = normalize(vNormalW);
  vec3 mapN = texture2D(normalMap, vUv).xyz * 2.0 - 1.0;
  mapN.xy *= 0.6;
  vec3 n = perturb(n0, vPosW, vUv, normalize(mapN));
  vec3 V = normalize(cameraPosition - vPosW);

  float ndlGeo = dot(n0, sunDir);
  float ndl = max(dot(n, sunDir), 0.0);
  float dayMix = smoothstep(-0.12, 0.22, ndlGeo);

  vec3 day = texture2D(dayMap, vUv).rgb;
  day = pow(day, vec3(1.08)) * 1.06;
  vec3 lit = day * (0.035 + 1.05 * ndl);

  // Ocean glint, only where the specular map marks water.
  float water = texture2D(specMap, vUv).r;
  vec3 H = normalize(sunDir + V);
  float glint = pow(max(dot(n0, H), 0.0), 90.0) * water * 0.28 * smoothstep(0.0, 0.2, ndlGeo);
  lit += vec3(0.85, 0.9, 1.0) * glint;

  // City lights on the night side, fading out across the terminator.
  vec3 night = texture2D(nightMap, vUv).rgb;
  vec3 lights = pow(night, vec3(1.6)) * vec3(1.0, 0.86, 0.62) * 2.2 * (1.0 - dayMix);

  vec3 col = lit * dayMix + lights;

  // Thin blue haze toward the limb on the lit side.
  float rim = pow(1.0 - max(dot(n0, V), 0.0), 3.0);
  col += vec3(0.30, 0.55, 1.0) * rim * 0.55 * smoothstep(-0.25, 0.5, ndlGeo);

  gl_FragColor = vec4(col, 1.0);
  #include <colorspace_fragment>
}
`;

export const cloudFragment = /* glsl */ `
uniform sampler2D cloudMap;
uniform vec3 sunDir;
uniform float opacity;
varying vec2 vUv;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  float c = texture2D(cloudMap, vUv).r;
  c = smoothstep(0.12, 0.95, c);
  vec3 n = normalize(vNormalW);
  float ndl = dot(n, sunDir);
  float light = smoothstep(-0.15, 0.35, ndl);
  vec3 col = vec3(0.97) * (0.05 + 0.95 * max(ndl, 0.0));
  gl_FragColor = vec4(col, c * opacity * (0.12 + 0.88 * light));
  #include <colorspace_fragment>
}
`;

/** Atmosphere shell drawn from the inside (BackSide), additive: the blue glow around the planet. */
export const atmosphereFragment = /* glsl */ `
uniform vec3 sunDir;
uniform float limb;
varying vec3 vNormalW;
varying vec3 vPosW;
void main() {
  vec3 n = normalize(vNormalW);
  vec3 V = normalize(cameraPosition - vPosW);
  // Back faces: 0 at the shell's outer edge, rising toward the planet's limb (hidden beyond it).
  float d = clamp(-dot(n, V), 0.0, 1.0);
  float glow = pow(smoothstep(0.0, limb, d), 2.4);
  float sun = smoothstep(-0.55, 0.6, dot(n, sunDir));
  vec3 col = vec3(0.26, 0.52, 1.0) * glow * (0.12 + 0.95 * sun);
  gl_FragColor = vec4(col, glow);
  #include <colorspace_fragment>
}
`;
