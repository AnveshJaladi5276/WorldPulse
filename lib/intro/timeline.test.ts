import { describe, expect, it } from "vitest";
import { STAGES, stageAt, timeline } from "./timeline";
import { logoAreaFraction, logoWidthForArea } from "./logoFit";
import { damp } from "./easing";

const samples = Array.from({ length: 1001 }, (_, i) => i / 1000);

describe("timeline", () => {
  it("starts at the opening composition", () => {
    const s = timeline(0);
    expect(s.galleryLift).toBe(0);
    expect(s.galleryOpacity).toBe(1);
    expect(s.logoGrow).toBe(0);
    expect(s.zoom).toBe(0);
    expect(s.login).toBe(0);
  });

  it("at the logo-focus milestone the gallery is gone and the logo has fully grown", () => {
    const s = timeline(STAGES.focus[0]);
    expect(s.galleryOpacity).toBe(0);
    expect(s.galleryLift).toBeCloseTo(1, 6);
    expect(s.logoGrow).toBeCloseTo(1, 6);
    expect(s.zoom).toBe(0); // zoom has not started yet
  });

  it("ends with the camera in the gap and the login fully revealed", () => {
    const s = timeline(1);
    expect(s.zoom).toBeCloseTo(1, 6);
    expect(s.gapAim).toBeCloseTo(1, 6);
    expect(s.login).toBeCloseTo(1, 6);
  });

  it("does not reveal the login before the zoom completes", () => {
    for (const p of samples) if (p < STAGES.login[0]) expect(timeline(p).login).toBe(0);
  });

  it("every channel moves monotonically with progress (so reversing scroll reverses exactly)", () => {
    const keys = ["galleryLift", "galleryTurn", "logoGrow", "zoom", "gapAim", "blur", "login"] as const;
    for (const k of keys) {
      for (let i = 1; i < samples.length; i++) {
        expect(timeline(samples[i])[k]).toBeGreaterThanOrEqual(timeline(samples[i - 1])[k] - 1e-12);
      }
    }
  });

  it("has no jumps: small progress steps give small changes", () => {
    for (let i = 1; i < samples.length; i++) {
      const a = timeline(samples[i - 1]), b = timeline(samples[i]);
      expect(Math.abs(b.zoom - a.zoom)).toBeLessThan(0.02);
      expect(Math.abs(b.logoGrow - a.logoGrow)).toBeLessThan(0.02);
      expect(Math.abs(b.galleryLift - a.galleryLift)).toBeLessThan(0.02);
    }
  });

  it("names the stages in order", () => {
    expect(stageAt(0)).toBe("opening");
    expect(stageAt(0.2)).toBe("ascend");
    expect(stageAt(0.4)).toBe("focus");
    expect(stageAt(0.6)).toBe("zoom");
    expect(stageAt(0.88)).toBe("enter");
    expect(stageAt(1)).toBe("login");
  });
});

describe("logo 25% milestone", () => {
  const logoAspect = 1.3338;
  it.each([
    ["desktop 16:9", 16 / 9],
    ["laptop 16:10", 16 / 10],
    ["tablet 4:3", 4 / 3],
  ])("covers 25%% of the screen on %s", (_, aspect) => {
    const w = logoWidthForArea({ fovDeg: 46, viewportAspect: aspect, distance: 21.7, logoAspect, areaFraction: 0.25 });
    expect(logoAreaFraction(w, logoAspect, 46, aspect, 21.7)).toBeCloseTo(0.25, 6);
  });

  it("is capped by screen width on a tall phone", () => {
    const aspect = 390 / 844;
    const w = logoWidthForArea({ fovDeg: 46, viewportAspect: aspect, distance: 21.7, logoAspect, areaFraction: 0.25, maxWidthFraction: 0.84 });
    const screenW = 2 * 21.7 * Math.tan((46 * Math.PI) / 360) * aspect;
    expect(w).toBeLessThanOrEqual(screenW * 0.84 + 1e-9);
  });
});

describe("damp", () => {
  it("is frame-rate independent", () => {
    let a = 0, b = 0;
    for (let i = 0; i < 60; i++) a = damp(a, 1, 8, 1 / 60);
    for (let i = 0; i < 120; i++) b = damp(b, 1, 8, 1 / 120);
    expect(a).toBeCloseTo(b, 6);
  });
});
