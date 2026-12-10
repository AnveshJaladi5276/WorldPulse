import { describe, expect, it } from "vitest";
import { SEQ, SEQ_TOTAL, pose } from "./timeline";
import { logoAreaFraction, logoWidthForArea } from "./logoFit";
import { damp } from "./easing";
import { CAMERA, HELIX, cameraDistance, introFit, logoWidthAt } from "./introFit";
import { IntroController, CONTROL } from "./introController";

const LOGO_ASPECT = 1.33384;
const GAP_U = 0.1257;

describe("pose", () => {
  it("starts on the idle spiral", () => {
    const t = pose(0, -1);
    expect(t.stage).toBe("idle");
    expect(t.approach).toBe(0);
    expect(t.zoom).toBe(0);
    expect(t.galleryOpacity).toBe(1);
    expect(t.login).toBe(0);
  });

  it("approach follows scroll and never zooms into the gap before completion", () => {
    let prev = -1;
    for (let p = 0; p <= 1; p += 0.01) {
      const t = pose(p, -1);
      expect(t.approach).toBeGreaterThanOrEqual(prev);
      expect(t.zoom).toBe(0);
      expect(t.login).toBe(0);
      prev = t.approach;
    }
  });

  it("holds on the logo, then dives, then reveals the login", () => {
    expect(pose(1, 0.5).stage).toBe("hold");
    expect(pose(1, 0.5).zoom).toBe(0);
    expect(pose(1, SEQ.hold + 1).stage).toBe("dive");
    expect(pose(1, SEQ.hold + 1).login).toBe(0);
    const end = pose(1, SEQ_TOTAL);
    expect(end.stage).toBe("login");
    expect(end.zoom).toBe(1);
    expect(end.gapAim).toBe(1);
    expect(end.login).toBe(1);
    expect(end.galleryOpacity).toBe(0);
  });

  it("the sequence is smooth: small time steps give small changes", () => {
    let prev = pose(1, 0);
    for (let s = 0; s <= SEQ_TOTAL + 0.5; s += 1 / 120) {
      const t = pose(1, s);
      for (const k of ["zoom", "gapAim", "blur", "galleryOpacity", "logoOpacity", "login"] as const) {
        expect(Math.abs(t[k] - prev[k])).toBeLessThan(0.03);
      }
      prev = t;
    }
  });
});

describe("introFit", () => {
  for (const [name, aspect] of [["16:9", 16 / 9], ["16:10", 1.6], ["4:3", 4 / 3], ["phone", 375 / 812]] as const) {
    it(`${name}: camera ends inside the spiral with the logo at 25% of the screen`, () => {
      const f = introFit(aspect, LOGO_ASPECT, GAP_U);
      expect(f.d0).toBeGreaterThan(HELIX.radius + 5);
      expect(f.dHold).toBeLessThan(HELIX.radius);
      expect(f.dEnd).toBeLessThan(f.dHold);
      const area = logoAreaFraction(f.logoHold, LOGO_ASPECT, CAMERA.fov, aspect, f.dHold);
      if (aspect >= 1) expect(area).toBeCloseTo(0.25, 3);
      else expect(area).toBeLessThanOrEqual(0.2501);
    });

    it(`${name}: the column runs past the top and bottom of the screen`, () => {
      const f = introFit(aspect, LOGO_ASPECT, GAP_U);
      const farVisible = 2 * (f.d0 + HELIX.radius) * Math.tan((CAMERA.fov * Math.PI) / 360);
      expect(f.height * 0.74).toBeGreaterThanOrEqual(farVisible - 1e-9);
      expect(Number.isInteger(f.turns)).toBe(true);
    });

    it(`${name}: the logo's on-screen size grows steadily as the camera flies in`, () => {
      const f = introFit(aspect, LOGO_ASPECT, GAP_U);
      let prev = 0;
      for (let a = 0; a <= 1; a += 0.02) {
        const onScreen = logoWidthAt(f, a) / cameraDistance(f, a, 0);
        expect(onScreen).toBeGreaterThan(prev);
        prev = onScreen;
      }
    });
  }
});

describe("IntroController", () => {
  const run = (c: IntroController, seconds: number) => {
    for (let s = 0; s < seconds; s += 1 / 60) c.update(1 / 60);
  };

  it("eases toward the scrolled amount", () => {
    const c = new IntroController();
    c.push(0.4);
    run(c, 0.3);
    expect(c.p).toBeGreaterThan(0.2);
    expect(c.velocity).toBeGreaterThan(0);
  });

  it("an unfinished scroll relaxes slowly back to the start", () => {
    const c = new IntroController();
    c.push(0.5);
    run(c, CONTROL.idleDelay * 0.9);
    const held = c.p;
    expect(held).toBeGreaterThan(0.4);
    run(c, 1);
    expect(c.p).toBeLessThan(held);
    expect(c.p).toBeGreaterThan(0.05); // slowly, not a snap
    run(c, 10);
    expect(c.p).toBe(0);
    expect(c.complete).toBe(false);
  });

  it("completes at the end and then ignores input", () => {
    const c = new IntroController();
    c.push(1.2);
    run(c, 3);
    expect(c.complete).toBe(true);
    expect(c.sinceComplete).toBeGreaterThan(0);
    c.push(-1);
    run(c, 2);
    expect(c.p).toBe(1);
  });

  it("skip goes straight to the login and reset returns to the spiral", () => {
    const c = new IntroController();
    c.skip();
    expect(pose(c.p, c.sinceComplete).login).toBe(1);
    c.reset();
    expect(pose(c.p, c.complete ? c.sinceComplete : -1).stage).toBe("idle");
  });
});

describe("logo area solver", () => {
  it("covers 25% of a 16:9 screen", () => {
    const w = logoWidthForArea({ fovDeg: 46, viewportAspect: 16 / 9, distance: 20, logoAspect: LOGO_ASPECT, areaFraction: 0.25 });
    expect(logoAreaFraction(w, LOGO_ASPECT, 46, 16 / 9, 20)).toBeCloseTo(0.25, 6);
  });
});

describe("damp", () => {
  it("is frame-rate independent", () => {
    let a = 0, b = 0;
    for (let i = 0; i < 60; i++) a = damp(a, 1, 5, 1 / 60);
    for (let i = 0; i < 144; i++) b = damp(b, 1, 5, 1 / 144);
    expect(a).toBeCloseTo(b, 6);
  });
});
