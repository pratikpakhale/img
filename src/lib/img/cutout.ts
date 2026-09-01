import * as Comlink from "comlink";
import type { CutoutWorkerApi, Stage } from "./cutout-worker";
import type { Cutout } from "./types";

export type { Stage };

let worker: Worker | null = null;
let remote: Comlink.Remote<CutoutWorkerApi> | null = null;

/**
 * Started on first use and not before: the runtime and the model together are
 * far larger than the rest of the app, and most sessions never ask for them.
 */
function engine(): Comlink.Remote<CutoutWorkerApi> {
  if (!remote) {
    worker = new Worker(new URL("./cutout-worker.ts", import.meta.url), {
      type: "module",
      name: "img-cutout",
    });
    remote = Comlink.wrap<CutoutWorkerApi>(worker);
  }
  return remote;
}

/** Frees the model. Only ever called when the workspace is emptied. */
export function shutdown() {
  worker?.terminate();
  worker = null;
  remote = null;
}

export async function removeBackground(
  blob: Blob,
  onStage: (stage: Stage) => void,
): Promise<Cutout> {
  const cut = await engine().remove(blob, Comlink.proxy(onStage));
  const bitmap = await createImageBitmap(cut);
  const size = { width: bitmap.width, height: bitmap.height };
  bitmap.close();
  return { blob: cut, ...size };
}
