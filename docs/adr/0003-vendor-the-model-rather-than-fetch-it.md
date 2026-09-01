# The background-removal model is vendored, not downloaded at runtime

Background removal is the one feature that wants a large asset. The obvious library, `@imgly/background-removal`, fetches its weights from a CDN at inference time; so does every hosted alternative. Either would have made `connect-src 'self'` impossible to hold — and that header is the product, not hardening. An app that promises a photo never leaves the device cannot make a network request while it is looking at that photo.

The model is therefore fetched once, at install time, by `scripts/vendor-assets.mjs`, into `public/models/`, and served from this origin. The runtime is `onnxruntime-web`, whose WebAssembly is copied out of `node_modules` the same way.

Which model follows from the size. IS-Net general-use segments better, but at 176 MB it could only ever be a warned-about download. U²-Netp is 4.5 MB and Apache-2.0, and can simply be shipped.

## Consequences

`npm install` needs the network once, and prints a warning rather than failing if it cannot reach the release — the rest of the app is unaffected and `npm run vendor` retries. The vendored files are gitignored as build output.

Threads are left off: they need `SharedArrayBuffer`, which needs cross-origin isolation, which this app does not ask for. Segmentation is single-threaded and takes a few seconds on a large photo. That is the trade — a slower cutout, and no request.
