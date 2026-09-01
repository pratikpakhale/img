/// <reference lib="webworker" />
import * as Comlink from "comlink";
import * as ort from "onnxruntime-web/wasm";
import { decodeImage } from "./decode";

/**
 * Background removal, on this device. The model and the runtime are both
 * copied into public/ at install time and fetched from this origin, so the app
 * keeps `connect-src 'self'` and nothing about the image is ever sent anywhere.
 *
 * U²-Netp (Apache-2.0) at 320×320: a salient-object model, so it keeps what the
 * picture is of and drops the rest. It is the small variant — 4.5 MB rather
 * than 176 MB — which is what makes vendoring it honest rather than a download
 * warning in a trench coat.
 */

const MODEL_URL = "/models/u2netp.onnx";
const SIZE = 320;
const MEAN = [0.485, 0.456, 0.406];
const STD = [0.229, 0.224, 0.225];

export type Stage = "loading" | "thinking" | "matting";

let session: Promise<ort.InferenceSession> | null = null;

function open(): Promise<ort.InferenceSession> {
  if (!session) {
    ort.env.wasm.wasmPaths = "/onnx/";
    // Threads need SharedArrayBuffer, which needs cross-origin isolation. The
    // app does not ask for that, so this stays honest about being single-file.
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.proxy = false;

    session = ort.InferenceSession.create(MODEL_URL, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all",
    }).catch((error) => {
      session = null;
      throw new Error(
        error instanceof Error && error.message.includes("404")
          ? "The cutout model is not installed. Run `npm run vendor` and reload."
          : "The cutout model would not load",
      );
    });
  }
  return session;
}

function context(canvas: OffscreenCanvas) {
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) throw new Error("This browser would not give the app a canvas");
  return ctx;
}

/** The model wants planar, normalised channels; a canvas gives interleaved bytes. */
function toTensor(pixels: Uint8ClampedArray): Float32Array {
  const area = SIZE * SIZE;
  const input = new Float32Array(3 * area);
  for (let index = 0; index < area; index += 1) {
    const at = index * 4;
    input[index] = (pixels[at] / 255 - MEAN[0]) / STD[0];
    input[area + index] = (pixels[at + 1] / 255 - MEAN[1]) / STD[1];
    input[2 * area + index] = (pixels[at + 2] / 255 - MEAN[2]) / STD[2];
  }
  return input;
}

/**
 * The network's confidence is only meaningful relative to itself, so the map is
 * stretched to the full range before it is believed as an alpha channel.
 */
function toAlpha(map: Float32Array): ImageData {
  let low = Infinity;
  let high = -Infinity;
  for (const value of map) {
    if (value < low) low = value;
    if (value > high) high = value;
  }
  const span = high - low || 1;

  const image = new ImageData(SIZE, SIZE);
  for (let index = 0; index < SIZE * SIZE; index += 1) {
    const at = index * 4;
    image.data[at] = 255;
    image.data[at + 1] = 255;
    image.data[at + 2] = 255;
    image.data[at + 3] = Math.round(((map[index] - low) / span) * 255);
  }
  return image;
}

async function cut(blob: Blob, report: (stage: Stage) => void): Promise<Blob> {
  report("loading");
  const model = await open();

  const bitmap = await decodeImage(blob, { imageOrientation: "from-image" });

  const small = new OffscreenCanvas(SIZE, SIZE);
  context(small).drawImage(bitmap, 0, 0, SIZE, SIZE);
  const input = toTensor(context(small).getImageData(0, 0, SIZE, SIZE).data);

  report("thinking");
  const outputs = await model.run({
    [model.inputNames[0]]: new ort.Tensor("float32", input, [1, 3, SIZE, SIZE]),
  });
  // U²-Net emits a stack of side outputs; the first is the fused one.
  const map = outputs[model.outputNames[0]].data as Float32Array;

  report("matting");
  const mask = new OffscreenCanvas(SIZE, SIZE);
  context(mask).putImageData(toAlpha(map), 0, 0);

  const out = new OffscreenCanvas(bitmap.width, bitmap.height);
  const ctx = context(out);
  ctx.drawImage(bitmap, 0, 0);
  // Scaling the mask up rather than the image down is what softens the edge:
  // the browser interpolates the alpha, so hair does not come out as steps.
  ctx.imageSmoothingQuality = "high";
  ctx.globalCompositeOperation = "destination-in";
  ctx.drawImage(mask, 0, 0, bitmap.width, bitmap.height);
  bitmap.close();

  // PNG, because there is now transparency worth keeping.
  return out.convertToBlob({ type: "image/png" });
}

const api = {
  async remove(blob: Blob, onStage: (stage: Stage) => void) {
    return cut(blob, onStage);
  },
};

export type CutoutWorkerApi = typeof api;

Comlink.expose(api);
