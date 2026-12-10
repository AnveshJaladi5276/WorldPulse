import { seededRandom } from "./random";

export interface HelixOptions {
  /** Cards per full turn of the helix. */
  cardsPerTurn: number;
  /** Whole number of turns, so the column can wrap top-to-bottom without a seam. */
  turns: number;
  /** Vertical rise per full turn (world units). */
  pitch: number;
  seed?: number;
}

export interface HelixCard {
  index: number;
  /** Angle around the column axis (radians). */
  angle: number;
  /** Height in [-height/2, height/2). */
  y: number;
}

/**
 * Places cards on a helix around the Y axis, centred on the origin. The column is exactly
 * `turns × pitch` tall, so moving every card by the same amount and wrapping it back into the
 * column (see `wrapY`) keeps the helix perfectly continuous: an endless spiral.
 */
export function helixLayout(o: HelixOptions): HelixCard[] {
  const rand = seededRandom(o.seed ?? 7);
  const count = o.cardsPerTurn * o.turns;
  const height = o.turns * o.pitch;
  const step = (Math.PI * 2) / o.cardsPerTurn;
  const cards: HelixCard[] = [];
  for (let i = 0; i < count; i++) {
    cards.push({
      index: i,
      angle: i * step + (rand() * 2 - 1) * step * 0.04,
      y: (i / count) * height - height / 2 + (rand() * 2 - 1) * o.pitch * 0.02,
    });
  }
  return cards;
}

/** Wraps a height into [-height/2, height/2). */
export function wrapY(y: number, height: number): number {
  const half = height / 2;
  return ((((y + half) % height) + height) % height) - half;
}
