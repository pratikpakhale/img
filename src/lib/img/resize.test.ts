import { describe, expect, it } from "vitest";
import {
  DEFAULT_RESIZE,
  isPassthrough,
  pairedEdge,
  targetSize,
  type ResizeSpec,
} from "./resize";

const spec = (patch: Partial<ResizeSpec>): ResizeSpec => ({ ...DEFAULT_RESIZE, ...patch });

const LANDSCAPE = { width: 4000, height: 3000 };
const PORTRAIT = { width: 1080, height: 1920 };

describe("targetSize", () => {
  it("leaves the image alone by default", () => {
    expect(targetSize(LANDSCAPE, DEFAULT_RESIZE)).toEqual(LANDSCAPE);
  });

  describe("by percentage", () => {
    it("scales both edges", () => {
      expect(targetSize(LANDSCAPE, spec({ mode: "percent", percent: 25 }))).toEqual({
        width: 1000,
        height: 750,
      });
    });

    it("will not grow the image unless asked", () => {
      expect(targetSize(LANDSCAPE, spec({ mode: "percent", percent: 200 }))).toEqual(LANDSCAPE);
      expect(
        targetSize(LANDSCAPE, spec({ mode: "percent", percent: 200, upscale: true })),
      ).toEqual({ width: 8000, height: 6000 });
    });
  });

  describe("by longest edge", () => {
    it("measures the long edge whichever way up the image is", () => {
      expect(targetSize(LANDSCAPE, spec({ mode: "longest", longest: 800 }))).toEqual({
        width: 800,
        height: 600,
      });
      expect(targetSize(PORTRAIT, spec({ mode: "longest", longest: 960 }))).toEqual({
        width: 540,
        height: 960,
      });
    });

    it("leaves an already-smaller image at its own size", () => {
      expect(targetSize({ width: 400, height: 300 }, spec({ mode: "longest", longest: 2000 })))
        .toEqual({ width: 400, height: 300 });
    });
  });

  describe("by pixels", () => {
    it("keeps the ratio from whichever edge was given", () => {
      expect(targetSize(LANDSCAPE, spec({ mode: "pixels", width: 1000 }))).toEqual({
        width: 1000,
        height: 750,
      });
      expect(targetSize(LANDSCAPE, spec({ mode: "pixels", height: 600 }))).toEqual({
        width: 800,
        height: 600,
      });
    });

    it("fits inside both edges when the ratio is locked", () => {
      // 1000x1000 would stretch a 4:3 image, so it is fitted into the box.
      expect(targetSize(LANDSCAPE, spec({ mode: "pixels", width: 1000, height: 1000 }))).toEqual({
        width: 1000,
        height: 750,
      });
      expect(targetSize(LANDSCAPE, spec({ mode: "pixels", width: 1000, height: 500 }))).toEqual({
        width: 667,
        height: 500,
      });
    });

    it("takes both edges exactly when the ratio is unlocked", () => {
      expect(
        targetSize(LANDSCAPE, spec({ mode: "pixels", width: 1000, height: 1000, lock: false })),
      ).toEqual({ width: 1000, height: 1000 });
    });

    it("fills in the other edge from the source when unlocked and given one", () => {
      expect(targetSize(LANDSCAPE, spec({ mode: "pixels", width: 500, lock: false }))).toEqual({
        width: 500,
        height: 3000,
      });
    });

    it("is a no-op when neither edge was filled in", () => {
      expect(targetSize(LANDSCAPE, spec({ mode: "pixels" }))).toEqual(LANDSCAPE);
    });

    it("caps at the source size rather than upscaling", () => {
      expect(targetSize({ width: 600, height: 400 }, spec({ mode: "pixels", width: 2000 })))
        .toEqual({ width: 600, height: 400 });
      expect(
        targetSize({ width: 600, height: 400 }, spec({ mode: "pixels", width: 2000, upscale: true })),
      ).toEqual({ width: 2000, height: 1333 });
    });
  });

  it("never returns a zero or fractional edge", () => {
    const tiny = targetSize({ width: 3, height: 1000 }, spec({ mode: "percent", percent: 1 }));
    expect(tiny.width).toBeGreaterThanOrEqual(1);
    expect(Number.isInteger(tiny.width)).toBe(true);
    expect(Number.isInteger(tiny.height)).toBe(true);
  });

  it("refuses to build a canvas no browser will allocate", () => {
    const huge = targetSize(LANDSCAPE, spec({ mode: "percent", percent: 100000, upscale: true }));
    expect(huge.width).toBeLessThanOrEqual(16384);
    expect(huge.height).toBeLessThanOrEqual(16384);
  });
});

describe("isPassthrough", () => {
  it("knows when the spec asks for nothing", () => {
    expect(isPassthrough(DEFAULT_RESIZE)).toBe(true);
    expect(isPassthrough(spec({ mode: "percent", percent: 100 }))).toBe(true);
    expect(isPassthrough(spec({ mode: "percent", percent: 99 }))).toBe(false);
    expect(isPassthrough(spec({ mode: "pixels" }))).toBe(true);
    expect(isPassthrough(spec({ mode: "pixels", width: 100 }))).toBe(false);
    expect(isPassthrough(spec({ mode: "longest" }))).toBe(false);
  });
});

describe("pairedEdge", () => {
  it("fills in the edge the user is not typing in", () => {
    expect(pairedEdge(LANDSCAPE, "width", 1000)).toBe(750);
    expect(pairedEdge(LANDSCAPE, "height", 750)).toBe(1000);
  });
});
