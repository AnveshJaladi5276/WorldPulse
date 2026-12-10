"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { useLoader } from "@react-three/fiber";
import { logoFragment, logoVertex } from "@/lib/intro/shaders";
import {
  GAP_TILE_UV,
  LOGO_ASPECT,
  LOGO_COLOR,
  LOGO_SDF_GAP_URL,
  LOGO_SDF_URL,
  logoMeta,
} from "@/lib/intro/logoConfig";

interface PulseLogoProps {
  /** Logo width in world units; height follows the artwork's aspect ratio. */
  width: number;
  ref?: React.Ref<THREE.Mesh>;
}

/** The supplied PULSE artwork, rendered from its SDF so it is crisp at any distance. */
export function PulseLogo({ width, ref }: PulseLogoProps) {
  const [sdf, sdfGap] = useLoader(THREE.TextureLoader, [LOGO_SDF_URL, LOGO_SDF_GAP_URL]);

  const material = useMemo(() => {
    for (const t of [sdf, sdfGap]) {
      t.colorSpace = THREE.NoColorSpace; // distance data, not colour
      t.anisotropy = 4;
      t.needsUpdate = true;
    }
    return new THREE.ShaderMaterial({
      vertexShader: logoVertex,
      fragmentShader: logoFragment,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uSdf: { value: sdf },
        uSdfGap: { value: sdfGap },
        uGapRect: { value: new THREE.Vector4(...GAP_TILE_UV) },
        uSpread: { value: logoMeta.full.spread },
        uSpreadGap: { value: logoMeta.gapTile.spread },
        uTexW: { value: new THREE.Vector2(logoMeta.full.width, logoMeta.gapTile.width) },
        uColor: { value: new THREE.Color(LOGO_COLOR) },
        uOpacity: { value: 1 },
        uBlur: { value: 0 },
        uGlobe: {
          value: new THREE.Vector4(logoMeta.globe.u, 1 - logoMeta.globe.v, logoMeta.globe.r, LOGO_ASPECT),
        },
        uGlobeFill: { value: 1 },
      },
    });
  }, [sdf, sdfGap]);

  useEffect(() => () => material.dispose(), [material]);

  return (
    <mesh ref={ref} material={material} renderOrder={10}>
      <planeGeometry args={[width, width / LOGO_ASPECT]} />
    </mesh>
  );
}
