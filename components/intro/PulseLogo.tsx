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

export type LogoMesh = THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>;

interface PulseLogoProps {
  ref?: React.Ref<LogoMesh>;
}

/**
 * The supplied PULSE artwork, rendered from its SDF so it is crisp at any distance.
 * The plane is 1 world unit wide; the parent group scales it.
 */
export function PulseLogo({ ref }: PulseLogoProps) {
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
        uSpread: { value: new THREE.Vector2(logoMeta.full.spread, logoMeta.full.spreadWide) },
        uSpreadGap: { value: new THREE.Vector2(logoMeta.gapTile.spread, logoMeta.gapTile.spreadWide) },
        uTexW: { value: new THREE.Vector2(logoMeta.full.width, logoMeta.gapTile.width) },
        uColor: { value: new THREE.Color(LOGO_COLOR) },
        uOpacity: { value: 1 },
        uBlur: { value: 0 },
        uGlobe: {
          value: new THREE.Vector4(logoMeta.globe.u, 1 - logoMeta.globe.v, logoMeta.globe.r, LOGO_ASPECT),
        },
        // The supplied logo is background-less: no black backing behind the artwork.
        uGlobeFill: { value: 0 },
      },
    });
  }, [sdf, sdfGap]);

  useEffect(() => () => material.dispose(), [material]);

  // Sorted with the cards by depth, so it sits inside the spiral: front cards pass in front.
  return (
    <mesh ref={ref} material={material}>
      <planeGeometry args={[1, 1 / LOGO_ASPECT]} />
    </mesh>
  );
}
