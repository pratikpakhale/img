import { describe, expect, it } from "vitest";
import { NO_FLIP } from "./geometry";
import {
  EMPTY_SELECTION,
  clearCrop,
  clearCutout,
  cropImages,
  flipImages,
  moveImage,
  newImage,
  pruneSelection,
  removeImages,
  resetImages,
  restoreImages,
  selectAll,
  selectImage,
  tiltImages,
  turnImages,
  type Selection,
} from "./images";
import type { Cutout, Image } from "./types";

const grid = (count: number) =>
  Array.from({ length: count }, (_, index) => newImage(`i${index + 1}`, `s${index + 1}`));

const ids = (...values: string[]) => new Set(values);
const selection = (anchor: string | null, ...values: string[]): Selection => ({
  ids: ids(...values),
  anchor,
});
const find = (images: Image[], id: string) => images.find((image) => image.id === id)!;

describe("selectImage", () => {
  const images = grid(5);

  it("takes one, and lets go of the same one", () => {
    const picked = selectImage(images, EMPTY_SELECTION, "i2", false);
    expect([...picked.ids]).toEqual(["i2"]);
    expect(selectImage(images, picked, "i2", false)).toEqual(EMPTY_SELECTION);
  });

  it("replaces the selection on a plain click", () => {
    expect([...selectImage(images, selection("i1", "i1", "i2"), "i4", false).ids]).toEqual(["i4"]);
  });

  it("reaches from the last one clicked, in either direction", () => {
    expect([...selectImage(images, selection("i2", "i2"), "i4", true).ids]).toEqual([
      "i2",
      "i3",
      "i4",
    ]);
    expect([...selectImage(images, selection("i4", "i4"), "i2", true).ids]).toEqual([
      "i2",
      "i3",
      "i4",
    ]);
  });

  it("keeps the anchor where it was, so the reach can be redrawn", () => {
    const reached = selectImage(images, selection("i2", "i2"), "i4", true);
    expect(reached.anchor).toBe("i2");
    expect([...selectImage(images, reached, "i3", true).ids]).toEqual(["i2", "i3"]);
  });

  it("falls back to a plain click when there is nothing to reach from", () => {
    expect([...selectImage(images, EMPTY_SELECTION, "i3", true).ids]).toEqual(["i3"]);
  });
});

describe("selectAll and pruneSelection", () => {
  it("takes everything, and forgets what has gone", () => {
    const images = grid(3);
    expect(selectAll(images).ids.size).toBe(3);
    const pruned = pruneSelection(selectAll(images), images.slice(0, 1));
    expect([...pruned.ids]).toEqual(["i1"]);
  });

  it("hands the same selection back when nothing was lost", () => {
    const images = grid(3);
    const all = selectAll(images);
    expect(pruneSelection(all, images)).toBe(all);
  });

  it("drops an anchor that is no longer in the grid", () => {
    const images = grid(3);
    expect(pruneSelection(selection("i3", "i1", "i3"), images.slice(0, 2)).anchor).toBeNull();
  });
});

describe("removeImages and restoreImages", () => {
  it("puts an undone removal back where it was, not on the end", () => {
    const images = grid(4);
    const { images: left, removed } = removeImages(images, ids("i2", "i3"));
    expect(left.map((image) => image.id)).toEqual(["i1", "i4"]);
    expect(restoreImages(left, removed).map((image) => image.id)).toEqual([
      "i1",
      "i2",
      "i3",
      "i4",
    ]);
  });

  it("hands the same list back when nothing matched", () => {
    const images = grid(2);
    expect(removeImages(images, ids("nope")).images).toBe(images);
  });
});

describe("moveImage", () => {
  it("drops the dragged image where it was let go", () => {
    const images = grid(4);
    expect(moveImage(images, "i1", "i3").map((image) => image.id)).toEqual([
      "i2",
      "i3",
      "i1",
      "i4",
    ]);
    expect(moveImage(images, "i4", "i1").map((image) => image.id)).toEqual([
      "i4",
      "i1",
      "i2",
      "i3",
    ]);
  });

  it("does nothing for a drag that went nowhere", () => {
    const images = grid(3);
    expect(moveImage(images, "i2", "i2")).toBe(images);
    expect(moveImage(images, "i2", "gone")).toBe(images);
  });
});

describe("turnImages", () => {
  it("adds up and wraps round", () => {
    let images = grid(2);
    images = turnImages(images, ids("i1"), 90);
    images = turnImages(images, ids("i1"), 90);
    expect(find(images, "i1").turn).toBe(180);
    expect(find(images, "i2").turn).toBe(0);

    images = turnImages(images, ids("i1"), 270);
    expect(find(images, "i1").turn).toBe(90);
    expect(turnImages(images, ids("i1"), -90)[0].turn).toBe(0);
  });

  it("is not a change when nothing was asked for", () => {
    const images = grid(2);
    expect(turnImages(images, ids("i1"), 360)).toBe(images);
  });
});

describe("flipImages", () => {
  it("mirrors the axis the user pointed at", () => {
    const flipped = flipImages(grid(1), ids("i1"), "horizontal");
    expect(flipped[0].flip).toEqual({ horizontal: true, vertical: false });
  });

  it("takes the other axis on a quarter-turned image, because that is what shows", () => {
    // Pixels are flipped before the image is turned, so a mirror of what is on
    // screen is the other axis underneath.
    const turned = turnImages(grid(1), ids("i1"), 90);
    expect(flipImages(turned, ids("i1"), "horizontal")[0].flip).toEqual({
      horizontal: false,
      vertical: true,
    });
    const half = turnImages(grid(1), ids("i1"), 180);
    expect(flipImages(half, ids("i1"), "horizontal")[0].flip).toEqual({
      horizontal: true,
      vertical: false,
    });
  });

  it("undoes itself", () => {
    const once = flipImages(grid(1), ids("i1"), "vertical");
    expect(flipImages(once, ids("i1"), "vertical")[0].flip).toEqual(NO_FLIP);
  });

  it("reverses a tilt, because a mirror reverses which way it leans", () => {
    const tilted = tiltImages(grid(1), ids("i1"), 7);
    expect(flipImages(tilted, ids("i1"), "horizontal")[0].tilt).toBe(-7);
  });
});

describe("tiltImages", () => {
  it("sets an angle rather than adding one", () => {
    let images = tiltImages(grid(1), ids("i1"), 12);
    images = tiltImages(images, ids("i1"), 3);
    expect(images[0].tilt).toBe(3);
  });

  it("is not a change when the angle is already that", () => {
    const images = tiltImages(grid(1), ids("i1"), 5);
    expect(tiltImages(images, ids("i1"), 5)).toBe(images);
  });
});

describe("cropImages", () => {
  it("stores what was drawn, in the image's own space", () => {
    const cropped = cropImages(grid(1), ids("i1"), { x: 0, y: 0, width: 0.5, height: 1 });
    expect(cropped[0].crop).toEqual({ x: 0, y: 0, width: 0.5, height: 1 });
  });

  it("maps the drawn rectangle through the turn it was drawn over", () => {
    const turned = turnImages(grid(1), ids("i1"), 90);
    // The left half of a screen showing a clockwise-turned image is the bottom
    // half of the image itself.
    expect(cropImages(turned, ids("i1"), { x: 0, y: 0, width: 0.5, height: 1 })[0].crop).toEqual({
      x: 0,
      y: 0.5,
      width: 1,
      height: 0.5,
    });
  });

  it("treats a full-bleed drag as no crop at all", () => {
    const cropped = cropImages(grid(1), ids("i1"), { x: 0, y: 0, width: 1, height: 1 });
    expect(cropped[0].crop).toBeNull();
  });

  it("keeps only the part of the drag that landed on the image", () => {
    const cropped = cropImages(grid(1), ids("i1"), {
      x: -0.5,
      y: 0.25,
      width: 1,
      height: 0.5,
    });
    expect(cropped[0].crop).toEqual({ x: 0, y: 0.25, width: 0.5, height: 0.5 });
  });

  it("ignores a drag with no area", () => {
    const images = grid(1);
    expect(cropImages(images, ids("i1"), { x: 0.5, y: 0.5, width: 0, height: 0.2 })).toBe(images);
  });
});

describe("clearCrop, clearCutout and resetImages", () => {
  const cutout: Cutout = { blob: null as unknown as Blob, width: 10, height: 10 };

  it("puts an image back to how it arrived without removing it", () => {
    let images = turnImages(grid(1), ids("i1"), 90);
    images = flipImages(images, ids("i1"), "horizontal");
    images = tiltImages(images, ids("i1"), 4);
    images = cropImages(images, ids("i1"), { x: 0, y: 0, width: 0.5, height: 0.5 });

    const reset = resetImages(images, ids("i1"))[0];
    expect(reset).toMatchObject({ turn: 0, tilt: 0, crop: null, flip: NO_FLIP });
  });

  it("leaves the cutout alone, which is not something a reset should throw away", () => {
    const withCutout = [{ ...newImage("i1", "s1"), cutout }];
    expect(resetImages(withCutout, ids("i1"))[0].cutout).toBe(cutout);
    expect(clearCutout(withCutout, ids("i1"))[0].cutout).toBeNull();
  });

  it("is not a change when there was nothing to clear", () => {
    const images = grid(2);
    expect(clearCrop(images, ids("i1"))).toBe(images);
    expect(clearCutout(images, ids("i1"))).toBe(images);
    expect(resetImages(images, ids("i1"))).toBe(images);
  });
});
