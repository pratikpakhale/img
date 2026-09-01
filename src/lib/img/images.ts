/**
 * What the grid can do to the images in it. Everything here is a pure function
 * from one list of images to the next, so the store stays a set of events and
 * the awkward parts — what a flip means to an image that has been turned — can
 * be pinned down in a test rather than in a component.
 */

import {
  clampBox,
  displayBoxToSource,
  isWholeBox,
  normalizeTilt,
  normalizeTurn,
  type Box,
  type Turn,
} from "./geometry";
import type { Image } from "./types";

export type Selection = { ids: Set<string>; anchor: string | null };

export const EMPTY_SELECTION: Selection = { ids: new Set(), anchor: null };

export type Axis = "horizontal" | "vertical";

export function newImage(id: string, sourceId: string): Image {
  return {
    id,
    sourceId,
    turn: 0,
    tilt: 0,
    flip: { horizontal: false, vertical: false },
    crop: null,
    cutout: null,
  };
}

function indexOf(images: Image[], id: string) {
  return images.findIndex((image) => image.id === id);
}

function map(images: Image[], ids: Set<string>, change: (image: Image) => Image) {
  let touched = false;
  const next = images.map((image) => {
    if (!ids.has(image.id)) return image;
    const changed = change(image);
    if (changed !== image) touched = true;
    return changed;
  });
  return touched ? next : images;
}

/**
 * A plain click selects one image, or lets go of it. Shift reaches from the
 * last one clicked to this one, which is how a run of twenty is picked without
 * twenty clicks.
 */
export function selectImage(
  images: Image[],
  selection: Selection,
  id: string,
  extend: boolean,
): Selection {
  if (extend && selection.anchor && selection.anchor !== id) {
    const from = indexOf(images, selection.anchor);
    const to = indexOf(images, id);
    if (from !== -1 && to !== -1) {
      const span = images.slice(Math.min(from, to), Math.max(from, to) + 1);
      return { ids: new Set(span.map((image) => image.id)), anchor: selection.anchor };
    }
  }

  if (selection.ids.size === 1 && selection.ids.has(id)) return EMPTY_SELECTION;
  return { ids: new Set([id]), anchor: id };
}

export function selectAll(images: Image[]): Selection {
  return {
    ids: new Set(images.map((image) => image.id)),
    anchor: images[0]?.id ?? null,
  };
}

/** Drops anything the selection is still holding on to that is no longer there. */
export function pruneSelection(selection: Selection, images: Image[]): Selection {
  const live = new Set(images.map((image) => image.id));
  const ids = new Set([...selection.ids].filter((id) => live.has(id)));
  if (ids.size === selection.ids.size) return selection;
  return { ids, anchor: selection.anchor && live.has(selection.anchor) ? selection.anchor : null };
}

export type RemovedImage = { image: Image; index: number };

export function removeImages(images: Image[], ids: Set<string>) {
  const removed: RemovedImage[] = [];
  const kept = images.filter((image, index) => {
    if (!ids.has(image.id)) return true;
    removed.push({ image, index });
    return false;
  });
  return { images: removed.length > 0 ? kept : images, removed };
}

/** Undo puts each image back where it was, not on the end. */
export function restoreImages(images: Image[], removed: RemovedImage[]): Image[] {
  const next = [...images];
  for (const entry of [...removed].sort((a, b) => a.index - b.index)) {
    next.splice(Math.min(entry.index, next.length), 0, entry.image);
  }
  return next;
}

export function moveImage(images: Image[], activeId: string, overId: string): Image[] {
  const from = indexOf(images, activeId);
  const to = indexOf(images, overId);
  if (from === -1 || to === -1 || from === to) return images;
  const next = [...images];
  next.splice(to, 0, next.splice(from, 1)[0]);
  return next;
}

export function turnImages(images: Image[], ids: Set<string>, degrees: number): Image[] {
  if (normalizeTurn(degrees) === 0) return images;
  return map(images, ids, (image) => ({
    ...image,
    turn: normalizeTurn(image.turn + degrees) as Turn,
  }));
}

export function tiltImages(images: Image[], ids: Set<string>, degrees: number): Image[] {
  const tilt = normalizeTilt(degrees);
  return map(images, ids, (image) => (image.tilt === tilt ? image : { ...image, tilt }));
}

/**
 * The user asks for a flip of what they can see. Pixels are flipped before the
 * image is turned, so on a quarter-turned image the axis they pointed at is the
 * other one — and mirroring the picture reverses the direction of its tilt.
 */
export function flipImages(images: Image[], ids: Set<string>, axis: Axis): Image[] {
  return map(images, ids, (image) => {
    const quarter = image.turn === 90 || image.turn === 270;
    const target: Axis = quarter
      ? axis === "horizontal"
        ? "vertical"
        : "horizontal"
      : axis;
    return {
      ...image,
      flip: { ...image.flip, [target]: !image.flip[target] },
      tilt: normalizeTilt(-image.tilt),
    };
  });
}

/**
 * One rectangle drawn over one image, applied to all of them. It is stored in
 * each image's own space, so a turn afterwards moves where the crop shows
 * without moving what it kept.
 */
export function cropImages(images: Image[], ids: Set<string>, displayBox: Box): Image[] {
  const drawn = clampBox(displayBox);
  if (drawn.width <= 0 || drawn.height <= 0) return images;

  return map(images, ids, (image) => {
    const box = clampBox(displayBoxToSource(drawn, image.turn, image.flip));
    return { ...image, crop: isWholeBox(box) ? null : box };
  });
}

export function clearCrop(images: Image[], ids: Set<string>): Image[] {
  return map(images, ids, (image) => (image.crop ? { ...image, crop: null } : image));
}

export function clearCutout(images: Image[], ids: Set<string>): Image[] {
  return map(images, ids, (image) => (image.cutout ? { ...image, cutout: null } : image));
}

/** Everything back to how it arrived, without the image leaving the grid. */
export function resetImages(images: Image[], ids: Set<string>): Image[] {
  return map(images, ids, (image) =>
    image.turn === 0 &&
    image.tilt === 0 &&
    !image.crop &&
    !image.flip.horizontal &&
    !image.flip.vertical
      ? image
      : {
          ...image,
          turn: 0,
          tilt: 0,
          crop: null,
          flip: { horizontal: false, vertical: false },
        },
  );
}
