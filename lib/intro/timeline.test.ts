import { describe, expect, it } from "vitest";
import { PHASES, pose } from "./timeline";
import { logoAreaFraction, logoWidthForArea } from "./logoFit";
import { damp } from "./easing";
import { CAMERA, HELIX, cameraDistance, introFit, logoWidthAt } from "./introFit";
import { IntroController, CONTROL } from "./introController";

const LOGO_ASPECT = 1.33384;
const GAP_U = 0.1257;

describe("pose (everything follows the scroll)", () => {
  it("starts on the idle spiral", () => {
    const t = pose(0);
    expect(t.stage).toBe("idle");
    expect(t.approach).toBe(0);
    expect(t.zoom).toBe(0);
    expect(t.galleryOpacity).toBe(1);
    expect(t.login).toBe(0);
  });

  it("flies in, holds on the logo, dives, then reveals the login — in that order", () => {
    expect(pose(0.3).stage).toBe("approach");
    expect(pose(0.3).zoom).toBe(0);
    const hold0 = pose(PHASES.hold[0]);
    const hold1 = pose(PHASES.hold[1]);
    expect(hold0.approach).toBe(1);
    expect(hold1.zoom).toBe(0);
    expect(pose(0.5).stage).toBe("hold");
    expect(pose(0.7).stage).toBe("dive");
    expect(pose(0.7).login).toBe(0);
    const end = pose(1);
    expect(end.stage).toBe("login");
    expect(end.zoom).toBe(1);
    expect(end.entry).toBe(1);
    expect(end.glide).toBe(1);
    expect(end.flood).toBe(1);
    expect(end.login).toBe(1);
    expect(end.galleryOpacity).toBe(0);
  });

  it("every channel is monotonic in progress, so scrolling back reverses exactly", () => {
    let prev = pose(0);
    for (let p = 0.001; p <= 1; p += 0.001) {
      const t = pose(p);
      for (const k of ["approach", "zoom", "entry", "glide", "glow", "flood", "blur", "login"] as const) expect(t[k]).toBeGreaterThanOrEqual(prev[k] - 1e-12);
      for (const k of ["galleryOpacity", "logoOpacity"] as const) expect(t[k]).toBeLessThanOrEqual(prev[k] + 1e-12);
      prev = t;
    }
  });

  it("lines up with the channel before the logo has grown much, and lights the gap from the hold", () => {
    const hold = pose(0.55);
    expect(hold.glow).toBeGreaterThan(0.15);
    expect(hold.glide).toBe(0);
    expect(pose(0.4).glow).toBe(0);
    // Entry is finished while the dive has covered under a fifth of its zoom.
    const lined = pose(0.66);
    expect(lined.entry).toBe(1);
    expect(lined.zoom).toBeLessThan(0.2);
    // The light washes the screen fully while the login has only just begun to fade in over it.
    expect(pose(0.9).flood).toBe(1);
    expect(pose(0.9).login).toBeLessThan(0.25);
  });

  it("has no jumps: small scroll steps give small changes", () => {
    let prev = pose(0);
    for (let p = 0; p <= 1; p += 0.001) {
      const t = pose(p);
      for (const k of ["approach", "zoom", "entry", "glide", "glow", "flood", "blur", "galleryOpacity", "logoOpacity", "login"] as const) {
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
    c.push(-0.4);
    run(c, 0.3);
    expect(c.p).toBeGreaterThan(0.2);
    expect(c.velocity).toBeGreaterThan(0);
  });

  it("an unfinished scroll relaxes slowly back to the start", () => {
    const c = new IntroController();
    c.push(-0.5);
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

  it("completes at the end; further scrolling either way stays on the login", () => {
    const c = new IntroController();
    c.push(-1.2);
    run(c, 3);
    expect(c.complete).toBe(true);
    expect(c.p).toBe(1);
    c.push(0.5);
    c.push(-0.5);
    run(c, 3);
    expect(c.complete).toBe(true);
    expect(c.p).toBe(1);
  });

  it("scrolling down does nothing; scrolling up moves forward with its direction tracked", () => {
    const down = new IntroController();
    const up = new IntroController();
    for (let i = 0; i < 10; i++) {
      down.push(0.02);
      up.push(-0.02);
      down.update(1 / 60);
      up.update(1 / 60);
    }
    expect(down.target).toBe(0);
    expect(down.p).toBe(0);
    expect(down.scrollRate).toBe(0);
    expect(up.p).toBeGreaterThan(0);
    expect(up.scrollRate).toBeLessThan(0);
  });

  it("scrolling up all the way completes the intro", () => {
    const c = new IntroController();
    c.push(-1.2);
    run(c, 3);
    expect(c.complete).toBe(true);
  });

  it("skip goes straight to the login and reset returns to the spiral", () => {
    const c = new IntroController();
    c.skip();
    expect(pose(c.p).login).toBe(1);
    c.reset();
    expect(pose(c.p).stage).toBe("idle");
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
