/**
 * A small copy of each image for the grid to draw. The full file is often tens
 * of megabytes; laying twenty of those out at once is what makes a browser
 * stall, and the card only ever needed a few hundred pixels of it.
 */

import { decodeOffThread } from "./decode-client";

const CONCURRENCY = 3;
const cache = new Map<string, string>();
const inflight = new Map<string, Promise<string>>();
const released = new Set<string>();

let active = 0;
const waiting: Array<() => void> = [];

async function gate<T>(task: () => Promise<T>): Promise<T> {
  if (active >= CONCURRENCY) {
    await new Promise<void>((resolve) => waiting.push(resolve));
  }
  active += 1;
  try {
    return await task();
  } finally {
    active -= 1;
    waiting.shift()?.();
  }
}

async function shrink(blob: Blob, edge: number): Promise<Blob> {
  const full = await decodeOffThread(blob, { imageOrientation: "from-image" });
  const scale = Math.min(1, edge / Math.max(full.width, full.height));
  const width = Math.max(1, Math.round(full.width * scale));
  const height = Math.max(1, Math.round(full.height * scale));

  const canvas = new OffscreenCanvas(width, height);
  const ctx = canvas.getContext("2d");
  if (!ctx) {
    full.close();
    throw new Error("This browser would not give the app a canvas");
  }
  ctx.imageSmoothingQuality = "high";
  ctx.drawImage(full, 0, 0, width, height);
  full.close();

  // PNG, because a cutout's transparency is the whole point of showing it.
  return canvas.convertToBlob({ type: "image/png" });
}

/**
 * `key` identifies the pixels, not the file: a background removal makes a new
 * key, so the grid redraws rather than showing the picture it just replaced.
 */
export function thumbnail(key: string, blob: Blob, edge = 480): Promise<string> {
  const ready = cache.get(key);
  if (ready) return Promise.resolve(ready);
  const pending = inflight.get(key);
  if (pending) return pending;

  const job = gate(async () => {
    const small = await shrink(blob, edge);
    // The workspace can have been cleared while this was drawing. Caching now
    // would resurrect an entry no later release covers, and leak the URL for
    // the life of the tab.
    if (released.has(key)) throw new Error("That image was released while drawing");
    const url = URL.createObjectURL(small);
    cache.set(key, url);
    return url;
  }).finally(() => inflight.delete(key));

  inflight.set(key, job);
  return job;
}

export function releaseThumbnail(key: string) {
  released.add(key);
  const url = cache.get(key);
  if (url) URL.revokeObjectURL(url);
  cache.delete(key);
}

export function releaseAllThumbnails() {
  for (const key of cache.keys()) released.add(key);
  for (const url of cache.values()) URL.revokeObjectURL(url);
  cache.clear();
}
