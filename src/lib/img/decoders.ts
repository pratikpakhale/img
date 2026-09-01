/**
 * The two formats the browser will not draw. A HEIC is what an iPhone takes,
 * and outside Safari nothing decodes one; a TIFF is what a scanner writes, and
 * nothing decodes one at all. Both are read here instead, by code the app
 * ships rather than by the platform.
 *
 * Both are read only. There is no reason to ever write one back out — HEIC
 * encoding is patent-encumbered and a TIFF is nobody's idea of a finished file
 * — so neither is an output format, and `keep` resolves them to PNG the same
 * way it already resolves a GIF.
 *
 * Neither decoder is loaded until such a file actually turns up: libheif alone
 * is a megabyte of WebAssembly, and a session that only opens JPEGs should not
 * pay for it.
 */

/** A format the app can read only through a decoder of its own. */
export type Decoder = "heif" | "tiff";

/** Raw pixels, as a decoder that is not the browser's hands them back. */
export type Raster = {
  data: Uint8ClampedArray<ArrayBuffer>;
  width: number;
  height: number;
  /** EXIF-style, 1 to 8, applied here so nothing downstream has to know. */
  orientation: number;
};

/** What every caller says when nothing at all could read the file. */
export const UNREADABLE = "This browser cannot decode that image";

/** Enough of a file to name it: the ftyp box and the brands that follow it. */
export const SNIFF_BYTES = 32;

const TIFF_MARKS = [
  [0x49, 0x49, 0x2a, 0x00], // little-endian, "II*\0"
  [0x4d, 0x4d, 0x00, 0x2a], // big-endian, "MM\0*"
];

/**
 * ISO-BMFF brands that mean the file holds a HEIF image. AVIF is not one of
 * them: the browser decodes those itself, and a build of libheif without an
 * AV1 decoder would only fail more slowly.
 */
const HEIF_BRANDS = new Set([
  "heic",
  "heix",
  "heim",
  "heis",
  "hevc",
  "hevx",
  "hevm",
  "hevs",
  "mif1",
  "msf1",
]);

function fourcc(head: Uint8Array, at: number) {
  return String.fromCharCode(head[at], head[at + 1], head[at + 2], head[at + 3]);
}

function startsWith(head: Uint8Array, mark: number[]) {
  return mark.every((byte, index) => head[index] === byte);
}

/**
 * Which decoder could read these bytes, read from the bytes themselves. The
 * name a file arrived under is not consulted: decoding is the test, and an
 * iPhone photo dragged out of an archive often arrives with neither a type nor
 * an extension.
 */
export function sniff(head: Uint8Array): Decoder | null {
  if (head.length >= 4 && TIFF_MARKS.some((mark) => startsWith(head, mark))) {
    return "tiff";
  }

  if (head.length < 12 || fourcc(head, 4) !== "ftyp") return null;

  // The major brand sits at 8 and says what the file is. An AVIF is the one
  // that has to be turned away by name: it lists `mif1` among its compatible
  // brands like any other ISO-BMFF image, and it is not libheif's to read.
  const major = fourcc(head, 8);
  if (HEIF_BRANDS.has(major)) return "heif";
  if (major === "avif" || major === "avis") return null;

  // Otherwise the compatible brands, which start at 16 past the minor version.
  // A phone that writes an unfamiliar major brand still lists a familiar one
  // here, and the box says how far the list runs.
  const size = ((head[0] << 24) | (head[1] << 16) | (head[2] << 8) | head[3]) >>> 0;
  const box = Math.min(head.length, size);
  for (let at = 16; at + 4 <= box; at += 4) {
    if (HEIF_BRANDS.has(fourcc(head, at))) return "heif";
  }
  return null;
}

/** Which decoder, if any, could read a file the browser has just refused. */
export async function decoderFor(blob: Blob): Promise<Decoder | null> {
  return sniff(new Uint8Array(await blob.slice(0, SNIFF_BYTES).arrayBuffer()));
}

/**
 * How a picture has to be moved to undo the orientation its file recorded.
 * Applied with a rotate followed by a scale, in that order, about the centre.
 */
export type Orienting = {
  /** Radians, clockwise on screen. */
  rotate: number;
  scaleX: number;
  scaleY: number;
  /** Whether the width and the height come out the other way round. */
  swaps: boolean;
};

const ORIENTINGS: Record<number, Orienting> = {
  2: { rotate: 0, scaleX: -1, scaleY: 1, swaps: false },
  3: { rotate: Math.PI, scaleX: 1, scaleY: 1, swaps: false },
  4: { rotate: 0, scaleX: 1, scaleY: -1, swaps: false },
  5: { rotate: Math.PI / 2, scaleX: 1, scaleY: -1, swaps: true },
  6: { rotate: Math.PI / 2, scaleX: 1, scaleY: 1, swaps: true },
  7: { rotate: -Math.PI / 2, scaleX: 1, scaleY: -1, swaps: true },
  8: { rotate: -Math.PI / 2, scaleX: 1, scaleY: 1, swaps: true },
};

/** Null for an image already the right way up, which is nearly all of them. */
export function orienting(orientation: number): Orienting | null {
  return ORIENTINGS[orientation] ?? null;
}

/**
 * Raw pixels, as an ImageBitmap the rest of the app already knows how to draw.
 * This is the seam: past here a HEIC is indistinguishable from a JPEG.
 */
export async function toBitmap(raster: Raster): Promise<ImageBitmap> {
  const flat = await createImageBitmap(
    new ImageData(raster.data, raster.width, raster.height),
  );

  const turn = orienting(raster.orientation);
  if (!turn) return flat;

  const canvas = new OffscreenCanvas(
    turn.swaps ? raster.height : raster.width,
    turn.swaps ? raster.width : raster.height,
  );
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    flat.close();
    throw new Error("This browser would not give the app a canvas");
  }
  ctx.translate(canvas.width / 2, canvas.height / 2);
  ctx.rotate(turn.rotate);
  ctx.scale(turn.scaleX, turn.scaleY);
  ctx.drawImage(flat, -raster.width / 2, -raster.height / 2);
  flat.close();

  return canvas.transferToImageBitmap();
}

/** Loaded on demand, so the weight lands only on the session that needs it. */
export async function decodeWith(decoder: Decoder, blob: Blob): Promise<ImageBitmap> {
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const raster =
    decoder === "heif"
      ? await (await import("./heif")).decodeHeif(bytes)
      : (await import("./tiff")).decodeTiff(bytes);
  return toBitmap(raster);
}
