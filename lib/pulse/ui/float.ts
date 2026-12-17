import type { CSSProperties } from "react";

/** FNV-1a: a small stable hash, so a panel floats the same way on every load and on the server. */
function hash(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Float timing for one glass panel, derived from a stable key (its label or id), so neighbouring
 * panels drift out of step: 9–13 s per cycle, 2–3.5 px of travel, started at a random point.
 * Bigger panels (depth 3) move least, so reading surfaces stay calm.
 */
export function floatStyle(key: string, depth: 1 | 2 | 3 = 2): CSSProperties {
  const h = hash(key || "panel");
  const dur = 9 + (h % 400) / 100; // 9.00–12.99 s
  const delay = -((h >>> 9) % 1000) / 100; // start part-way through a cycle
  const amp = (depth === 3 ? 2 : depth === 1 ? 3.5 : 2.75) - ((h >>> 19) % 50) / 100;
  return {
    "--float-dur": `${dur.toFixed(2)}s`,
    "--float-delay": `${delay.toFixed(2)}s`,
    "--float-amp": `${amp.toFixed(2)}px`,
  } as CSSProperties;
}
