import { describe, expect, it } from "vitest";
import {
  carryOver,
  neutralizeOrientation,
  readApp1Exif,
  stripMetadata,
  withApp1,
} from "./jpeg";

/** A minimal but structurally real EXIF block, holding one orientation tag. */
function exifSegment(orientation: number, little = true): Uint8Array {
  const tiff = new Uint8Array(8 + 2 + 12 + 4);
  const view = new DataView(tiff.buffer);
  tiff[0] = little ? 0x49 : 0x4d;
  tiff[1] = little ? 0x49 : 0x4d;
  view.setUint16(2, 42, little);
  view.setUint32(4, 8, little); // IFD0 sits straight after the header
  view.setUint16(8, 1, little); // one entry
  view.setUint16(10, 0x0112, little); // Orientation
  view.setUint16(12, 3, little); // SHORT
  view.setUint32(14, 1, little); // count
  view.setUint16(18, orientation, little); // inline value
  view.setUint32(22, 0, little); // no IFD1

  const header = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00];
  const payload = new Uint8Array(header.length + tiff.length);
  payload.set(header, 0);
  payload.set(tiff, header.length);

  const segment = new Uint8Array(4 + payload.length);
  segment[0] = 0xff;
  segment[1] = 0xe1;
  segment[2] = ((payload.length + 2) >> 8) & 0xff;
  segment[3] = (payload.length + 2) & 0xff;
  segment.set(payload, 4);
  return segment;
}

function concat(...parts: Uint8Array[]) {
  const total = parts.reduce((sum, part) => sum + part.length, 0);
  const out = new Uint8Array(total);
  let at = 0;
  for (const part of parts) {
    out.set(part, at);
    at += part.length;
  }
  return out;
}

const SOI = new Uint8Array([0xff, 0xd8]);
const SCAN = new Uint8Array([0xff, 0xda, 0x00, 0x02, 0x12, 0x34, 0xff, 0xd9]);
/** A JFIF header, which canvas-written JPEGs carry and EXIF ones may not. */
const JFIF = new Uint8Array([0xff, 0xe0, 0x00, 0x04, 0x00, 0x00]);

/**
 * Where the inline orientation value lands in the segment above: 4 bytes of
 * marker and length, 6 of "Exif\0\0", then 18 into the TIFF block.
 */
const ORIENTATION_AT = 4 + 6 + 18;

const orientationOf = (app1: Uint8Array) => app1[ORIENTATION_AT];

describe("readApp1Exif", () => {
  it("finds the block wherever it sits among the headers", () => {
    const exif = exifSegment(6);
    const found = readApp1Exif(concat(SOI, JFIF, exif, SCAN));
    expect(found).not.toBeNull();
    expect([...found!]).toEqual([...exif]);
  });

  it("returns nothing for a file that carried none", () => {
    expect(readApp1Exif(concat(SOI, JFIF, SCAN))).toBeNull();
  });

  it("refuses anything that is not a JPEG", () => {
    expect(readApp1Exif(new Uint8Array([0x89, 0x50, 0x4e, 0x47]))).toBeNull();
    expect(readApp1Exif(new Uint8Array([]))).toBeNull();
  });

  it("does not walk off the end of a truncated file", () => {
    const exif = exifSegment(1);
    const truncated = concat(SOI, exif).subarray(0, 8);
    expect(readApp1Exif(truncated)).toBeNull();
  });

  it("stops at the scan rather than reading pixel data as markers", () => {
    // An APP1-looking run of bytes inside the entropy-coded scan is not EXIF.
    const decoy = concat(SOI, SCAN, exifSegment(3));
    expect(readApp1Exif(decoy)).toBeNull();
  });
});

describe("neutralizeOrientation", () => {
  it("resets a rotated file's tag, since the pixels were already turned", () => {
    expect(orientationOf(neutralizeOrientation(exifSegment(6)))).toBe(1);
    expect(orientationOf(neutralizeOrientation(exifSegment(8)))).toBe(1);
  });

  it("reads big-endian TIFF headers too", () => {
    const fixed = neutralizeOrientation(exifSegment(6, false));
    expect(fixed[ORIENTATION_AT]).toBe(0);
    expect(fixed[ORIENTATION_AT + 1]).toBe(1);
  });

  it("leaves the original block alone", () => {
    const original = exifSegment(6);
    neutralizeOrientation(original);
    expect(orientationOf(original)).toBe(6);
  });

  it("hands back anything it cannot parse rather than corrupting it", () => {
    const nonsense = new Uint8Array([0xff, 0xe1, 0x00, 0x10, 1, 2, 3, 4, 5, 6, 7, 8]);
    expect([...neutralizeOrientation(nonsense)]).toEqual([...nonsense]);
  });
});

describe("withApp1", () => {
  it("puts the block back directly after the start marker", () => {
    const exif = exifSegment(1);
    const written = withApp1(concat(SOI, JFIF, SCAN), exif);
    expect([...written.subarray(0, 2)]).toEqual([0xff, 0xd8]);
    expect([...written.subarray(2, 2 + exif.length)]).toEqual([...exif]);
    expect([...written.subarray(2 + exif.length)]).toEqual([...JFIF, ...SCAN]);
  });

  it("replaces an existing block rather than leaving two", () => {
    const written = withApp1(concat(SOI, exifSegment(6), SCAN), exifSegment(1));
    expect(readApp1Exif(written)).not.toBeNull();
    expect(orientationOf(readApp1Exif(written)!)).toBe(1);
    // Reading past the one it found must not turn up another.
    const rest = written.subarray(2 + exifSegment(1).length);
    expect(readApp1Exif(concat(SOI, rest))).toBeNull();
  });

  it("round-trips: what goes in comes back out", () => {
    const exif = exifSegment(1);
    const carried = readApp1Exif(withApp1(concat(SOI, SCAN), exif));
    expect([...carried!]).toEqual([...exif]);
  });

  it("leaves a non-JPEG untouched", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    expect([...withApp1(png, exifSegment(1))]).toEqual([...png]);
  });
});

describe("carryOver", () => {
  const file = concat(SOI, exifSegment(6), SCAN);

  it("hands back nothing when the user asked for metadata to be stripped", () => {
    expect(carryOver(file, false)).toBeNull();
  });

  it("hands back a neutralised block when they asked to keep it", () => {
    const kept = carryOver(file, true);
    expect(kept).not.toBeNull();
    expect(orientationOf(kept!)).toBe(1);
  });

  it("hands back nothing for a file that had none to keep", () => {
    expect(carryOver(concat(SOI, SCAN), true)).toBeNull();
  });
});

describe("stripMetadata", () => {
  /** A colour profile: the one APPn that changes the picture if removed. */
  const ICC = new Uint8Array([0xff, 0xe2, 0x00, 0x04, 0xaa, 0xbb]);
  const COMMENT = new Uint8Array([0xff, 0xfe, 0x00, 0x04, 0x68, 0x69]);

  it("takes the EXIF out and leaves the pixels untouched", () => {
    const stripped = stripMetadata(concat(SOI, JFIF, exifSegment(6), SCAN));
    expect(readApp1Exif(stripped)).toBeNull();
    expect([...stripped]).toEqual([...concat(SOI, JFIF, SCAN)]);
  });

  it("keeps the colour profile, which is not metadata about the picture", () => {
    const stripped = stripMetadata(concat(SOI, ICC, exifSegment(1), SCAN));
    expect([...stripped]).toEqual([...concat(SOI, ICC, SCAN)]);
  });

  it("takes comments out too", () => {
    expect([...stripMetadata(concat(SOI, COMMENT, SCAN))]).toEqual([...concat(SOI, SCAN)]);
  });

  it("hands back the very same bytes when there was nothing to strip", () => {
    const clean = concat(SOI, JFIF, SCAN);
    expect(stripMetadata(clean)).toBe(clean);
  });

  it("leaves a non-JPEG alone", () => {
    const png = new Uint8Array([0x89, 0x50, 0x4e, 0x47]);
    expect(stripMetadata(png)).toBe(png);
  });
});
