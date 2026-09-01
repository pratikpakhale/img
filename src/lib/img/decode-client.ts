/**
 * The main thread's way in to the decoders the browser does not have. The
 * native attempt is made here, where it costs nothing; only a file that needs
 * WebAssembly is sent to the worker — started on first use and not before,
 * because libheif is a megabyte most sessions never ask for.
 */

import * as Comlink from "comlink";
import { UNREADABLE, decoderFor } from "./decoders";
import type { DecodeWorkerApi } from "./decode-worker";

let worker: Worker | null = null;
let remote: Comlink.Remote<DecodeWorkerApi> | null = null;

function engine(): Comlink.Remote<DecodeWorkerApi> {
  if (!remote) {
    worker = new Worker(new URL("./decode-worker.ts", import.meta.url), {
      type: "module",
      name: "img-decode",
    });
    remote = Comlink.wrap<DecodeWorkerApi>(worker);
  }
  return remote;
}

/**
 * Frees libheif. Only ever called when the workspace is emptied: its heap has
 * grown to hold the largest photo it was given and will not shrink on its own.
 */
export function shutdown() {
  worker?.terminate();
  worker = null;
  remote = null;
}

export async function decodeOffThread(
  blob: Blob,
  options?: ImageBitmapOptions,
): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, options);
  } catch {
    const decoder = await decoderFor(blob);
    if (!decoder) throw new Error(UNREADABLE);
    return engine().decode(decoder, blob);
  }
}
