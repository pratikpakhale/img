/**
 * The one place pixels are actually moved. Everything the user did to an image
 * is applied here, in this order, and nothing else in the app draws:
 *
 *   crop → flip → turn → tilt → resize → watermark → encode
 *
 * The crop and the resize are folded together, so the image is resampled once,
 * at full quality, rather than once per step — and the file is decoded once,
 * which for a HEIC is the difference between one second of WebAssembly and two.
 */

import { encodeAvif } from "./avif";
import { decodeImage } from "./decode";
import { carryOver, withApp1 } from "./jpeg";
import {
  boxToPixels,
  editedSize,
  isQuarterTurned,
  type Box,
  type Flip,
  type Size,
  type Turn,
} from "./geometry";
import { MIME, anchorPoint, keepsAlpha, type Codec, type MetadataChoice } from "./plan";
import { targetSize, type ResizeSpec } from "./resize";
import type { Watermark } from "./types";

export type RenderJob = {
  /** The pixels to start from: the source, or its cutout if it has one. */
  blob: Blob;
  /** The file as it arrived, read only to carry its EXIF across. */
  metadataFrom: Blob | null;
  crop: Box | null;
  turn: Turn;
  tilt: number;
  flip: Flip;
  resize: ResizeSpec;
  codec: Codec;
  quality: number;
  matte: string;
  metadata: MetadataChoice;
  watermark: Watermark | null;
};

export type Rendered = { blob: Blob; width: number; height: number };

type Canvas2D = OffscreenCanvasRenderingContext2D;

function context(canvas: OffscreenCanvas): Canvas2D {
  const ctx = canvas.getContext("2d");
  if (!ctx) throw new Error("This browser would not give the app a canvas");
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = "high";
  return ctx;
}

/**
 * A tilt and a stretch together have no meaning — the tilted shape's bounding
 * box is not the stretched bounding box — so a tilt keeps the ratio.
 */
function specFor(resize: ResizeSpec, tilt: number): ResizeSpec {
  return tilt === 0 ? resize : { ...resize, lock: true };
}

/**
 * Crops and resamples in one step, so the image is resampled once at full
 * quality rather than once per step. The wanted size is given in the image's
 * own axes, so the caller undoes the turn before asking.
 *
 * The decode is the caller's, and happens once: for a HEIC it is a second of
 * WebAssembly, which is not a thing to do twice for one export.
 */
async function prepare(full: ImageBitmap, crop: Box | null, wanted: Size): Promise<ImageBitmap> {
  const box = crop
    ? boxToPixels(crop, { width: full.width, height: full.height })
    : { x: 0, y: 0, width: full.width, height: full.height };

  const unchanged =
    box.x === 0 &&
    box.y === 0 &&
    box.width === full.width &&
    box.height === full.height &&
    wanted.width === full.width &&
    wanted.height === full.height;
  if (unchanged) return full;

  try {
    const cut = await createImageBitmap(full, box.x, box.y, box.width, box.height, {
      resizeWidth: wanted.width,
      resizeHeight: wanted.height,
      resizeQuality: "high",
    });
    full.close();
    return cut;
  } catch {
    // Older engines refuse the resize options; the canvas gets it done anyway.
    const canvas = new OffscreenCanvas(wanted.width, wanted.height);
    context(canvas).drawImage(
      full,
      box.x,
      box.y,
      box.width,
      box.height,
      0,
      0,
      wanted.width,
      wanted.height,
    );
    full.close();
    return canvas.transferToImageBitmap();
  }
}

function drawWatermark(ctx: Canvas2D, canvas: Size, mark: Watermark, art: ImageBitmap | null) {
  const shortest = Math.min(canvas.width, canvas.height);
  const height = Math.max(6, mark.scale * shortest);
  const pad = Math.round(shortest * 0.04);

  ctx.save();
  ctx.globalAlpha = Math.min(1, Math.max(0.02, mark.opacity));
  ctx.fillStyle = mark.color;

  let width = height;
  let paint: (x: number, y: number) => void;

  if (art) {
    width = (art.width / art.height) * height;
    paint = (x, y) => ctx.drawImage(art, x, y, width, height);
  } else {
    // Only families every device has: a worker cannot see the page's webfonts.
    ctx.font = `600 ${height}px system-ui, sans-serif`;
    ctx.textBaseline = "top";
    width = ctx.measureText(mark.text).width;
    paint = (x, y) => ctx.fillText(mark.text, x, y);
  }

  const radians = (mark.angle * Math.PI) / 180;

  if (mark.tile) {
    // Tiling is laid out in the mark's own turned frame, so the grid stays
    // square to the mark however far round it has been turned.
    const reach = Math.hypot(canvas.width, canvas.height);
    const stepX = width + shortest * 0.08;
    const stepY = height * 2.6;
    ctx.translate(canvas.width / 2, canvas.height / 2);
    ctx.rotate(radians);
    for (let y = -reach / 2; y <= reach / 2; y += stepY) {
      for (let x = -reach / 2; x <= reach / 2; x += stepX) {
        paint(x, y);
      }
    }
  } else {
    const at = anchorPoint(mark.anchor);
    const x = pad + at.x * Math.max(0, canvas.width - 2 * pad - width);
    const y = pad + at.y * Math.max(0, canvas.height - 2 * pad - height);
    ctx.translate(x + width / 2, y + height / 2);
    ctx.rotate(radians);
    paint(-width / 2, -height / 2);
  }

  ctx.restore();
}

async function encode(
  canvas: OffscreenCanvas,
  ctx: Canvas2D,
  codec: Codec,
  quality: number,
): Promise<Blob> {
  if (codec === "avif") {
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height);
    const bytes = await encodeAvif(pixels, quality);
    return new Blob([bytes as unknown as BlobPart], { type: MIME.avif });
  }

  const type = MIME[codec];
  const blob = await canvas.convertToBlob(
    codec === "png" ? { type } : { type, quality },
  );
  // A canvas asked for a format it does not know hands back a PNG under the
  // name it was given. Saying so beats writing a mislabelled file.
  if (blob.type !== type) {
    throw new Error(`This browser cannot write ${codec.toUpperCase()}`);
  }
  return blob;
}

/** Puts the source file's EXIF back on, for the one case where that is possible. */
async function reattach(blob: Blob, job: RenderJob): Promise<Blob> {
  if (job.metadata !== "keep" || job.codec !== "jpg" || !job.metadataFrom) return blob;
  if (!job.metadataFrom.type.includes("jpeg")) return blob;

  const app1 = carryOver(new Uint8Array(await job.metadataFrom.arrayBuffer()), true);
  if (!app1) return blob;

  const written = withApp1(new Uint8Array(await blob.arrayBuffer()), app1);
  return new Blob([written as unknown as BlobPart], { type: MIME.jpg });
}

/** The size an image will come out at, without drawing a pixel of it. */
export function outputSize(
  source: Size,
  crop: Box | null,
  turn: Turn,
  tilt: number,
  resize: ResizeSpec,
): Size {
  const edited = editedSize(source, crop, turn, tilt);
  return targetSize(edited, specFor(resize, tilt));
}

export async function render(job: RenderJob): Promise<Rendered> {
  const full = await decodeImage(job.blob, { imageOrientation: "from-image" });
  const source: Size = { width: full.width, height: full.height };

  const kept = job.crop ? boxToPixels(job.crop, source) : source;
  const edited = editedSize(source, job.crop, job.turn, job.tilt);
  const target = targetSize(edited, specFor(job.resize, job.tilt));

  // The resample is done in the image's own axes, so a quarter turn swaps
  // which target edge each source edge has to reach.
  const scaleX = target.width / edited.width;
  const scaleY = target.height / edited.height;
  const wanted: Size = isQuarterTurned(job.turn)
    ? {
        width: Math.max(1, Math.round(kept.width * scaleY)),
        height: Math.max(1, Math.round(kept.height * scaleX)),
      }
    : {
        width: Math.max(1, Math.round(kept.width * scaleX)),
        height: Math.max(1, Math.round(kept.height * scaleY)),
      };

  const bitmap = await prepare(full, job.crop, wanted);

  const canvas = new OffscreenCanvas(target.width, target.height);
  const ctx = context(canvas);

  // JPEG has nowhere to put transparency, so it is matted rather than blackened.
  if (!keepsAlpha(job.codec)) {
    ctx.fillStyle = job.matte;
    ctx.fillRect(0, 0, canvas.width, canvas.height);
  }

  ctx.save();
  ctx.translate(target.width / 2, target.height / 2);
  if (job.tilt !== 0) ctx.rotate((job.tilt * Math.PI) / 180);
  if (job.turn !== 0) ctx.rotate((job.turn * Math.PI) / 180);
  ctx.scale(job.flip.horizontal ? -1 : 1, job.flip.vertical ? -1 : 1);
  ctx.drawImage(bitmap, -bitmap.width / 2, -bitmap.height / 2);
  ctx.restore();
  bitmap.close();

  if (job.watermark) {
    const art =
      job.watermark.kind === "image" && job.watermark.image
        ? await decodeImage(job.watermark.image.blob)
        : null;
    drawWatermark(ctx, target, job.watermark, art);
    art?.close();
  }

  const encoded = await encode(canvas, ctx, job.codec, job.quality);
  return { blob: await reattach(encoded, job), width: target.width, height: target.height };
}
