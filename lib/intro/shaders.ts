/** GLSL for the intro scene. Kept as plain strings so they can be reviewed in one place. */

export const cardVertex = /* glsl */ `
  varying vec2 vUv;
  varying float vViewZ;
  void main() {
    vUv = uv;
    vec4 mv = modelViewMatrix * vec4(position, 1.0);
    vViewZ = -mv.z;
    gl_Position = projectionMatrix * mv;
  }
`;

/**
 * Photo card: rounded corners, hairline cream border, restrained brightness, and depth fade so
 * far cards recede into the black. Back faces flip U so photos never read mirrored.
 */
export const cardFragment = /* glsl */ `
  uniform sampler2D uMap;
  uniform float uHasMap;
  uniform vec2 uSize;        // card size in world units
  uniform float uRadius;     // corner radius in world units
  uniform float uOpacity;
  uniform vec2 uFog;         // view-depth range [near, far] for the fade
  uniform float uCropX;      // share of the photo's width shown (centre crop to the card shape)
  varying vec2 vUv;
  varying float vViewZ;

  float roundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    vec2 uv = vUv;
    if (!gl_FrontFacing) uv.x = 1.0 - uv.x;
    uv.x = 0.5 + (uv.x - 0.5) * uCropX;

    vec2 p = (vUv - 0.5) * uSize;
    float d = roundedBox(p, uSize * 0.5, uRadius);
    float aa = fwidth(d);
    float shape = 1.0 - smoothstep(-aa, aa, d);
    if (shape <= 0.001) discard;

    vec3 photo = uHasMap > 0.5 ? texture2D(uMap, uv).rgb : vec3(0.075, 0.075, 0.068);
    photo *= 0.86;

    // Hairline border just inside the edge.
    float border = 1.0 - smoothstep(0.0, aa * 1.5, abs(d + 0.012) - 0.006);
    vec3 col = mix(photo, vec3(0.93, 0.92, 0.88), border * 0.22);

    // Recede into darkness with depth.
    float far = clamp((vViewZ - uFog.x) / (uFog.y - uFog.x), 0.0, 1.0);
    col *= mix(1.0, 0.2, far);

    gl_FragColor = vec4(col, shape * uOpacity);
    #include <colorspace_fragment>
  }
`;

export const logoVertex = /* glsl */ `
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

/**
 * Logo from signed-distance fields. The edge is resolved per screen pixel, so it stays sharp at
 * any zoom. Inside the gap tile the high-detail SDF takes over, blended near the tile border.
 * uBlur widens the edge for a depth-of-field look.
 */
export const logoFragment = /* glsl */ `
  uniform sampler2D uSdf;
  uniform sampler2D uSdfGap;
  uniform vec4 uGapRect;      // u0, v0, u1, v1 (v from bottom)
  uniform vec2 uSpread;       // full SDF spread in texels: precise (R), wide (G)
  uniform vec2 uSpreadGap;    // gap SDF spread in texels: precise (R), wide (G)
  uniform vec2 uTexW;         // texture widths: full, gap
  uniform vec3 uColor;
  uniform float uOpacity;
  uniform float uBlur;        // extra edge softness, in logo-width units
  uniform vec4 uGlobe;        // centre u, centre v (from bottom), radius (u units), aspect w/h
  uniform float uGlobeFill;   // 1 = globe interior is opaque black (the artwork's background)
  varying vec2 vUv;

  // Decodes a two-channel SDF sample into a distance in texels: the precise channel near the
  // edge, the wide-range channel once the precise one saturates (needed for large blur).
  float decode(vec2 rg, vec2 spread) {
    vec2 n = (rg * 255.0 - 128.0) / 127.0;
    return abs(n.x) < 0.94 ? n.x * spread.x : n.y * spread.y;
  }
  // Signed distance in logo-width (u) units; positive inside the artwork.
  float sdFull(vec2 uv) {
    return decode(texture2D(uSdf, uv).rg, uSpread) / uTexW.x;
  }
  float sdGap(vec2 uv) {
    vec2 t = (uv - uGapRect.xy) / (uGapRect.zw - uGapRect.xy);
    return decode(texture2D(uSdfGap, t).rg, uSpreadGap) * (uGapRect.z - uGapRect.x) / uTexW.y;
  }

  void main() {
    float d = sdFull(vUv);
    vec2 inTile = min(vUv - uGapRect.xy, uGapRect.zw - vUv);
    float edge = min(inTile.x, inTile.y);
    if (edge > 0.0) {
      float w = smoothstep(0.0, 0.02, edge);
      d = mix(d, sdGap(vUv), w);
    }
    float px = length(vec2(dFdx(vUv.x), dFdy(vUv.x))) * 0.75;
    float soft = px + uBlur;
    float a = smoothstep(-soft, soft, d);

    // Black globe interior, kept slightly inside the white outline so the outline covers its edge.
    vec2 g = vec2(vUv.x - uGlobe.x, (vUv.y - uGlobe.y) / uGlobe.w);
    float disc = (1.0 - smoothstep(uGlobe.z * 0.965 - px, uGlobe.z * 0.965 + px, length(g))) * uGlobeFill;

    float alpha = max(a, disc) * uOpacity;
    if (alpha <= 0.002) discard;
    gl_FragColor = vec4(uColor * a / max(alpha / uOpacity, 1e-4), alpha);
    #include <colorspace_fragment>
  }
`;
