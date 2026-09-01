import { describe, expect, it } from "vitest";
import {
  NO_FLIP,
  boxToPixels,
  clampBox,
  displayBoxToSource,
  displaySize,
  editedSize,
  isWholeBox,
  normalizeTilt,
  normalizeTurn,
  sourceBoxToDisplay,
  tiltedBounds,
  type Box,
  type Flip,
} from "./geometry";

const FLIP_H: Flip = { horizontal: true, vertical: false };
const FLIP_V: Flip = { horizontal: false, vertical: true };

function round(box: Box): Box {
  const to = (value: number) => Math.round(value * 1e6) / 1e6;
  return { x: to(box.x), y: to(box.y), width: to(box.width), height: to(box.height) };
}

describe("normalizeTurn", () => {
  it("snaps to quarter turns", () => {
    expect(normalizeTurn(0)).toBe(0);
    expect(normalizeTurn(90)).toBe(90);
    expect(normalizeTurn(-90)).toBe(270);
    expect(normalizeTurn(450)).toBe(90);
    expect(normalizeTurn(-450)).toBe(270);
    expect(normalizeTurn(44)).toBe(0);
    expect(normalizeTurn(46)).toBe(90);
  });
});

describe("normalizeTilt", () => {
  it("wraps into (-180, 180] and never reports minus zero", () => {
    expect(normalizeTilt(370)).toBe(10);
    expect(normalizeTilt(-190)).toBe(170);
    expect(normalizeTilt(180)).toBe(180);
    expect(normalizeTilt(360)).toBe(0);
    expect(Object.is(normalizeTilt(-360), 0)).toBe(true);
    expect(normalizeTilt(Number.NaN)).toBe(0);
  });
});

describe("displaySize", () => {
  it("swaps the axes on a quarter turn only", () => {
    const size = { width: 400, height: 300 };
    expect(displaySize(size, 0)).toEqual({ width: 400, height: 300 });
    expect(displaySize(size, 90)).toEqual({ width: 300, height: 400 });
    expect(displaySize(size, 180)).toEqual({ width: 400, height: 300 });
    expect(displaySize(size, 270)).toEqual({ width: 300, height: 400 });
  });
});

describe("display and source boxes", () => {
  const box: Box = { x: 0.1, y: 0.2, width: 0.3, height: 0.4 };

  it("leaves an untouched image alone", () => {
    expect(round(displayBoxToSource(box, 0, NO_FLIP))).toEqual(box);
  });

  it("round-trips through every turn and flip", () => {
    for (const turn of [0, 90, 180, 270]) {
      for (const flip of [NO_FLIP, FLIP_H, FLIP_V, { horizontal: true, vertical: true }]) {
        const back = sourceBoxToDisplay(displayBoxToSource(box, turn, flip), turn, flip);
        expect(round(back)).toEqual(box);
      }
    }
  });

  it("puts a top-left drag on the source's bottom-left after one turn right", () => {
    // Turning clockwise carries the source's bottom-left corner up to the top
    // left of the screen, so that is the corner a drag there actually keeps.
    const corner: Box = { x: 0, y: 0, width: 0.25, height: 0.25 };
    expect(round(displayBoxToSource(corner, 90, NO_FLIP))).toEqual({
      x: 0,
      y: 0.75,
      width: 0.25,
      height: 0.25,
    });
  });

  it("mirrors a left-hand drag onto the right when flipped", () => {
    const left: Box = { x: 0, y: 0.25, width: 0.2, height: 0.5 };
    expect(round(displayBoxToSource(left, 0, FLIP_H))).toEqual({
      x: 0.8,
      y: 0.25,
      width: 0.2,
      height: 0.5,
    });
  });

  it("keeps a crop where it was when the image is turned afterwards", () => {
    const source = displayBoxToSource({ x: 0, y: 0, width: 0.5, height: 1 }, 0, NO_FLIP);
    // The stored box does not move; only where it shows up does.
    expect(round(sourceBoxToDisplay(source, 90, NO_FLIP))).toEqual({
      x: 0,
      y: 0,
      width: 1,
      height: 0.5,
    });
  });
});

describe("clampBox", () => {
  it("trims to what is actually on the image", () => {
    expect(clampBox({ x: -0.2, y: 0.5, width: 0.5, height: 0.9 })).toEqual({
      x: 0,
      y: 0.5,
      width: 0.3,
      height: 0.5,
    });
  });
});

describe("isWholeBox", () => {
  it("treats a full-bleed drag as no crop at all", () => {
    expect(isWholeBox({ x: 0, y: 0, width: 1, height: 1 })).toBe(true);
    expect(isWholeBox({ x: 0.0001, y: 0, width: 0.9999, height: 1 })).toBe(true);
    expect(isWholeBox({ x: 0.02, y: 0, width: 0.98, height: 1 })).toBe(false);
  });
});

describe("boxToPixels", () => {
  it("never rounds an edge away to nothing", () => {
    expect(boxToPixels({ x: 0.5, y: 0, width: 0.25, height: 1 }, { width: 800, height: 600 }))
      .toEqual({ x: 400, y: 0, width: 200, height: 600 });
    expect(boxToPixels({ x: 0, y: 0, width: 0.0001, height: 1 }, { width: 100, height: 100 }).width)
      .toBe(1);
  });
});

describe("tiltedBounds", () => {
  it("grows to hold the corners", () => {
    expect(tiltedBounds({ width: 100, height: 100 }, 0)).toEqual({ width: 100, height: 100 });
    expect(tiltedBounds({ width: 100, height: 100 }, 90)).toEqual({ width: 100, height: 100 });
    expect(tiltedBounds({ width: 100, height: 100 }, 45)).toEqual({ width: 141, height: 141 });
    expect(tiltedBounds({ width: 200, height: 100 }, -45)).toEqual({ width: 212, height: 212 });
  });
});

describe("editedSize", () => {
  const source = { width: 1600, height: 1200 };

  it("is the source itself when nothing was done", () => {
    expect(editedSize(source, null, 0, 0)).toEqual(source);
  });

  it("crops before it turns", () => {
    const half: Box = { x: 0, y: 0, width: 0.5, height: 1 };
    expect(editedSize(source, half, 0, 0)).toEqual({ width: 800, height: 1200 });
    expect(editedSize(source, half, 90, 0)).toEqual({ width: 1200, height: 800 });
  });

  it("tilts last, so the crop keeps its shape", () => {
    expect(editedSize({ width: 100, height: 100 }, null, 90, 45)).toEqual({
      width: 141,
      height: 141,
    });
  });
});
