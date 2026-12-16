/**
 * Link between the sign-in arrival journey and the dashboard globe. While the journey runs it sets
 * how far away the globe's camera is (a multiple of its resting distance); the globe reports when
 * it is on screen and how far it has spun, so the journey's Earth can match it before handing over.
 */
let factor: number | null = null;
let ready = false;
let angle: number | null = null;

export const globeLink = {
  setFactor(v: number | null) {
    factor = v;
  },
  factor: () => factor,
  setReady(v: boolean) {
    ready = v;
  },
  ready: () => ready,
  setAngle(v: number | null) {
    angle = v;
  },
  angle: () => angle,
};
