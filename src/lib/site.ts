/**
 * The one place the app's public identity is written down. Canonical URLs, the
 * sitemap, the manifest and every social card derive from here, so they cannot
 * drift apart.
 */

export const SITE_URL = "https://img.pakhale.com";

export const SITE_NAME = "IMG.";

export const SITE_TITLE = "Resize, convert and compress images without uploading";

export const SITE_DESCRIPTION =
  "Resize, crop, rotate, compress, convert, watermark and remove backgrounds from images in your browser. No uploads, no account — your photos never leave the device.";

export const SITE_TAGLINE = "No server ever sees your photos";

/**
 * Bumped when the pages themselves change, rather than derived from the clock:
 * a lastmod that moves on every deploy teaches crawlers to ignore it.
 */
export const CONTENT_UPDATED = new Date("2026-09-01");

export const KEYWORDS = [
  "resize image",
  "crop image",
  "compress image",
  "convert image to webp",
  "convert image to avif",
  "png to jpg",
  "jpg to webp",
  "rotate image",
  "watermark image",
  "remove image background",
  "strip exif data",
  "view exif data",
  "batch resize images",
  "offline image editor",
  "image editor no upload",
];
