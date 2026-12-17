/**
 * A point inside each country (roughly its middle; for the EU, Brussels; for the Soviet Union,
 * Moscow), in degrees. Used to turn Earth to the country of a search result and pin it.
 */
export const COUNTRY_POINTS: Record<string, readonly [lat: number, lon: number]> = {
  IN: [22.5, 79], CN: [35, 103], JP: [36.5, 138.5], TH: [15.5, 101], PK: [30, 70], IQ: [33, 43.7],
  TN: [34, 9.5], ZA: [-29, 25], CD: [-2.9, 23.6], NG: [9.1, 8.7], EG: [26.6, 30], LR: [6.4, -9.4],
  SL: [8.5, -11.8], GN: [10.4, -10.9], DE: [51.2, 10.4], FR: [46.6, 2.4], NL: [52.2, 5.5],
  CH: [46.8, 8.2], GB: [53.5, -1.8], UA: [49, 31.4], RU: [60, 90], EU: [50.85, 4.35],
  US: [39.5, -98.4], HT: [19, -72.7], CA: [56.5, -106], BR: [-10.5, -52], AR: [-35, -65],
  CL: [-33.5, -70.7], AU: [-25.3, 134], NZ: [-41.5, 172.5], ID: [-2.5, 118], LK: [7.8, 80.7],
  NP: [28.3, 84], MX: [23.6, -102.5], PA: [8.5, -80], SU: [55.75, 37.6],
};

export const countryPoint = (code: string) => COUNTRY_POINTS[code] ?? null;

/**
 * Unit vector of a latitude/longitude on the globe mesh, before Earth's spin and tilt
 * (matches three.js SphereGeometry's UV layout with an equirectangular map: u = 0 at 180° W).
 */
export function surfaceVector(lat: number, lon: number): [number, number, number] {
  const phi = ((lon + 180) * Math.PI) / 180;
  const la = (lat * Math.PI) / 180;
  return [-Math.cos(phi) * Math.cos(la), Math.sin(la), Math.sin(phi) * Math.cos(la)];
}

/**
 * The spin angle (about the globe's own axis) that turns surface point `p` as close as possible
 * to direction `q`, where `q` is already in the globe's axis frame (tilt removed).
 */
export function facingAngle(p: readonly number[], q: readonly number[]): number {
  return Math.atan2(p[2] * q[0] - p[0] * q[2], p[0] * q[0] + p[2] * q[2]);
}
