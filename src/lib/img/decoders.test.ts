import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { orienting, sniff } from "./decoders";
import { start, readHeif, type HeifDecoder } from "./heif";
import { decodeTiff } from "./tiff";

function fixture(name: string) {
  return new Uint8Array(readFileSync(fileURLToPath(new URL(`./fixtures/${name}`, import.meta.url))));
}

const HEIC = fixture("sample.heic");
const TIFF = fixture("sample.tif");

/** The fixtures are the same 240×160 picture: three flat blocks of colour. */
const CORNERS = {
  topLeft: [220, 40, 40],
  topRight: [20, 30, 200],
  bottomRight: [40, 200, 80],
};

function pixel(data: Uint8ClampedArray, width: number, x: number, y: number) {
  const at = (y * width + x) * 4;
  return [data[at], data[at + 1], data[at + 2]];
}

/** Lossy codecs land near the colour they were given, not on it. */
function expectNear(got: number[], want: number[]) {
  for (const [index, channel] of want.entries()) {
    expect(Math.abs(got[index] - channel)).toBeLessThanOrEqual(6);
  }
}

describe("sniff", () => {
  it("knows a HEIC by the brands in its ftyp box", () => {
    expect(sniff(HEIC.slice(0, 32))).toBe("heif");
  });

  it("knows a TIFF whichever way round it wrote its bytes", () => {
    expect(sniff(TIFF.slice(0, 32))).toBe("tiff");
    expect(sniff(new Uint8Array([0x4d, 0x4d, 0x00, 0x2a, 0, 0, 0, 8]))).toBe("tiff");
  });

  it("reads a brand out of the compatible list, not only the major one", () => {
    const head = new Uint8Array(32);
    head.set([0, 0, 0, 32], 0);
    head.set([..."ftyp"].map((c) => c.charCodeAt(0)), 4);
    head.set([..."xxxx"].map((c) => c.charCodeAt(0)), 8);
    head.set([..."mif1"].map((c) => c.charCodeAt(0)), 16);
    expect(sniff(head)).toBe("heif");
  });

  it("leaves alone what the browser draws itself", () => {
    expect(sniff(new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 0, 16, 0x4a, 0x46]))).toBeNull();
    expect(sniff(new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))).toBeNull();
  });

  it("does not claim an AVIF, which every target browser decodes", () => {
    const head = new Uint8Array(32);
    head.set([0, 0, 0, 32], 0);
    head.set([..."ftypavif"].map((c) => c.charCodeAt(0)), 4);
    head.set([..."avifmif1"].map((c) => c.charCodeAt(0)), 16);
    // `mif1` sits in an AVIF's compatible brands too, so this is the one case
    // the major brand has to win.
    expect(sniff(head)).toBeNull();
    expect(sniff(head.slice(0, 12))).toBeNull();
  });

  it("says nothing about bytes too few to say anything", () => {
    expect(sniff(new Uint8Array([0x49, 0x49]))).toBeNull();
    expect(sniff(new Uint8Array())).toBeNull();
  });
});

describe("orienting", () => {
  /** Where a source pixel lands once the transform has been applied. */
  function lands(orientation: number, x: number, y: number, width: number, height: number) {
    const turn = orienting(orientation);
    if (!turn) return { x, y };
    const u = turn.scaleX * (x - width / 2);
    const v = turn.scaleY * (y - height / 2);
    const cos = Math.round(Math.cos(turn.rotate));
    const sin = Math.round(Math.sin(turn.rotate));
    const canvas = turn.swaps
      ? { width: height, height: width }
      : { width, height };
    return {
      x: cos * u - sin * v + canvas.width / 2,
      y: sin * u + cos * v + canvas.height / 2,
    };
  }

  it("leaves an image that is already the right way up alone", () => {
    expect(orienting(1)).toBeNull();
    expect(orienting(0)).toBeNull();
    expect(orienting(9)).toBeNull();
  });

  it("turns the quarter turns, and swaps the edges when it does", () => {
    // 6 is a quarter turn clockwise: the top-left corner ends up top-right.
    expect(orienting(6)?.swaps).toBe(true);
    expect(lands(6, 0, 0, 100, 40)).toEqual({ x: 40, y: 0 });
    expect(lands(8, 0, 0, 100, 40)).toEqual({ x: 0, y: 100 });
  });

  it("mirrors without turning", () => {
    expect(orienting(2)?.swaps).toBe(false);
    expect(lands(2, 0, 0, 100, 40)).toEqual({ x: 100, y: 0 });
    expect(lands(4, 0, 0, 100, 40)).toEqual({ x: 0, y: 40 });
    expect(lands(3, 0, 0, 100, 40)).toEqual({ x: 100, y: 40 });
  });

  it("reflects the diagonals, which is a mirror and a turn at once", () => {
    // 5 is the main diagonal: the top-left corner stays put and the top-right
    // one crosses to the bottom-left.
    expect(lands(5, 0, 0, 100, 40)).toEqual({ x: 0, y: 0 });
    expect(lands(5, 100, 0, 100, 40)).toEqual({ x: 0, y: 100 });
    expect(lands(7, 0, 0, 100, 40)).toEqual({ x: 40, y: 100 });
  });
});

describe("decodeTiff", () => {
  it("reads a TIFF the browser would not touch", () => {
    const raster = decodeTiff(TIFF);
    expect([raster.width, raster.height]).toEqual([240, 160]);
    expect(raster.data.length).toBe(240 * 160 * 4);
    expect(raster.orientation).toBe(1);
    expectNear(pixel(raster.data, 240, 10, 10), CORNERS.topLeft);
    expectNear(pixel(raster.data, 240, 230, 10), CORNERS.topRight);
    expectNear(pixel(raster.data, 240, 230, 150), CORNERS.bottomRight);
  });

  it("says so rather than guessing when the bytes are not a TIFF", () => {
    expect(() => decodeTiff(new Uint8Array([1, 2, 3, 4]))).toThrow();
  });
});

describe("readHeif", () => {
  it("reads a HEIC through the real libheif", async () => {
    const factory = (await import("libheif-js/libheif-wasm/libheif-bundle.mjs")).default;
    const heif = (await start(factory as never)) as unknown as {
      HeifDecoder: new () => HeifDecoder;
    };

    const raster = await readHeif(new heif.HeifDecoder(), HEIC);
    expect([raster.width, raster.height]).toEqual([240, 160]);
    expect(raster.data.length).toBe(240 * 160 * 4);
    // libheif has already applied whatever the file said about its rotation.
    expect(raster.orientation).toBe(1);
    expectNear(pixel(raster.data, 240, 10, 10), CORNERS.topLeft);
    expectNear(pixel(raster.data, 240, 230, 10), CORNERS.topRight);
    expectNear(pixel(raster.data, 240, 230, 150), CORNERS.bottomRight);
  }, 30_000);
});
