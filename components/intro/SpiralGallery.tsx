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
  /** Logo size in world units, so cards crossing in front of it can turn translucent. */
  logoWidth: number;
  logoHeight: number;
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

/**
 * A photo card bent to the column's curvature, so the spiral reads as a cylinder. The geometry is
 * centred on the card itself (not the axis) so each card depth-sorts correctly against the logo.
 */
function curvedCard(width: number, height: number, radius: number) {
  const g = new THREE.PlaneGeometry(width, height, 24, 1);
  const pos = g.attributes.position;
  for (let i = 0; i < pos.count; i++) {
    const a = pos.getX(i) / radius;
    pos.setXYZ(i, Math.sin(a) * radius, pos.getY(i), Math.cos(a) * radius - radius);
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

  const tmp = useMemo(() => ({ c: new THREE.Vector3(), e: new THREE.Vector3() }), []);

  useFrame((state) => {
    const group = groupRef.current;
    if (!group) return;
    const motion = motionRef.current;
    const camera = state.camera;
    const cam = camera.position;
    const half = height / 2;
    group.visible = motion.opacity > 0.001;
    if (!group.visible) return;

    // The logo's rectangle on screen (normalised device coordinates).
    const lw = motion.logoWidth / 2, lh = motion.logoHeight / 2;
    const lx = tmp.e.set(lw, lh, 0).project(camera);
    const logoX = Math.abs(lx.x), logoY = Math.abs(lx.y);

    group.children.forEach((child, i) => {
      const card = cards[i];
      const y = wrapY(card.y + motion.rise, height);
      const a = card.angle + motion.spin;
      const x = Math.sin(a) * R, z = Math.cos(a) * R;
      child.position.set(x, y, z);
      child.rotation.y = a;
      // Fade at the column ends (hides the wrap) and when the camera flies through a card.
      const ends = 1 - smoothstep(0.72, 0.97, Math.abs(y) / half);
      const dist = Math.hypot(x - cam.x, y - cam.y, z - cam.z);
      const near = smoothstep(0.7, 2.2, dist);
      // Cards passing in front of the logo turn translucent so it stays readable inside the spiral.
      let ghost = 1;
      if (z > 0 && z < cam.z) {
        const c = tmp.c.set(x, y, z).project(camera);
        const hx = Math.abs(tmp.e.set(x + CARD.width / 2, y + cardH / 2, z).project(camera).x - c.x);
        const hy = Math.abs(tmp.e.y - c.y);
        const ox = Math.max(0, Math.min(c.x + hx, logoX) - Math.max(c.x - hx, -logoX)) / (2 * hx);
        const oy = Math.max(0, Math.min(c.y + hy, logoY) - Math.max(c.y - hy, -logoY)) / (2 * hy);
        ghost = 1 - 0.72 * smoothstep(0.02, 0.4, ox * oy);
      }
      const o = motion.opacity * ends * near * ghost;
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
