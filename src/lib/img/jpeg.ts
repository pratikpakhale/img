/**
 * A canvas has no way to write EXIF, so re-encoding an image strips it. That
 * is the default and the reason this app exists — but a user who asked to keep
 * their metadata is owed it, and for JPEG it can be given back by lifting the
 * original APP1 segment across verbatim.
 *
 * Nothing here parses EXIF for display; that is `exif.ts` with a real reader.
 * This only moves bytes and neutralises the one tag that would lie afterwards.
 */

const SOI = 0xd8;
const SOS = 0xda;
const EOI = 0xd9;
const APP1 = 0xe1;
const EXIF_HEADER = [0x45, 0x78, 0x69, 0x66, 0x00, 0x00]; // "Exif\0\0"

function isJpeg(bytes: Uint8Array) {
  return bytes.length > 3 && bytes[0] === 0xff && bytes[1] === SOI;
}

function startsWithExif(bytes: Uint8Array, at: number) {
  return EXIF_HEADER.every((byte, index) => bytes[at + index] === byte);
}

/**
 * The file's EXIF block, whole — marker, length and payload — or null if it
 * carried none. Segments without markers (the entropy-coded scan) start at SOS,
 * so the walk stops there.
 */
export function readApp1Exif(bytes: Uint8Array): Uint8Array | null {
  if (!isJpeg(bytes)) return null;

  let at = 2;
  while (at + 3 < bytes.length) {
    if (bytes[at] !== 0xff) return null;
    const marker = bytes[at + 1];
    if (marker === SOS || marker === EOI) return null;
    // Standalone markers carry no length; only padding uses them mid-header.
    if (marker === 0xff) {
      at += 1;
      continue;
    }

    const length = (bytes[at + 2] << 8) | bytes[at + 3];
    if (length < 2) return null;
    const end = at + 2 + length;
    if (end > bytes.length) return null;

    if (marker === APP1 && startsWithExif(bytes, at + 4)) {
      return bytes.slice(at, end);
    }
    at = end;
  }
  return null;
}

/**
 * The JPEG with that APP1 segment put back, immediately after SOI where the
 * Exif specification wants it. Any APP1 already there is replaced rather than
 * doubled — a file with two of them is a file readers disagree about.
 */
export function withApp1(jpeg: Uint8Array, app1: Uint8Array): Uint8Array {
  if (!isJpeg(jpeg) || app1.length < 4) return jpeg;

  let body = 2;
  if (jpeg[body] === 0xff && jpeg[body + 1] === APP1) {
    const length = (jpeg[body + 2] << 8) | jpeg[body + 3];
    if (length >= 2 && body + 2 + length <= jpeg.length) body += 2 + length;
  }

  const out = new Uint8Array(2 + app1.length + (jpeg.length - body));
  out.set(jpeg.subarray(0, 2), 0);
  out.set(app1, 2);
  out.set(jpeg.subarray(body), 2 + app1.length);
  return out;
}

/**
 * Sets the orientation tag to "as stored". The pixels were already turned the
 * right way up before they reached the canvas, so carrying the original tag
 * across would have viewers turn them a second time.
 */
export function neutralizeOrientation(app1: Uint8Array): Uint8Array {
  const out = app1.slice();
  const tiff = 10; // 0xFFE1, length, "Exif\0\0"
  if (out.length < tiff + 8) return out;

  const little = out[tiff] === 0x49 && out[tiff + 1] === 0x49;
  const big = out[tiff] === 0x4d && out[tiff + 1] === 0x4d;
  if (!little && !big) return out;

  const view = new DataView(out.buffer, out.byteOffset, out.byteLength);
  if (view.getUint16(tiff + 2, little) !== 42) return out;

  const ifd = tiff + view.getUint32(tiff + 4, little);
  if (ifd + 2 > out.length) return out;

  const count = view.getUint16(ifd, little);
  for (let index = 0; index < count; index += 1) {
    const entry = ifd + 2 + index * 12;
    if (entry + 12 > out.length) break;
    if (view.getUint16(entry, little) === 0x0112) {
      // SHORT, count 1: the value sits inline in the first half of the field.
      view.setUint16(entry + 8, 1, little);
      view.setUint16(entry + 10, 0, little);
      break;
    }
  }
  return out;
}

/**
 * Segments that describe the picture rather than draw it. APP0 (JFIF) and APP2
 * (the colour profile) are deliberately not here: dropping the profile would
 * change how the image looks, which is not what "strip metadata" promises.
 */
const DESCRIPTIVE = new Set([
  0xe1, // APP1 — EXIF and XMP
  0xe3, // APP3 — Kodak/Meta
  0xe5, // APP5 — Ricoh
  0xe6, // APP6 — camera-specific
  0xe7, // APP7
  0xe8, // APP8
  0xe9, // APP9
  0xea, // APP10
  0xeb, // APP11
  0xec, // APP12 — Picture Info
  0xed, // APP13 — IPTC and Photoshop resources
  0xee, // APP14 — Adobe
  0xfe, // COM — comments
]);

/**
 * The same JPEG with everything that described it removed, and not one pixel
 * re-encoded. Stripping metadata is the app's default, and for a file that
 * needed nothing else done to it this costs no quality at all.
 */
export function stripMetadata(bytes: Uint8Array): Uint8Array {
  if (!isJpeg(bytes)) return bytes;

  const keep: Array<[number, number]> = [[0, 2]];
  let at = 2;
  let dropped = false;

  while (at + 3 < bytes.length) {
    if (bytes[at] !== 0xff) break;
    const marker = bytes[at + 1];
    if (marker === SOS || marker === EOI) break;
    if (marker === 0xff) {
      at += 1;
      continue;
    }

    const length = (bytes[at + 2] << 8) | bytes[at + 3];
    if (length < 2 || at + 2 + length > bytes.length) break;
    const end = at + 2 + length;

    if (DESCRIPTIVE.has(marker)) dropped = true;
    else keep.push([at, end]);
    at = end;
  }

  if (!dropped) return bytes;
  keep.push([at, bytes.length]);

  const total = keep.reduce((sum, [from, to]) => sum + (to - from), 0);
  const out = new Uint8Array(total);
  let cursor = 0;
  for (const [from, to] of keep) {
    out.set(bytes.subarray(from, to), cursor);
    cursor += to - from;
  }
  return out;
}

/**
 * The EXIF to write onto an exported JPEG, or null when there is none to carry
 * — because the source was not a JPEG, or carried nothing, or the user asked
 * for it to be dropped.
 */
export function carryOver(
  sourceBytes: Uint8Array,
  keep: boolean,
): Uint8Array | null {
  if (!keep) return null;
  const app1 = readApp1Exif(sourceBytes);
  return app1 ? neutralizeOrientation(app1) : null;
}
