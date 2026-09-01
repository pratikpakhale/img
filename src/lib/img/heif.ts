/**
 * HEIC and HEIF, through libheif compiled to WebAssembly.
 *
 * The decoder is copied into public/ at install time and loaded from this
 * origin — the same arrangement as the ONNX runtime, and for the same reason:
 * `connect-src 'self'` has to hold while an iPhone photo is being read. It is
 * a megabyte and a half of emscripten output, so it is left out of the bundle
 * entirely rather than rebuilt on every build.
 */

import type { Raster } from "./decoders";

/** Written by scripts/vendor-assets.mjs. Same origin, never a CDN. */
const DECODER_URL = "/codecs/libheif.mjs";

type Pixels = { data: Uint8ClampedArray<ArrayBuffer>; width: number; height: number };

type HeifImage = {
  get_width(): number;
  get_height(): number;
  display(into: Pixels, done: (result: Pixels | null) => void): void;
  free(): void;
};

export type HeifDecoder = { decode(bytes: Uint8Array): HeifImage[] };

type HeifModule = { HeifDecoder: new () => HeifDecoder };

type Factory = (options?: Record<string, unknown>) => HeifModule;

/**
 * An emscripten module is handed back before its runtime is up, so the caller
 * has to wait to be told. Exported because a test can load libheif from disk
 * and needs the same wait.
 */
export function start(factory: Factory): Promise<HeifModule> {
  let ready!: () => void;
  const running = new Promise<void>((resolve) => {
    ready = resolve;
  });
  const heif = factory({ noInitialRun: true, onRuntimeInitialized: () => ready() });
  return running.then(() => heif);
}

let loading: Promise<HeifModule> | null = null;

function load(): Promise<HeifModule> {
  if (!loading) {
    loading = (async () => {
      const vendored = (await import(
        /* webpackIgnore: true */ /* turbopackIgnore: true */ DECODER_URL
      )) as { default: Factory };
      return start(vendored.default);
    })().catch((error: unknown) => {
      // A failed load must not poison every later attempt.
      loading = null;
      throw new Error(
        error instanceof Error && /Failed to (fetch|resolve)|404/.test(error.message)
          ? "The HEIF decoder is not installed. Run `npm run vendor` and reload."
          : "The HEIF decoder would not load",
      );
    });
  }
  return loading;
}

/**
 * The decode itself. Kept apart from the loading so it can be run against the
 * real libheif without a browser to fetch it in.
 */
export async function readHeif(decoder: HeifDecoder, bytes: Uint8Array): Promise<Raster> {
  const images = decoder.decode(bytes);
  if (images.length === 0) throw new Error("There is no image in that HEIF file");

  // A live photo or a burst is several top-level images; the first is the one
  // the phone shows.
  const image = images[0];
  try {
    const width = image.get_width();
    const height = image.get_height();
    const into: Pixels = { data: new Uint8ClampedArray(width * height * 4), width, height };

    const shown = await new Promise<Pixels>((resolve, reject) => {
      image.display(into, (result) =>
        result ? resolve(result) : reject(new Error("That HEIF image would not decode")),
      );
    });

    // libheif applies the rotation and mirroring the file recorded as it
    // decodes, so what comes out is already the right way up.
    return { data: shown.data, width, height, orientation: 1 };
  } finally {
    for (const held of images) held.free();
  }
}

/**
 * libheif holds one parsed file at a time and frees it when the next arrives,
 * so one decoder is kept and files are put through it one at a time. Two at
 * once would have the first reading a context the second had already released.
 */
let decoder: HeifDecoder | null = null;
let queue: Promise<unknown> = Promise.resolve();

export function decodeHeif(bytes: Uint8Array): Promise<Raster> {
  const next = queue.then(
    () => decodeOne(bytes),
    () => decodeOne(bytes),
  );
  queue = next;
  return next;
}

async function decodeOne(bytes: Uint8Array): Promise<Raster> {
  const heif = await load();
  decoder ??= new heif.HeifDecoder();
  return readHeif(decoder, bytes);
}
