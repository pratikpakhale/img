import * as Comlink from "comlink";
import type { ImageWorkerApi } from "./worker";

let remote: Comlink.Remote<ImageWorkerApi> | null = null;

/**
 * The drawing side of the app. Kept warm for the life of the tab: it holds
 * nothing between jobs, and starting one costs more than leaving it running.
 */
export function engine(): Comlink.Remote<ImageWorkerApi> {
  if (!remote) {
    const worker = new Worker(new URL("./worker.ts", import.meta.url), {
      type: "module",
      name: "img-engine",
    });
    remote = Comlink.wrap<ImageWorkerApi>(worker);
  }
  return remote;
}
