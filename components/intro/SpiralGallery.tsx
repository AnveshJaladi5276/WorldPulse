"use client";

import { useEffect, useMemo, useRef, useState, type RefObject } from "react";
import * as THREE from "three";
import { useFrame, useThree } from "@react-three/fiber";
import { cardFragment, cardVertex } from "@/lib/intro/shaders";
import { helixLayout, wrapY } from "@/lib/intro/spiralLayout";
import { CARD, HELIX } from "@/lib/intro/introFit";
import { NEWS_IMAGES } from "@/lib/assets/newsImages";
import type { DeviceTier } from "@/hooks/useDeviceTier";

/** Shared motion state, written by the SceneDirector every frame. */
export interface GalleryMotion {
  /** Rotation of the column around its axis (radians). */
  spin: number;
  /** How far the spiral has travelled upward (world units; wraps). */
  rise: number;
  opacity: number;
}

interface SpiralGalleryProps {
  tier: DeviceTier;
  turns: number;
  pitch: number;
  fog: [number, number];
  motionRef: RefObject<GalleryMotion>;
}

const smoothstep = (a: number, b: number, x: number) => {
  const t = Math.min(1, Math.max(0, (x - a) / (b - a)));
  return t * t * (3 - 2 * t);
};

/** A photo card bent to the column's curvature, so the spiral reads as a cylinder. */
function curvedCard(width: number, height: number, radius: number) {
  const g = new THREE.PlaneGeometry(width, height, 24, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i) / radius;
    pos.setXYZ(i, Math.sin(a) * radius, pos.getY(i), Math.cos(a) * radius);
  }
  g.computeVertexNormals();
  return g;
}

type CardMesh = THREE.Mesh<THREE.BufferGeometry, THREE.ShaderMaterial>;

/**
 * The endless news spiral: a column of curved photo cards on a helix. Every frame the column
 * spins and rises; cards that leave the top re-enter at the bottom (and vice versa) where the
 * helix continues, fading at both ends so the wrap is never seen.
 */
export function SpiralGallery({ tier, turns, pitch, fog, motionRef }: SpiralGalleryProps) {
  const gl = useThree((s) => s.gl);
  const groupRef = useRef<THREE.Group>(null);
  const R = HELIX.radius;
  const cardH = CARD.height;
  const height = turns * pitch;

  const cards = useMemo(
    () => helixLayout({ cardsPerTurn: HELIX.cardsPerTurn, turns, pitch, seed: 11 }),
    [turns, pitch],
  );
  const geometry = useMemo(() => curvedCard(CARD.width, cardH, R), [cardH, R]);
  const materials = useMemo(
    () =>
      cards.map(
        () =>
          new THREE.ShaderMaterial({
            vertexShader: cardVertex,
            fragmentShader: cardFragment,
            transparent: true,
            depthWrite: false,
            side: THREE.DoubleSide,
            uniforms: {
              uMap: { value: null },
              uHasMap: { value: 0 },
              uSize: { value: new THREE.Vector2(CARD.width, cardH) },
              uRadius: { value: CARD.width * 0.025 },
              uCropX: { value: HELIX.cardAspect / 1.5 },
              uOpacity: { value: 0 },
              uFog: { value: new THREE.Vector2(...fog) },
            },
          }),
      ),
    [cards, cardH, fog],
  );
  const [textures, setTextures] = useState<(THREE.Texture | null)[]>(() => NEWS_IMAGES.map(() => null));

  // Stream the photos in; each texture is shared by every card that shows that photo.
  useEffect(() => {
    let cancelled = false;
    const loader = new THREE.TextureLoader();
    const loaded: THREE.Texture[] = [];
    const maxAniso = Math.min(4, gl.capabilities.getMaxAnisotropy());
    NEWS_IMAGES.forEach((img, i) => {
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
      });
    });
    return () => {
      cancelled = true;
      loaded.forEach((t) => t.dispose());
    };
  }, [tier, gl]);

  useEffect(() => {
    const group = groupRef.current;
    if (!group) return;
    group.children.forEach((child, i) => {
      const m = (child as CardMesh).material;
      const tex = textures[(i * 5) % textures.length] ?? null;
      m.uniforms.uMap.value = tex;
      m.uniforms.uHasMap.value = tex ? 1 : 0;
    });
  }, [textures, materials]);

  useEffect(() => () => materials.forEach((m) => m.dispose()), [materials]);
  useEffect(() => () => geometry.dispose(), [geometry]);

  useFrame((state) => {
    const group = groupRef.current;
    if (!group) return;
    const motion = motionRef.current;
    const cam = state.camera.position;
    const half = height / 2;
    group.visible = motion.opacity > 0.001;
    if (!group.visible) return;
    group.children.forEach((child, i) => {
      const card = cards[i];
      const y = wrapY(card.y + motion.rise, height);
      const a = card.angle + motion.spin;
      child.position.y = y;
      child.rotation.y = a;
      // Fade at the column ends (hides the wrap) and when the camera flies through a card.
      const ends = 1 - smoothstep(0.72, 0.97, Math.abs(y) / half);
      const dist = Math.hypot(Math.sin(a) * R - cam.x, y - cam.y, Math.cos(a) * R - cam.z);
      const near = smoothstep(0.7, 2.2, dist);
      const o = motion.opacity * ends * near;
      (child as CardMesh).material.uniforms.uOpacity.value = o;
      child.visible = o > 0.002;
    });
  });

  return (
    <group ref={groupRef}>
      {cards.map((c, i) => (
        <mesh key={c.index} geometry={geometry} material={materials[i]} />
      ))}
    </group>
  );
}
