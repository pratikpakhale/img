/**
 * Which formats this browser can actually write. Asking matters: a canvas
 * asked for a format it does not know hands back a PNG under the requested
 * name, so an unchecked "convert to AVIF" would silently produce PNGs.
 */

import { MIME, type Codec } from "./plan";

/**
 * A canvas that has never been drawn on has no context mode, and asking one for
 * a blob throws rather than answering — which would have the probe report that
 * this browser can write nothing at all.
 */
function surface(): OffscreenCanvas | HTMLCanvasElement | null {
  const canvas =
    typeof OffscreenCanvas !== "undefined"
      ? new OffscreenCanvas(4, 4)
      : typeof document !== "undefined"
        ? Object.assign(document.createElement("canvas"), { width: 4, height: 4 })
        : null;
  if (!canvas) return null;

  const ctx = canvas.getContext("2d") as
    | OffscreenCanvasRenderingContext2D
    | CanvasRenderingContext2D
    | null;
  if (!ctx) return null;
  ctx.fillStyle = "#808080";
  ctx.fillRect(0, 0, 4, 4);
  return canvas;
}

async function writes(canvas: OffscreenCanvas | HTMLCanvasElement, codec: Codec) {
  const type = MIME[codec];
  try {
    if (canvas instanceof OffscreenCanvas) {
      return (await canvas.convertToBlob({ type })).type === type;
    }
    return canvas.toDataURL(type).startsWith(`data:${type}`);
  } catch {
    return false;
  }
}

let probed: Promise<Set<Codec>> | null = null;

/**
 * AVIF is always in the answer: it goes through the WebAssembly encoder, which
 * every browser that can run this app can run.
 */
export function writableCodecs(): Promise<Set<Codec>> {
  if (!probed) {
    probed = (async () => {
      const found = new Set<Codec>(["avif"]);
      const canvas = surface();
      if (!canvas) return found;
      for (const codec of ["jpg", "png", "webp"] as Codec[]) {
        if (await writes(canvas, codec)) found.add(codec);
      }
      return found;
    })();
  }
  return probed;
}
