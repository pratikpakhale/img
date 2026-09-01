/**
 * Everything about files entering the workspace: what the app accepts, and the
 * landing-page handoff.
 */

/**
 * What the file picker offers. Whether a file decodes is settled at intake.
 * HEIC and TIFF are here because the app carries decoders for them; they are
 * still not formats anything comes back out as.
 */
export const ACCEPT =
  "image/jpeg,image/png,image/webp,image/avif,image/gif,image/bmp,image/heic,image/heif,image/tiff," +
  ".jpg,.jpeg,.png,.webp,.avif,.gif,.bmp,.heic,.heif,.tif,.tiff";

const NAMES = /\.(jpe?g|png|webp|avif|gif|bmp|heic|heif|tiff?)$/i;

/**
 * A file worth trying to decode. The type a browser reports is the better
 * signal, but a file dragged out of an archive can arrive with none at all.
 */
export function usableFiles(list: FileList | File[] | null): File[] {
  if (!list) return [];
  return [...list].filter(
    (file) => file.type.startsWith("image/") || NAMES.test(file.name),
  );
}

/**
 * Files chosen on the landing page are handed to the workbench through module
 * state rather than the URL. They are never serialized, never persisted, and
 * the reference is dropped the moment the workbench picks them up.
 */
let pending: File[] = [];

export function handOff(files: FileList | File[]) {
  pending = [...files];
}

export function collect(): File[] {
  const files = pending;
  pending = [];
  return files;
}
