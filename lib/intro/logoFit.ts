/**
 * Camera/framing maths for the logo. Pure functions so the 25% milestone is testable.
 */

/** Visible height and width (world units) of a perspective camera's frustum at `distance`. */
export function frustumSize(fovDeg: number, viewportAspect: number, distance: number) {
  const h = 2 * distance * Math.tan((fovDeg * Math.PI) / 360);
  return { width: h * viewportAspect, height: h };
}

/**
 * Logo width (world units) whose bounding box covers `areaFraction` of the screen when the logo
 * faces the camera at `distance`. Capped so it never exceeds `maxWidthFraction` of the screen
 * width (relevant on tall phone screens).
 */
export function logoWidthForArea(opts: {
  fovDeg: number;
  viewportAspect: number;
  distance: number;
  logoAspect: number;
  areaFraction: number;
  maxWidthFraction?: number;
}): number {
  const { width, height } = frustumSize(opts.fovDeg, opts.viewportAspect, opts.distance);
  // logoW * (logoW / logoAspect) = areaFraction * width * height
  const w = Math.sqrt(opts.areaFraction * width * height * opts.logoAspect);
  return Math.min(w, width * (opts.maxWidthFraction ?? 0.88));
}

/** Fraction of the screen area covered by a camera-facing logo of the given width. */
export function logoAreaFraction(logoWidth: number, logoAspect: number, fovDeg: number, viewportAspect: number, distance: number) {
  const { width, height } = frustumSize(fovDeg, viewportAspect, distance);
  return (logoWidth * (logoWidth / logoAspect)) / (width * height);
}

/**
 * Camera distance at which an object of `worldSize` spans `screenFraction` of the smaller screen
 * dimension.
 */
export function distanceForSpan(worldSize: number, screenFraction: number, fovDeg: number, viewportAspect: number) {
  const minAspect = Math.min(viewportAspect, 1);
  return worldSize / screenFraction / (2 * Math.tan((fovDeg * Math.PI) / 360) * minAspect);
}
