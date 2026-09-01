# IMG.

An image workbench that runs entirely in the browser. Resize, crop, rotate,
tilt, flip, compress, convert between JPG/PNG/WebP/AVIF, watermark, strip
metadata and remove backgrounds — without a byte of the picture leaving the
device.

Opens JPEG, PNG, WebP, AVIF, GIF, BMP, **HEIC/HEIF** and **TIFF**. The last two
are read only: an iPhone photo or a scan comes in and leaves as a JPG, PNG,
WebP or AVIF, because HEIC encoding is patent-encumbered and a TIFF is nobody's
idea of a finished file.

## Why it is built this way

Upload-based image sites ask you to trust a retention policy, and a photo is a
worse thing to hand over than a document: it knows the camera, the date, and
often the coordinates. IMG. removes the question — there is no server in a
photo's life, and two structural choices keep it that way rather than leaving
it to good intentions.

- **A browser-enforced lock.** `next.config.ts` serves the app under
  `connect-src 'self'` and `form-action 'none'`, so exfiltration is blocked by
  the browser, not by our good intentions.
- **Fully static.** Every route prerenders. No server action, no API route, no
  request that could carry an image. The AVIF encoder, the ONNX runtime and the
  background-removal model are vendored into `public/` by
  `scripts/vendor-assets.mjs`, so nothing is fetched from a CDN at runtime —
  including at the moment a photo is being segmented.

## One bench, not twenty tools

Every other image site is a directory of endpoints because each one is a
different server job. With no server there is nothing to route to, so the whole
app is a single pipeline with three stations:

1. **Bring images in** — they land in one grid, whatever they are, including
   the two formats no browser will draw. What each file was carrying is shown
   at intake, not buried in a setting.
2. **Edit them** — select, drag, turn, tilt, flip, crop, cut the background out.
   Crop is one overlay applied to the current selection, not a mode or a route.
3. **Decide how they come out** — the bar holds three panels: size, format,
   finish. It reports the size the export will actually be, because it measured
   it.

Landing-page cards are doors into that same room with a different starting
position, not separate tools.

## Stack

| Concern | Choice | Licence |
| --- | --- | --- |
| Framework | Next.js 16 (App Router, Turbopack), React 19 | MIT |
| Drawing, resampling, encoding | `OffscreenCanvas` in a worker | — |
| AVIF encoding | [`@jsquash/avif`](https://www.npmjs.com/package/@jsquash/avif) — the Squoosh libavif build | Apache-2.0 |
| HEIC/HEIF decoding | [`libheif-js`](https://www.npmjs.com/package/libheif-js) — libheif built with Emscripten | LGPL-3.0 |
| TIFF decoding | [`utif2`](https://www.npmjs.com/package/utif2) | MIT |
| Background removal | `onnxruntime-web` running U²-Netp | MIT / Apache-2.0 |
| Metadata reading | `exifr` | MIT |
| Worker bridge | `comlink` | Apache-2.0 |
| Zip | `fflate` | MIT |
| State | `zustand` | MIT |
| Styling | Tailwind CSS v4 | MIT |

Larger and better segmentation models exist — IS-Net general-use is the usual
choice — but at 176 MB it could only ever be a CDN download with a warning
attached, which is the thing this app exists not to do. U²-Netp is 4.5 MB,
Apache-2.0, and can simply be shipped.

## How the pieces fit

```
main thread                           workers
───────────                           ───────
thumbnails, previews (CSS)            render  → crop, flip, turn, tilt, resize,
intake, EXIF (exifr)                            watermark, encode
plan, naming, estimate readout          ↑ src/lib/img/worker.ts via Comlink
  ↓                                   cutout  → U²-Netp through onnxruntime-web
export → zip (fflate) → download        ↑ src/lib/img/cutout-worker.ts, started
                                          on first use and not before
                                      decode  → HEIC through libheif, TIFF
                                                through UTIF
                                        ↑ src/lib/img/decode-worker.ts, started
                                          only when such a file turns up
```

Every decode goes through `src/lib/img/decode.ts`, which asks the browser first
and reaches for a decoder of its own only once the browser has refused — so a
JPEG costs exactly what it always did, and a HEIC costs a megabyte and a half
fetched from this origin. `keep` resolves both to PNG, the same way it already
resolves a GIF.

`src/lib/img/pipeline.ts` holds the drawing with no worker coupling, so it can
be reasoned about — and its geometry exercised — on its own. `worker.ts` only
exposes it.

Export is a chain of steps, in this order:

```
plan → render each image → collect → one file, or a zip → download
```

## Three things worth knowing

**Stripping metadata costs nothing.** It is the default, and if it is the only
thing asked of a JPEG the file is not re-encoded at all: the EXIF, IPTC and
comment segments are cut out and the entropy-coded scan is copied across
untouched. Asking to *keep* metadata is the case that needs work — the original
APP1 block is lifted onto the new file, with the orientation tag reset, because
the pixels were already turned the right way up on the way in.

**The estimate is measured, not guessed.** One image is put through the real
pipeline at the real settings and its size read off. Quoting a figure derived
from a quality number is how every other compressor's estimate ends up a lie.
Only one image is measured, so the total shown is that figure scaled by the
count and labelled as approximate.

**A tilt keeps the aspect ratio.** A stretched, tilted rectangle has no
meaningful bounding box, so asking for both silently means the ratio wins. The
turn and the crop have no such caveat.

## Running it

```bash
npm install      # also vendors the codec, the runtime and the model
npm run dev      # http://localhost:3000
npm run build
npm run lint
npm test         # the pure logic: geometry, grid ops, resize maths, planning, JPEG surgery
```

Node 24 LTS (see `.nvmrc`).

`npm install` runs `scripts/vendor-assets.mjs`, which copies the AVIF encoder,
the HEIF decoder and the ONNX runtime out of `node_modules` and downloads the
4.5 MB model. That
download is the only time this project touches the network for an asset; if it
fails, the install still succeeds, the rest of the app still works, and
`npm run vendor` will try again. The vendored files are gitignored — they are
build output, not source.

The first background removal in a session fetches about 18 MB from this origin
(the runtime and the model) and then caches. Nothing else in the app needs it.
The first HEIC opened fetches 1.5 MB the same way, and nothing that never opens
one ever asks for it.

## Deploying

The app is fully static and can be exported. The security headers in
`next.config.ts` are applied by `next start`; a static host must be configured
to send them itself, or the browser-enforced half of the promise is lost.
