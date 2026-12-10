"use client";

import { LOGO_ASPECT, LS_GAP_UV } from "@/lib/intro/logoConfig";

/** Debug only (?debug): a red crosshair on the L–S gap target, in the logo's own space. */
export function GapMarker() {
  const x = LS_GAP_UV.u - 0.5;
  const y = (LS_GAP_UV.v - 0.5) / LOGO_ASPECT;
  return (
    <group position={[x, y, 0.001]} renderOrder={20}>
      <mesh>
        <planeGeometry args={[0.03, 0.002]} />
        <meshBasicMaterial color="#ff3030" depthTest={false} transparent />
      </mesh>
      <mesh>
        <planeGeometry args={[0.002, 0.03]} />
        <meshBasicMaterial color="#ff3030" depthTest={false} transparent />
      </mesh>
    </group>
  );
}
