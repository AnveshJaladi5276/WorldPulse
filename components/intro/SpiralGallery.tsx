"use client";

import { useEffect, useMemo, useState } from "react";
import * as THREE from "three";
import { useThree } from "@react-three/fiber";
import { GalleryPanel } from "./GalleryPanel";
import { spiralLayout, type SpiralOptions } from "@/lib/intro/spiralLayout";
import { pickImages } from "@/lib/assets/newsImages";
import type { DeviceTier } from "@/hooks/useDeviceTier";

interface SpiralGalleryProps {
  tier: DeviceTier;
  layout: Omit<SpiralOptions, "count">;
  count: number;
  fog: [number, number];
  ref?: React.Ref<THREE.Group>;
}

/**
 * The ring of news photos. Textures stream in one by one (small files, nearest cards first is
 * not needed at this size), and every GPU resource is released on unmount.
 */
export function SpiralGallery({ tier, layout, count, fog, ref }: SpiralGalleryProps) {
  const gl = useThree((s) => s.gl);
  const invalidate = useThree((s) => s.invalidate);
  const images = useMemo(() => pickImages(count), [count]);
  const cards = useMemo(() => spiralLayout({ ...layout, count: images.length }), [layout, images.length]);
  const geometry = useMemo(() => new THREE.PlaneGeometry(layout.cardWidth, layout.cardWidth / 1.5), [layout.cardWidth]);
  const [textures, setTextures] = useState<(THREE.Texture | null)[]>(() => images.map(() => null));

  useEffect(() => {
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    const loaded: THREE.Texture[] = [];
    const maxAniso = Math.min(4, gl.capabilities.getMaxAnisotropy());
    images.forEach((img, i) => {
      loader.load(tier === "low" ? img.srcSmall : img.src, (tex) => {
        if (cancelled) return tex.dispose();
        tex.colorSpace = THREE.SRGBColorSpace;
        tex.anisotropy = maxAniso;
        loaded.push(tex);
        setTextures((prev) => {
          const next = prev.slice();
          next[i] = tex;
          return next;
        });
        invalidate(); // the canvas renders on demand
      });
    });
    return () => {
      cancelled = true;
      loaded.forEach((t) => t.dispose());
    };
  }, [images, tier, gl, invalidate]);

  useEffect(() => () => geometry.dispose(), [geometry]);

  return (
    <group ref={ref}>
      {cards.map((c) => (
        <GalleryPanel
          key={c.index}
          transform={c}
          width={layout.cardWidth}
          texture={textures[c.index] ?? null}
          geometry={geometry}
          fog={fog}
        />
      ))}
    </group>
  );
}
