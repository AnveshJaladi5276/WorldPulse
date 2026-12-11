/**
 * Choreography of the rocket transition, as a pure function of time. The rocket climbs from
 * beyond the bottom-left corner to beyond the top-right on a gentle arc. The OTP panel rides
 * just behind it — tilted, small and linked to it by a light streak — then breaks away,
 * straightens and grows into its real place while the rocket flies off.
 *
 * All positions are viewport pixels. The panel is described as a transform relative to its
 * final (untransformed) layout position, so the real interactive card can be animated in place.
 */

export const FLIGHT = {
  /** Whole transition, ms. */
  duration: 2000,
  /** Rocket reaches the far end of its path (off screen) at this time. */
  rocketEnd: 1650,
  /** The panel starts breaking away from the rocket… */
  settleStart: 720,
  /** …and is fully in place at this time. */
  settleEnd: 1820,
} as const;

export interface Rect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface FlightGeometry {
  w: number;
  h: number;
  /** Final on-screen rectangle of the OTP card. */
  target: Rect;
}

export interface FlightFrame {
  rocket: { x: number; y: number; angle: number; size: number; speed: number };
  /** Where the smoke is emitted (the engine nozzle). */
  nozzle: { x: number; y: number };
  panel: { tx: number; ty: number; scale: number; rotate: number; tiltX: number; tiltY: number; opacity: number; glow: number };
  /** The sign-in card leaving. */
  outgoing: { tx: number; ty: number; scale: number; opacity: number; blur: number };
  /** Left brand column dims while the rocket passes. */
  brandOpacity: number;
  /** Light streak from the panel's leading corner to the rocket. */
  streak: { x1: number; y1: number; x2: number; y2: number; opacity: number };
  smoke: boolean;
  done: boolean;
}

const clamp01 = (x: number) => Math.min(1, Math.max(0, x));
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const range = (t: number, a: number, b: number) => clamp01((t - a) / (b - a));
const easeOutCubic = (t: number) => 1 - (1 - t) ** 3;
const smooth = (t: number) => t * t * (3 - 2 * t);
const smoother = (t: number) => t * t * t * (t * (6 * t - 15) + 10);

/** Quadratic Bézier path of the rocket for a viewport. */
export function rocketPath(w: number, h: number) {
  const p0 = { x: -0.07 * w, y: 1.07 * h };
  const p1 = { x: 0.38 * w, y: 0.62 * h };
  const p2 = { x: 1.16 * w, y: -0.2 * h };
  const at = (u: number) => {
    const a = (1 - u) ** 2, b = 2 * (1 - u) * u, c = u * u;
    return { x: a * p0.x + b * p1.x + c * p2.x, y: a * p0.y + b * p1.y + c * p2.y };
  };
  const tangent = (u: number) => ({
    x: 2 * (1 - u) * (p1.x - p0.x) + 2 * u * (p2.x - p1.x),
    y: 2 * (1 - u) * (p1.y - p0.y) + 2 * u * (p2.y - p1.y),
  });
  return { at, tangent };
}

/** Share of the rocket's flight spent accelerating from rest. */
const LAUNCH = 0.22;

/**
 * Rocket progress along its path (0–1) for a time in ms: accelerates from rest (the launch),
 * then keeps a constant speed off the screen. Position and speed are both continuous.
 */
export function rocketU(time: number) {
  const x = range(time, 0, FLIGHT.rocketEnd);
  const m = 1 / (1 - LAUNCH / 2);
  return x < LAUNCH ? (m * x * x) / (2 * LAUNCH) : m * x - (m * LAUNCH) / 2;
}

export function flightFrame(time: number, g: FlightGeometry): FlightFrame {
  const t = Math.max(0, time);
  const { w, h, target } = g;
  const path = rocketPath(w, h);
  const size = Math.min(Math.max(0.075 * Math.min(w, h * 1.4), 58), 120);

  // Rocket.
  const u = rocketU(t);
  const pos = path.at(u);
  const tan = path.tangent(u);
  const angle = Math.atan2(tan.y, tan.x);
  const dt = 16;
  const pPrev = path.at(rocketU(t - dt));
  const speed = Math.hypot(pos.x - pPrev.x, pos.y - pPrev.y) / dt; // px per ms
  const dir = { x: Math.cos(angle), y: Math.sin(angle) };
  const nozzle = { x: pos.x - dir.x * size * 0.62, y: pos.y - dir.y * size * 0.62 };

  // Panel: rides behind the rocket (lower along the path, slightly below it), then settles.
  // Smootherstep: leaves the rocket gently and lands softly (no jolt at either end).
  const settle = smoother(range(t, FLIGHT.settleStart, FLIGHT.settleEnd));
  const towU = Math.max(0, u - 0.13);
  const tow = path.at(towU);
  const towTan = path.tangent(towU);
  const towAngle = Math.atan2(towTan.y, towTan.x);
  const normal = { x: -Math.sin(towAngle), y: Math.cos(towAngle) }; // points below the path
  const grow = easeOutCubic(range(t, 0, FLIGHT.settleEnd));
  // Carried at up to 80% size (fits narrow screens while tilted); reaches full size as it lands.
  const scale = lerp(lerp(0.5, 0.8, grow), 1, settle);
  // At launch the panel is held further back along the path (down-left), fully off screen,
  // and is pulled up to the rocket over the first moments of the flight.
  const reach = Math.hypot(target.width, target.height) * 0.5 * scale + size;
  const holdBack = reach * (1 - smooth(range(t, 0, 520)));
  const back = { x: Math.cos(towAngle), y: Math.sin(towAngle) };
  const carried = {
    x: tow.x + normal.x * size * 0.9 - back.x * holdBack,
    y: tow.y + normal.y * size * 0.9 - back.y * holdBack,
  };
  const finalC = { x: target.x + target.width / 2, y: target.y + target.height / 2 };
  const c = { x: lerp(carried.x, finalC.x, settle), y: lerp(carried.y, finalC.y, settle) };
  // Leans with the flight direction while carried (≈ −45° path → about −14° lean), then levels.
  const lean = Math.max(-16, Math.min(0, (towAngle * 180) / Math.PI * 0.32));
  const rotate = lerp(lean, 0, settle);
  const tiltY = lerp(26, 0, settle);
  const tiltX = lerp(14, 0, settle);
  const opacity = smooth(range(t, 0, 260));

  // Light streak: from the panel's upper-right corner (where it is "hooked" on) to the nozzle.
  const half = { x: (target.width / 2) * scale, y: (target.height / 2) * scale };
  const r = (rotate * Math.PI) / 180;
  const corner = {
    x: c.x + half.x * Math.cos(r) + half.y * Math.sin(r),
    y: c.y + half.x * Math.sin(r) - half.y * Math.cos(r),
  };
  const streakOpacity = smooth(range(t, 60, 300)) * (1 - smooth(range(t, FLIGHT.settleStart, FLIGHT.settleStart + 650)));

  // Outgoing sign-in card: lifts away and fades with a slight blur.
  const away = smooth(range(t, 120, 760));

  // Brand column dims as the rocket crosses, then returns.
  const brandOpacity = 1 - 0.62 * smooth(range(t, 150, 650)) * (1 - smooth(range(t, 1250, 1950)));

  return {
    rocket: { x: pos.x, y: pos.y, angle, size, speed },
    nozzle,
    panel: {
      tx: c.x - finalC.x,
      ty: c.y - finalC.y,
      scale,
      rotate,
      tiltX,
      tiltY,
      opacity,
      glow: 1 - settle,
    },
    outgoing: { tx: 40 * away, ty: -70 * away, scale: 1 - 0.06 * away, opacity: 1 - away, blur: 6 * away },
    brandOpacity,
    streak: { x1: corner.x, y1: corner.y, x2: nozzle.x, y2: nozzle.y, opacity: streakOpacity },
    smoke: t < FLIGHT.rocketEnd,
    done: t >= FLIGHT.duration,
  };
}
