/// <reference lib="webworker" />
import * as Comlink from "comlink";
import { decodeWith, type Decoder } from "./decoders";

/**
 * HEIC and TIFF, decoded away from the thread that is drawing the grid. The
 * bitmap is transferred rather than copied, so a large photo crosses back
 * without being duplicated.
 */
const api = {
  async decode(decoder: Decoder, blob: Blob) {
    const bitmap = await decodeWith(decoder, blob);
    return Comlink.transfer(bitmap, [bitmap]);
  },
};

export type DecodeWorkerApi = typeof api;

Comlink.expose(api);
