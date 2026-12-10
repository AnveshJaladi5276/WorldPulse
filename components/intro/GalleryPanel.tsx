"use client";

import { useEffect, useMemo, useRef } from "react";
import * as THREE from "three";
import { cardFragment, cardVertex } from "@/lib/intro/shaders";
import type { CardTransform } from "@/lib/intro/spiralLayout";

interface GalleryPanelProps {
  transform: CardTransform;
  width: number;
  texture: THREE.Texture | null;
  geometry: THREE.PlaneGeometry;
  fog: [number, number];
}

/** One news photo card. The photo appears once its texture has loaded. */
export function GalleryPanel({ transform, width, texture, geometry, fog }: GalleryPanelProps) {
  const material = useMemo(
    () =>
      new THREE.ShaderMaterial({
        vertexShader: cardVertex,
        fragmentShader: cardFragment,
        transparent: true,
        side: THREE.DoubleSide,
        uniforms: {
          uMap: { value: null },
          uHasMap: { value: 0 },
          uSize: { value: new THREE.Vector2(width, width / 1.5) },
          uRadius: { value: width * 0.025 },
          uOpacity: { value: 1 },
          uFog: { value: new THREE.Vector2(...fog) },
        },
      }),
    [width, fog],
  );

  const meshRef = useRef<THREE.Mesh<THREE.PlaneGeometry, THREE.ShaderMaterial>>(null);

  useEffect(() => {
    const m = meshRef.current?.material;
    if (!m) return;
    m.uniforms.uMap.value = texture;
    m.uniforms.uHasMap.value = texture ? 1 : 0;
  }, [material, texture]);

  useEffect(() => () => material.dispose(), [material]);

  const s = transform.scale;
  return (
    <mesh
      ref={meshRef}
      geometry={geometry}
      material={material}
      position={transform.position}
      rotation={transform.rotation}
      scale={[s, s, s]}
    />
  );
}
