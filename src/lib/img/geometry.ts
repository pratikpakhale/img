/**
 * Pixels live in source space: the image as it was decoded, origin top-left,
 * y down, before anything the user did to it. What the user sees is source
 * space flipped, then turned clockwise, then tilted.
 *
 * Display space: origin top-left, y down, already flipped and turned — but not
 * tilted, because the tilt is applied after the crop and so never moves it.
 *
 * Every box here is normalised: a fraction of the space it sits in, so one
 * drag can be applied to a selection of images that are not all the same size.
 */

export type Turn = 0 | 90 | 180 | 270;

export type Flip = { horizontal: boolean; vertical: boolean };

export type Box = { x: number; y: number; width: number; height: number };

export type Size = { width: number; height: number };

export const NO_FLIP: Flip = { horizontal: false, vertical: false };

export const FULL_BOX: Box = { x: 0, y: 0, width: 1, height: 1 };

export function normalizeTurn(degrees: number): Turn {
  return (((Math.round(degrees / 90) * 90) % 360) + 360) % 360 as Turn;
}

/** A tilt is only ever stored as a angle in (-180, 180]. */
export function normalizeTilt(degrees: number): number {
  if (!Number.isFinite(degrees)) return 0;
  const wrapped = ((degrees % 360) + 360) % 360;
  const signed = wrapped > 180 ? wrapped - 360 : wrapped;
  // -0 reads as a tilt in the UI and compares unequal to 0 in snapshots.
  return signed === 0 ? 0 : signed;
}

export function isQuarterTurned(turn: number) {
  const value = normalizeTurn(turn);
  return value === 90 || value === 270;
}

/** Size of the image as shown, given its source size and its turn. */
export function displaySize(size: Size, turn: number): Size {
  return isQuarterTurned(turn)
    ? { width: size.height, height: size.width }
    : { width: size.width, height: size.height };
}

function clamp01(value: number) {
  return Math.min(1, Math.max(0, value));
}

/**
 * A point on screen, back in source space. Both are unit squares, so only the
 * turn and the flip matter here — the aspect ratio is carried by the sizes.
 */
export function displayPointToSource(
  dx: number,
  dy: number,
  turn: number,
  flip: Flip,
): { x: number; y: number } {
  let x: number;
  let y: number;
  switch (normalizeTurn(turn)) {
    case 90:
      x = dy;
      y = 1 - dx;
      break;
    case 180:
      x = 1 - dx;
      y = 1 - dy;
      break;
    case 270:
      x = 1 - dy;
      y = dx;
      break;
    default:
      x = dx;
      y = dy;
  }
  return {
    x: flip.horizontal ? 1 - x : x,
    y: flip.vertical ? 1 - y : y,
  };
}

/** A point in source space, as the place it appears on screen. */
export function sourcePointToDisplay(
  sx: number,
  sy: number,
  turn: number,
  flip: Flip,
): { x: number; y: number } {
  const x = flip.horizontal ? 1 - sx : sx;
  const y = flip.vertical ? 1 - sy : sy;
  switch (normalizeTurn(turn)) {
    case 90:
      return { x: 1 - y, y: x };
    case 180:
      return { x: 1 - x, y: 1 - y };
    case 270:
      return { x: y, y: 1 - x };
    default:
      return { x, y };
  }
}

function boxThrough(
  box: Box,
  map: (x: number, y: number) => { x: number; y: number },
): Box {
  const a = map(box.x, box.y);
  const b = map(box.x + box.width, box.y + box.height);
  return {
    x: Math.min(a.x, b.x),
    y: Math.min(a.y, b.y),
    width: Math.abs(a.x - b.x),
    height: Math.abs(a.y - b.y),
  };
}

/** A rectangle drawn on screen, as the source-space box it keeps. */
export function displayBoxToSource(box: Box, turn: number, flip: Flip): Box {
  return boxThrough(box, (x, y) => displayPointToSource(x, y, turn, flip));
}

/** A stored source-space box, back as the area it covers on screen. */
export function sourceBoxToDisplay(box: Box, turn: number, flip: Flip): Box {
  return boxThrough(box, (x, y) => sourcePointToDisplay(x, y, turn, flip));
}

/** Trims a box to the unit square, keeping whatever is left of it. */
export function clampBox(box: Box): Box {
  const x = clamp01(box.x);
  const y = clamp01(box.y);
  return {
    x,
    y,
    width: clamp01(box.x + box.width) - x,
    height: clamp01(box.y + box.height) - y,
  };
}

/** Whether a box keeps the whole image, give or take a rounding error. */
export function isWholeBox(box: Box, tolerance = 0.0005) {
  return (
    Math.abs(box.x) < tolerance &&
    Math.abs(box.y) < tolerance &&
    Math.abs(1 - box.width) < tolerance &&
    Math.abs(1 - box.height) < tolerance
  );
}

/** The pixel rectangle a normalised box picks out of a size. */
export function boxToPixels(box: Box, size: Size) {
  const x = Math.round(box.x * size.width);
  const y = Math.round(box.y * size.height);
  return {
    x,
    y,
    width: Math.max(1, Math.round(box.width * size.width)),
    height: Math.max(1, Math.round(box.height * size.height)),
  };
}

/**
 * The axis-aligned box a tilted rectangle needs. A tilt is applied last, so
 * the result grows rather than cropping the corners off.
 */
export function tiltedBounds(size: Size, tilt: number): Size {
  const radians = (normalizeTilt(tilt) * Math.PI) / 180;
  const sin = Math.abs(Math.sin(radians));
  const cos = Math.abs(Math.cos(radians));
  return {
    width: Math.max(1, Math.round(size.width * cos + size.height * sin)),
    height: Math.max(1, Math.round(size.width * sin + size.height * cos)),
  };
}

/**
 * The size an image ends up at once its crop, turn and tilt are applied, before
 * any resize. The one answer to "how big is this image now".
 */
export function editedSize(
  source: Size,
  crop: Box | null,
  turn: number,
  tilt: number,
): Size {
  const kept = crop ? boxToPixels(crop, source) : source;
  const turned = displaySize(kept, turn);
  return tilt === 0 ? turned : tiltedBounds(turned, tilt);
}
