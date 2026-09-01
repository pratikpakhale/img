/**
 * How big the exported image should be. Every mode ends in the same place — a
 * pixel size — so the rest of the pipeline never asks which one was chosen.
 */

import type { Size } from "./geometry";

export type ResizeMode = "none" | "pixels" | "percent" | "longest";

export type ResizeSpec = {
  mode: ResizeMode;
  /** Wanted pixel size. Null means "whatever the other axis implies". */
  width: number | null;
  height: number | null;
  percent: number;
  longest: number;
  /** With the ratio locked, the image is fitted inside the wanted size. */
  lock: boolean;
  /** Off, an image smaller than the target is left at its own size. */
  upscale: boolean;
};

export const DEFAULT_RESIZE: ResizeSpec = {
  mode: "none",
  width: null,
  height: null,
  percent: 100,
  longest: 1600,
  lock: true,
  upscale: false,
};

/** Nothing downstream can draw a zero-pixel image. */
const MIN = 1;
/** Above this a canvas silently fails to allocate in most browsers. */
export const MAX_EDGE = 16384;

function clamp(value: number) {
  return Math.min(MAX_EDGE, Math.max(MIN, Math.round(value)));
}

function fit(size: Size, box: Size): Size {
  const scale = Math.min(box.width / size.width, box.height / size.height);
  return { width: clamp(size.width * scale), height: clamp(size.height * scale) };
}

function scaleBy(size: Size, factor: number): Size {
  return { width: clamp(size.width * factor), height: clamp(size.height * factor) };
}

/**
 * The size an image comes out at. `size` is the image as it stands after its
 * crop, turn and tilt, so resizing never has to know about any of them.
 */
export function targetSize(size: Size, spec: ResizeSpec): Size {
  const wanted = wantedSize(size, spec);
  if (spec.upscale) return wanted;

  // Not upscaling is a ceiling on each axis, not a reason to give up on the
  // ratio: an image narrower than the target still keeps its shape.
  if (wanted.width <= size.width && wanted.height <= size.height) return wanted;
  return spec.lock || spec.mode !== "pixels"
    ? fit(size, { width: Math.min(wanted.width, size.width), height: Math.min(wanted.height, size.height) })
    : { width: Math.min(wanted.width, size.width), height: Math.min(wanted.height, size.height) };
}

function wantedSize(size: Size, spec: ResizeSpec): Size {
  switch (spec.mode) {
    case "percent":
      return scaleBy(size, Math.max(1, spec.percent) / 100);

    case "longest": {
      const edge = Math.max(size.width, size.height);
      return scaleBy(size, Math.max(MIN, spec.longest) / edge);
    }

    case "pixels": {
      const { width, height } = spec;
      if (width === null && height === null) return { ...size };
      if (!spec.lock) {
        return {
          width: clamp(width ?? size.width),
          height: clamp(height ?? size.height),
        };
      }
      if (width !== null && height !== null) {
        return fit(size, { width: clamp(width), height: clamp(height) });
      }
      return width !== null
        ? scaleBy(size, clamp(width) / size.width)
        : scaleBy(size, clamp(height!) / size.height);
    }

    default:
      return { ...size };
  }
}

/** Whether the spec would leave the image at the size it already is. */
export function isPassthrough(spec: ResizeSpec) {
  if (spec.mode === "none") return true;
  if (spec.mode === "percent") return spec.percent === 100;
  if (spec.mode === "pixels") return spec.width === null && spec.height === null;
  return false;
}

/**
 * The other axis, as the user types one of them. Only meaningful with the ratio
 * locked, which is the only time the field is filled in for them.
 */
export function pairedEdge(size: Size, axis: "width" | "height", value: number) {
  const ratio = size.width / size.height;
  return axis === "width" ? clamp(value / ratio) : clamp(value * ratio);
}
