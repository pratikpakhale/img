/**
 * Getting pixels out of a file, on the thread that asks. The browser is tried
 * first — it draws JPEG, PNG, WebP, AVIF, GIF and BMP itself, faster than
 * anything the app could ship, and in Safari it draws HEIC too. Only when it
 * refuses is the file sniffed and handed to a decoder of the app's own.
 *
 * The main thread does not use this: it goes through `decode-client.ts`, so a
 * twelve megapixel HEIC never stops the grid from drawing. Code that is
 * already in a worker uses this directly rather than starting another one.
 */

import { UNREADABLE, decodeWith, decoderFor } from "./decoders";

export async function decodeImage(
  blob: Blob,
  options?: ImageBitmapOptions,
): Promise<ImageBitmap> {
  try {
    return await createImageBitmap(blob, options);
  } catch {
    const decoder = await decoderFor(blob);
    if (!decoder) throw new Error(UNREADABLE);
    return decodeWith(decoder, blob);
  }
}
