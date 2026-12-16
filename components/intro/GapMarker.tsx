"use client";

import { useEffect, useMemo } from "react";
import * as THREE from "three";
import { pathPoint } from "@/lib/intro/canyon";
import { CANYON_UV, LOGO_ASPECT, LS_GAP_UV } from "@/lib/intro/logoConfig";

const toLogo = (u: number, v: number) => new THREE.Vector3(u - 0.5, (v - 0.5) / LOGO_ASPECT, 0.001);

/** Debug only (?debug): the camera's path down the L–S channel and a crosshair on the gap target. */
export function GapMarker() {
  const pos = toLogo(LS_GAP_UV.u, LS_GAP_UV.v);
  const path = useMemo(() => {
    const pts = Array.from({ length: 61 }, (_, i) => {
      const p = pathPoint(CANYON_UV, i / 60);
      return toLogo(p.u, p.v);
    });
    return new THREE.Line(
      new THREE.BufferGeometry().setFromPoints(pts),
      new THREE.LineBasicMaterial({ color: "#30a0ff", depthTest: false, transparent: true }),
    );
  }, []);
  useEffect(
    () => () => {
      path.geometry.dispose();
      (path.material as THREE.Material).dispose();
    },
    [path],
  );

  return (
    <>
      <primitive object={path} renderOrder={20} />
      <group position={pos} renderOrder={20}>
        <mesh>
          <planeGeometry args={[0.03, 0.002]} />
          <meshBasicMaterial color="#ff3030" depthTest={false} transparent />
        </mesh>
        <mesh>
          <planeGeometry args={[0.002, 0.03]} />
          <meshBasicMaterial color="#ff3030" depthTest={false} transparent />
        </mesh>
      </group>
    </>
  );
}
