/**
 * No browser will write AVIF from a canvas — Chrome quietly hands back a PNG
 * if you ask — so the encoder is WebAssembly. It is loaded from this origin, as
 * a `.wasm` copied into public/ at install time, so `connect-src 'self'` holds.
 */

// The emscripten factory only ever fetches through the instantiate hook below,
// so bundling the glue does not drag the 3.5 MB binary into the JS graph.
import avifEncoder from "@jsquash/avif/codec/enc/avif_enc.js";

/** Written by scripts/vendor-assets.mjs. Same origin, never a CDN. */
const WASM_URL = "/codecs/avif_enc.wasm";

type AvifModule = {
  encode(
    data: BufferSource,
    width: number,
    height: number,
    options: Record<string, unknown>,
  ): Uint8Array | null;
};

let loading: Promise<AvifModule> | null = null;

async function compile(): Promise<WebAssembly.Module> {
  const response = await fetch(WASM_URL);
  if (!response.ok) {
    throw new Error(
      "The AVIF encoder is not installed. Run `npm run vendor` and reload.",
    );
  }
  // Streaming needs the server to say application/wasm; not every static host
  // does, and the fallback costs one extra copy rather than the whole feature.
  try {
    return await WebAssembly.compileStreaming(response.clone());
  } catch {
    return WebAssembly.compile(await response.arrayBuffer());
  }
}

function load(): Promise<AvifModule> {
  if (!loading) {
    loading = (async () => {
      const wasm = await compile();
      return (await avifEncoder({
        noInitialRun: true,
        instantiateWasm: (
          imports: WebAssembly.Imports,
          ready: (instance: WebAssembly.Instance) => void,
        ) => {
          const instance = new WebAssembly.Instance(wasm, imports);
          ready(instance);
          return instance.exports;
        },
      })) as AvifModule;
    })().catch((error) => {
      // A failed load must not poison every later attempt.
      loading = null;
      throw error;
    });
  }
  return loading;
}

/**
 * `quality` is the app's 0-to-1 scale; libavif counts 0 to 100. Speed 6 is the
 * fastest setting that still beats a JPEG of the same size on this hardware.
 */
export async function encodeAvif(image: ImageData, quality: number): Promise<Uint8Array> {
  const encoder = await load();
  const output = encoder.encode(image.data, image.width, image.height, {
    quality: Math.round(Math.min(1, Math.max(0, quality)) * 100),
    qualityAlpha: -1,
    denoiseLevel: 0,
    tileColsLog2: 0,
    tileRowsLog2: 0,
    speed: 6,
    subsample: 1,
    chromaDeltaQ: false,
    sharpness: 0,
    tune: 0,
    enableSharpYUV: false,
    bitDepth: 8,
  });
  if (!output) throw new Error("The AVIF encoder gave up on this image");
  // The view points into wasm memory, which the next encode will reuse.
  return new Uint8Array(output);
}
