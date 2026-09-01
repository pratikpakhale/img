/**
 * libheif's pre-bundled build — emscripten glue with the WebAssembly inside it
 * — ships without types. It is not imported by the app, which loads its own
 * vendored copy from public/ at runtime; only the tests reach for it directly,
 * to exercise the decode against the real thing.
 */
declare module "libheif-js/libheif-wasm/libheif-bundle.mjs" {
  const factory: (options?: Record<string, unknown>) => unknown;
  export default factory;
}
