/**
 * How the dashboard frames Earth. Shared with the arrival journey, whose last frames must match the
 * dashboard globe exactly (same lens, sun, tilt and place on screen) so there is no cut.
 */
import { fitDistance } from "./spin";

export const FOV = 35;
export const TILT = (23.44 * Math.PI) / 180; // Earth's axial tilt
export const START_LONGITUDE = 3.75; // initial turn: Africa, Europe and India facing the viewer
/** Direction to the Sun (world = camera frame at rest): from the left, a little above and in front. */
export const SUN_DIR: [number, number, number] = (() => {
  const v = [-0.86, 0.3, 0.42];
  const l = Math.hypot(v[0], v[1], v[2]);
  return [v[0] / l, v[1] / l, v[2] / l] as [number, number, number];
})();
export const ATMOSPHERE_RADIUS = 1.13;
/** Vertical place of the globe's centre on the dashboard (fraction of the viewport height). */
export const GLOBE_CENTER_Y = 0.62;

/** Camera distance at which the globe fills the screen as on the dashboard. */
export const restDistance = (aspect: number) => fitDistance(FOV, aspect, aspect >= 1 ? 0.84 : 0.94);
