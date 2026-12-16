"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { GLOW_COLOR, LOGO_ASPECT, LS_GAP_UV } from "@/lib/intro/logoConfig";

export type GlowMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

/** Plane size in logo widths; large enough that the glow fades out well before its edge. */
const SIZE = 1.2;

const vertex = /* glsl */ `
  varying vec2 vP;
  void main() {
    vP = position.xy;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;
const fragment = /* glsl */ `
  uniform vec3 uColor;
  uniform float uStrength;
  uniform float uRadius;   // logo widths
  varying vec2 vP;
  void main() {
    float r = length(vP) / max(uRadius, 1e-4);
    float a = uStrength * exp(-r * r);
    if (a <= 0.002) discard;
    gl_FragColor = vec4(uColor * a, a);
    #include <colorspace_fragment>
  }
`;

interface LightGlowProps {
  ref?: React.Ref<GlowMesh>;
}

/**
 * A soft light just behind the logo, centred on the L–S gap. The artwork has no background, so
 * the light only shows through the dark channel; the dive flies towards it. Lives in the logo
 * group (1 unit = logo width). Strength and radius are driven by SceneDirector.
 */
export function LightGlow({ ref }: LightGlowProps) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: vertex,
        fragmentShader: fragment,
        transparent: true,
        depthWrite: false,
        blending: THREE.AdditiveBlending,
        uniforms: {
          uColor: { value: new THREE.Color(GLOW_COLOR) },
          uStrength: { value: 0 },
          uRadius: { value: 0.04 },
        },
      }),
    [],
  );
  useEffect(() => () => material.dispose(), [material]);

  const x = LS_GAP_UV.u - 0.5;
  const y = (LS_GAP_UV.v - 0.5) / LOGO_ASPECT;
  return (
    <mesh ref={ref} material={material} position={[x, y, -0.002]} visible={false}>
      <planeGeometry args={[SIZE, SIZE]} />
    </mesh>
  );
}
