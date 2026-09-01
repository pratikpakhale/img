# HEIC and TIFF are read, and never written

Two formats reach this app that no browser will draw. HEIC is what an iPhone takes, and outside Safari nothing decodes one; TIFF is what a scanner writes, and nothing decodes one at all. Turning both away meant turning away the two files people most often arrive holding.

Both are therefore decoded by code the app ships: libheif compiled to WebAssembly, and UTIF, a pure-JavaScript TIFF reader. Neither is an output format, and neither will be. HEIC encoding is patent-encumbered, and a TIFF is nobody's idea of a finished file — so `keep` resolves both to PNG, exactly as it already resolved a GIF, and nothing anywhere in the app can name them as a destination.

Decoding runs through one wrapper (`src/lib/img/decode.ts`) which asks the browser first and only reaches for a decoder of its own once the browser has refused. That ordering is what keeps the common case free: a JPEG costs what it always did, Safari keeps its native HEIC path, and the megabyte of libheif is fetched by the sessions that open a HEIC and by no others. The decode happens in a worker of its own (`decode-worker.ts`), started on first use, so a twelve megapixel photo never stops the grid from drawing; code already inside a worker calls the wrapper directly rather than nesting another.

libheif is loaded from `public/codecs/libheif.mjs`, copied there at install time by `scripts/vendor-assets.mjs` — the same arrangement as the ONNX runtime, and for the same reason: `connect-src 'self'` has to hold while an iPhone photo is being read. The pre-bundled build is used because libheif's split build reaches for Node's `fs` on the way past, which no browser bundler can resolve; loading it rather than bundling it also keeps a megabyte and a half out of every build.

## Consequences

The workbench route's initial JavaScript is unchanged but for the wrapper itself — about 2 KB. UTIF is a lazily-imported 105 KB chunk; libheif is not in the bundle at all.

A HEIC is decoded again every time its pixels are needed, because a source is never modified and the file it holds is still a HEIC — once at intake, once for the thumbnail, and once per export or estimate. For a large photo that is roughly a second each time. Caching decoded pixels would mean holding tens of megabytes per source, which is the worse trade for a batch.

`libheif-js` is LGPL-3.0, the only such dependency here. It is loaded as a separate, unmodified file rather than linked into the bundle, which is the arrangement the licence is written for.
