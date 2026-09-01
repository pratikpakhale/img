/**
 * Copies every runtime asset the app would otherwise fetch from a CDN into
 * public/, so it can hold `connect-src 'self'` and make no outbound request
 * once it is running. Run by postinstall; safe to re-run.
 *
 *   public/codecs  the AVIF encoder and the HEIF decoder, neither of which
 *                  any browser provides
 *   public/onnx    the ONNX runtime, for background removal
 *   public/models  U²-Netp, the background removal model itself
 *
 * The model is the one thing not already on disk after `npm install`, so it is
 * fetched here — at install time, never at runtime. A failed download leaves
 * the rest of the app working and says what to run to try again.
 */
import { cp, mkdir, readdir, stat, writeFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const modules = join(root, "node_modules");
const publicDir = join(root, "public");

/** U²-Netp, Apache-2.0, as published by the rembg project. 4.5 MB. */
const MODEL_URL =
  "https://github.com/danielgatis/rembg/releases/download/v0.0.0/u2netp.onnx";

async function copy(from, to) {
  await mkdir(dirname(to), { recursive: true });
  await cp(from, to, { force: true });
}

async function sizeOf(path) {
  if (!existsSync(path)) return 0;
  let total = 0;
  for (const entry of await readdir(path, { withFileTypes: true })) {
    const full = join(path, entry.name);
    total += entry.isDirectory() ? await sizeOf(full) : (await stat(full)).size;
  }
  return total;
}

/**
 * AVIF only needs the encoder — every target browser decodes one already.
 * HEIF is the other way round: nothing but Safari decodes one, and nothing
 * here ever writes one, so libheif is vendored as a decoder and no more.
 */
async function vendorCodecs() {
  await copy(
    join(modules, "@jsquash/avif/codec/enc/avif_enc.wasm"),
    join(publicDir, "codecs/avif_enc.wasm"),
  );
  // The bundled build: emscripten glue with the binary inside it. libheif's
  // split build reaches for `fs` on the way past, which no browser bundler can
  // resolve, and this one is loaded rather than bundled anyway.
  await copy(
    join(modules, "libheif-js/libheif-wasm/libheif-bundle.mjs"),
    join(publicDir, "codecs/libheif.mjs"),
  );
}

/**
 * The single-threaded CPU build. The threaded one needs SharedArrayBuffer,
 * which needs cross-origin isolation, which this app deliberately does not ask
 * for — so shipping it would only be dead weight.
 */
async function vendorOnnx() {
  const dist = join(modules, "onnxruntime-web/dist");
  for (const name of [
    "ort-wasm-simd-threaded.wasm",
    "ort-wasm-simd-threaded.mjs",
  ]) {
    await copy(join(dist, name), join(publicDir, "onnx", name));
  }
}

async function vendorModel() {
  const target = join(publicDir, "models", "u2netp.onnx");
  if (existsSync(target)) return true;

  await mkdir(dirname(target), { recursive: true });
  try {
    const response = await fetch(MODEL_URL);
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    await writeFile(target, Buffer.from(await response.arrayBuffer()));
    return true;
  } catch (error) {
    console.warn(
      `\n  Could not fetch the background-removal model (${error.message}).` +
        "\n  Everything else works; run `npm run vendor` to try again.\n",
    );
    return false;
  }
}

await vendorCodecs();
await vendorOnnx();
const model = await vendorModel();

const report = await Promise.all(
  ["codecs", "onnx", "models"].map(async (name) => {
    const bytes = await sizeOf(join(publicDir, name));
    return `${name} ${(bytes / 1048576).toFixed(1)} MB`;
  }),
);
console.log(
  `Vendored runtime assets: ${report.join(", ")}${model ? "" : " (model missing)"}`,
);
