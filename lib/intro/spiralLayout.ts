import { seededRandom } from "./random";

export interface SpiralOptions {
  count: number;
  /** Helix radius in world units. */
  radius: number;
  /** Number of full turns the helix makes. */
  turns: number;
  /** Vertical rise per full turn. */
  pitch: number;
  /** Base card width; height follows the 3:2 photo ratio. */
  cardWidth: number;
  /** Starting angle in radians. π puts both ends of the helix behind the centre. */
  phase?: number;
  seed?: number;
}

export interface CardTransform {
  index: number;
  position: [number, number, number];
  /** Euler XYZ in radians. */
  rotation: [number, number, number];
  scale: number;
  /** 0 at the start of the helix, 1 at the end. */
  t: number;
}

/**
 * Places cards along a helix around the Y axis, centred on the origin.
 * Each card is tangent to the circle and faces outward. Small seeded jitter in radius,
 * height, tilt and scale breaks the mechanical look while staying deterministic.
 */
export function spiralLayout(o: SpiralOptions): CardTransform[] {
  const rand = seededRandom(o.seed ?? 7);
  const j = (amp: number) => (rand() * 2 - 1) * amp;
  const totalAngle = o.turns * Math.PI * 2;
  const totalRise = o.turns * o.pitch;
  const cards: CardTransform[] = [];

  for (let i = 0; i < o.count; i++) {
    const t = o.count === 1 ? 0 : i / (o.count - 1);
    const angle = (o.phase ?? 0) + t * totalAngle + j(0.04);
    const r = o.radius + j(o.radius * 0.05);
    const y = t * totalRise - totalRise / 2 + j(o.pitch * 0.06);
    cards.push({
      index: i,
      position: [Math.sin(angle) * r, y, Math.cos(angle) * r],
      // Face outward: a plane's normal is +Z, so rotate by the angle around Y.
      rotation: [j(0.07), angle + j(0.08), j(0.05)],
      scale: 0.88 + rand() * 0.24,
      t,
    });
  }
  return cards;
}
