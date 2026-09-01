import { describe, expect, it } from "vitest";
import { NO_FLIP } from "./geometry";
import {
  DEFAULT_OUTPUT,
  DEFAULT_WATERMARK,
  baseNameFor,
  canHandBack,
  codecFor,
  codecOf,
  defaultsFor,
  hasWork,
  labelFor,
  planOutputs,
  presentSources,
  sourceLabel,
  usableWatermark,
  type OutputConfig,
} from "./plan";
import type { Image, Source } from "./types";

function source(id: string, name: string, type = "image/jpeg"): Source {
  return {
    id,
    name,
    type,
    bytes: 1000,
    width: 100,
    height: 100,
    blob: null as unknown as Blob,
    exif: null,
  };
}

function image(id: string, sourceId: string): Image {
  return { id, sourceId, turn: 0, tilt: 0, flip: NO_FLIP, crop: null, cutout: null };
}

const config = (patch: Partial<OutputConfig> = {}): OutputConfig => ({
  ...DEFAULT_OUTPUT,
  ...patch,
});

describe("codecFor", () => {
  it("writes each file back as itself when asked to keep the format", () => {
    expect(codecFor("keep", "image/jpeg")).toBe("jpg");
    expect(codecFor("keep", "image/png")).toBe("png");
    expect(codecFor("keep", "image/webp")).toBe("webp");
    expect(codecFor("keep", "image/avif")).toBe("avif");
  });

  it("falls back to PNG for a format it can read but not write", () => {
    expect(codecFor("keep", "image/gif")).toBe("png");
    expect(codecFor("keep", "image/bmp")).toBe("png");
    // Nothing ever comes back out as a HEIC or a TIFF: one is patented and the
    // other is nobody's idea of a finished file.
    expect(codecFor("keep", "image/heic")).toBe("png");
    expect(codecFor("keep", "image/heif")).toBe("png");
    expect(codecFor("keep", "image/tiff")).toBe("png");
    expect(codecFor("keep", "IMAGE/HEIC")).toBe("png");
  });

  it("still obeys an explicit choice for a file it could not write back", () => {
    expect(codecFor("jpg", "image/heic")).toBe("jpg");
    expect(codecFor("avif", "image/tiff")).toBe("avif");
  });

  it("obeys an explicit choice whatever came in", () => {
    expect(codecFor("webp", "image/png")).toBe("webp");
  });
});

describe("codecOf", () => {
  it("names the format a file already is, or nothing at all", () => {
    expect(codecOf("image/jpeg")).toBe("jpg");
    expect(codecOf("image/avif")).toBe("avif");
    expect(codecOf("image/heic")).toBeNull();
    expect(codecOf("image/tiff")).toBeNull();
    expect(codecOf("image/gif")).toBeNull();
  });
});

describe("canHandBack", () => {
  it("hands a file back untouched when nothing at all was asked of it", () => {
    expect(canHandBack(config(), false, "image/jpeg")).toBe(true);
    expect(canHandBack(config(), true, "image/jpeg")).toBe(false);
    expect(canHandBack(config({ format: "webp" }), false, "image/jpeg")).toBe(false);
  });

  it("re-encodes a file it could not write back under its own name", () => {
    // These are planned as PNGs; handing back HEIC bytes called `.png` would
    // be writing a mislabelled file.
    expect(canHandBack(config(), false, "image/heic")).toBe(false);
    expect(canHandBack(config(), false, "image/tiff")).toBe(false);
    expect(canHandBack(config(), false, "image/gif")).toBe(false);
  });
});

describe("presentSources", () => {
  const sources = [source("s1", "a.jpg"), source("s2", "b.jpg")];

  it("drops a source whose image was removed", () => {
    expect(presentSources(sources, [image("i1", "s1")])).toEqual([sources[0]]);
  });
});

describe("labelFor", () => {
  it("says nothing when there is only one file to confuse it with", () => {
    expect(labelFor([source("s1", "a.jpg")], "s1")).toBeNull();
  });

  it("labels in the order the files came in", () => {
    const sources = [source("s1", "a.jpg"), source("s2", "b.jpg")];
    expect(labelFor(sources, "s2")).toBe("B");
    expect(sourceLabel(26)).toBe("#27");
  });
});

describe("baseNameFor", () => {
  it("names a single file after itself, and a batch after nothing", () => {
    expect(baseNameFor([source("s1", "holiday.jpg")])).toBe("holiday");
    expect(baseNameFor([source("s1", "a.jpg"), source("s2", "b.png")])).toBe("images");
    expect(baseNameFor([])).toBe("images");
  });
});

describe("planOutputs", () => {
  it("plans one file per image, in grid order", () => {
    const sources = [source("s1", "one.jpg"), source("s2", "two.png", "image/png")];
    const images = [image("i2", "s2"), image("i1", "s1")];
    expect(planOutputs(images, sources, config()).map((group) => group.name)).toEqual([
      "two.png",
      "one.jpg",
    ]);
  });

  it("re-suffixes when the format is chosen", () => {
    const sources = [source("s1", "one.jpg")];
    expect(planOutputs([image("i1", "s1")], sources, config({ format: "avif" }))[0].name).toBe(
      "one.avif",
    );
  });

  it("numbers names that would otherwise overwrite each other in the zip", () => {
    const sources = [source("s1", "shot.jpg"), source("s2", "shot.jpg")];
    const images = [image("i1", "s1"), image("i2", "s2")];
    expect(planOutputs(images, sources, config()).map((group) => group.name)).toEqual([
      "shot.jpg",
      "shot-2.jpg",
    ]);
  });

  it("only counts a collision within one output format", () => {
    const sources = [source("s1", "shot.jpg"), source("s2", "shot.png", "image/png")];
    const images = [image("i1", "s1"), image("i2", "s2")];
    expect(planOutputs(images, sources, config()).map((group) => group.name)).toEqual([
      "shot.jpg",
      "shot.png",
    ]);
  });

  it("collides again once both are converted to the same format", () => {
    const sources = [source("s1", "shot.jpg"), source("s2", "shot.png", "image/png")];
    const images = [image("i1", "s1"), image("i2", "s2")];
    expect(planOutputs(images, sources, config({ format: "webp" })).map((g) => g.name)).toEqual([
      "shot.webp",
      "shot-2.webp",
    ]);
  });

  it("ignores an image whose source is gone", () => {
    expect(planOutputs([image("i1", "missing")], [], config())).toEqual([]);
  });

  it("gives a file with no name of its own something to be called", () => {
    expect(planOutputs([image("i1", "s1")], [source("s1", ".png", "image/png")], config())[0].name)
      .toBe("image.png");
  });
});

describe("usableWatermark", () => {
  it("treats an empty mark as no mark at all", () => {
    expect(usableWatermark(null)).toBeNull();
    expect(usableWatermark({ ...DEFAULT_WATERMARK, text: "  " })).toBeNull();
    expect(usableWatermark({ ...DEFAULT_WATERMARK, text: "DRAFT" })).not.toBeNull();
    expect(usableWatermark({ ...DEFAULT_WATERMARK, kind: "image", image: null })).toBeNull();
  });
});

describe("hasWork", () => {
  it("knows when the original bytes could just be handed back", () => {
    expect(hasWork(config(), false)).toBe(false);
    expect(hasWork(config(), true)).toBe(true);
    expect(hasWork(config({ format: "webp" }), false)).toBe(true);
    expect(hasWork(config({ resize: { ...DEFAULT_OUTPUT.resize, mode: "longest" } }), false))
      .toBe(true);
    expect(hasWork(config({ watermark: { ...DEFAULT_WATERMARK, text: "x" } }), false)).toBe(true);
  });

  it("does not count an empty watermark as work", () => {
    expect(hasWork(config({ watermark: DEFAULT_WATERMARK }), false)).toBe(false);
  });
});

describe("defaultsFor", () => {
  it("starts each door where its tool wants it", () => {
    expect(defaultsFor().format).toBe("keep");
    expect(defaultsFor("convert").format).toBe("webp");
    expect(defaultsFor("cutout").format).toBe("png");
    expect(defaultsFor("resize").resize.mode).toBe("longest");
    expect(defaultsFor("nonsense")).toEqual(DEFAULT_OUTPUT);
  });
});
