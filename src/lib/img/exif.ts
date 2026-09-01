/**
 * Reading what a file says about itself. `exifr` is a parser and nothing else:
 * it never touches the network, so showing a user their own metadata costs
 * them no privacy.
 */

import type { Metadata } from "./types";

type Tags = Record<string, unknown>;

function text(value: unknown): string | undefined {
  if (typeof value === "string") return value.trim() || undefined;
  return undefined;
}

function number(value: unknown): number | undefined {
  return typeof value === "number" && Number.isFinite(value) ? value : undefined;
}

/** 1/250 reads better than 0.004, and that is the only reason this exists. */
function shutter(value: unknown): string | undefined {
  const seconds = number(value);
  if (seconds === undefined || seconds <= 0) return undefined;
  return seconds >= 1 ? `${Number(seconds.toFixed(1))}s` : `1/${Math.round(1 / seconds)}s`;
}

const pad = (value: number) => String(value).padStart(2, "0");

/**
 * An EXIF timestamp carries no timezone, so `exifr` reads it as local time.
 * Formatting it back out of its local parts is the only way it comes out
 * saying what the camera wrote — anything through UTC shifts the hour.
 */
function taken(value: unknown): string | undefined {
  if (value instanceof Date && !Number.isNaN(value.getTime())) {
    return (
      `${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())} ` +
      `${pad(value.getHours())}:${pad(value.getMinutes())}:${pad(value.getSeconds())}`
    );
  }
  return text(value);
}

/**
 * Any GPS tag at all, not just a resolved pair of coordinates. `exifr` only
 * works out `latitude` when it has both halves, and a file with one of them is
 * still a file that says where it was taken.
 */
function carriesLocation(tags: Tags) {
  if (number(tags.latitude) !== undefined || number(tags.longitude) !== undefined) return true;
  return Object.keys(tags).some(
    (key) => key.startsWith("GPS") && tags[key] !== undefined && tags[key] !== null,
  );
}

/**
 * Everything worth showing, plus a count of what else was in there. Reading is
 * best-effort by design: a file that will not parse still opens, it just has
 * nothing to say.
 */
export async function readMetadata(blob: Blob): Promise<Metadata | null> {
  let tags: Tags | undefined;
  try {
    const exifr = await import("exifr");
    tags = (await exifr.parse(blob, {
      tiff: true,
      exif: true,
      gps: true,
      translateValues: true,
      reviveValues: true,
      mergeOutput: true,
    })) as Tags | undefined;
  } catch {
    return null;
  }
  if (!tags) return null;

  const fields = Object.keys(tags).length;
  if (fields === 0) return null;

  return {
    make: text(tags.Make),
    model: text(tags.Model),
    lens: text(tags.LensModel) ?? text(tags.LensMake),
    taken: taken(tags.DateTimeOriginal ?? tags.CreateDate ?? tags.ModifyDate),
    iso: number(tags.ISO),
    aperture: number(tags.FNumber),
    shutter: shutter(tags.ExposureTime),
    focal: number(tags.FocalLength),
    orientation: number(tags.Orientation),
    software: text(tags.Software),
    hasGps: carriesLocation(tags),
    fields,
  };
}

/** The lines the metadata panel shows, in the order it shows them. */
export function metadataLines(meta: Metadata): Array<[string, string]> {
  const lines: Array<[string, string]> = [];
  const camera = [meta.make, meta.model].filter(Boolean).join(" ");
  if (camera) lines.push(["Camera", camera]);
  if (meta.lens) lines.push(["Lens", meta.lens]);
  if (meta.taken) lines.push(["Taken", meta.taken]);

  const exposure = [
    meta.shutter,
    meta.aperture ? `f/${meta.aperture}` : undefined,
    meta.iso ? `ISO ${meta.iso}` : undefined,
    meta.focal ? `${Math.round(meta.focal)}mm` : undefined,
  ].filter(Boolean);
  if (exposure.length > 0) lines.push(["Exposure", exposure.join(" · ")]);

  if (meta.software) lines.push(["Software", meta.software]);
  if (meta.hasGps) lines.push(["Location", "Coordinates are in this file"]);
  return lines;
}
