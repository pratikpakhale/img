/**
 * Turning a file into something the workspace can hold. Decoding is the test:
 * a file the browser will not draw is a file this app cannot work with, and
 * saying so at intake is kinder than saying it at export.
 */

import { decodeOffThread } from "./decode-client";
import { readMetadata } from "./exif";
import type { Source } from "./types";

let ids = 0;

function nextId() {
  ids += 1;
  return `s${ids}`;
}

/**
 * EXIF orientation is applied here and nowhere else. Every size the app quotes
 * and every pixel it draws is of the image the right way up, so a turned photo
 * is never turned twice.
 */
export async function openSource(file: File): Promise<Source> {
  const bitmap = await decodeOffThread(file, { imageOrientation: "from-image" });

  const width = bitmap.width;
  const height = bitmap.height;
  bitmap.close();

  return {
    id: nextId(),
    name: file.name || "image",
    // A file dragged out of an archive can arrive with no type at all.
    type: file.type || guessType(file.name),
    bytes: file.size,
    width,
    height,
    blob: file,
    exif: await readMetadata(file),
  };
}

const BY_EXTENSION: Record<string, string> = {
  jpg: "image/jpeg",
  jpeg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
  gif: "image/gif",
  bmp: "image/bmp",
  heic: "image/heic",
  heif: "image/heif",
  tif: "image/tiff",
  tiff: "image/tiff",
};

function guessType(name: string) {
  const extension = name.split(".").pop()?.toLowerCase() ?? "";
  return BY_EXTENSION[extension] ?? "image/png";
}
