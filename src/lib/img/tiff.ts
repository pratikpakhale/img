/**
 * TIFF, through UTIF. Small enough and pure enough JavaScript to simply
 * bundle, so unlike the HEIF decoder there is no binary to vendor — but it is
 * still loaded on demand, because a session that opens no TIFF should carry
 * no TIFF decoder.
 */

import * as UTIF from "utif2";
import type { Raster } from "./decoders";

/** The orientation tag. A scanner is about the only thing that still sets it. */
function orientationOf(page: UTIF.IFD): number {
  const tag = page.t274;
  const value = Array.isArray(tag) ? Number(tag[0]) : Number(tag);
  return Number.isInteger(value) && value >= 1 && value <= 8 ? value : 1;
}

export function decodeTiff(bytes: Uint8Array): Raster {
  // UTIF reads offsets against the start of the buffer, so a view into a
  // larger one has to be cut loose first.
  const buffer = bytes.buffer.slice(
    bytes.byteOffset,
    bytes.byteOffset + bytes.byteLength,
  ) as ArrayBuffer;

  const pages = UTIF.decode(buffer);
  if (pages.length === 0) throw new Error("There is no image in that TIFF file");

  // A TIFF can hold a stack of pages; the first is the picture. The rest are
  // passed along because a page can hold its tags by reference to the first.
  const page = pages[0];
  // The published types stop at two arguments; the decoder takes the whole
  // stack, because a page can hold its JPEG tables in the first one.
  const decodeImage = UTIF.decodeImage as (
    buffer: ArrayBuffer,
    page: UTIF.IFD,
    pages: UTIF.IFD[],
  ) => void;
  decodeImage(buffer, page, pages);
  if (!page.width || !page.height) throw new Error("That TIFF image would not decode");

  const rgba = UTIF.toRGBA8(page);
  return {
    data: new Uint8ClampedArray(rgba.buffer as ArrayBuffer, rgba.byteOffset, rgba.byteLength),
    width: page.width,
    height: page.height,
    orientation: orientationOf(page),
  };
}
