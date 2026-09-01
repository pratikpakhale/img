import type { Box, Flip, Turn } from "./geometry";

/** One file the user brought in, once it has been decoded. */
export type Source = {
  id: string;
  name: string;
  /** What the file actually is, decided at intake rather than from the name. */
  type: string;
  /** Size of the file on disk, for the "was 2.4 MB" readouts. */
  bytes: number;
  width: number;
  height: number;
  /** The file itself, held so every render starts from the original pixels. */
  blob: Blob;
  exif: Metadata | null;
};

/** What a background removal left behind: the same image, matted out. */
export type Cutout = { blob: Blob; width: number; height: number };

/**
 * One image as it sits in the workspace, carrying everything the user did to
 * it. The source it came from is never modified.
 */
export type Image = {
  id: string;
  sourceId: string;
  turn: Turn;
  tilt: number;
  flip: Flip;
  crop: Box | null;
  cutout: Cutout | null;
};

export type Anchor =
  | "top-left"
  | "top-center"
  | "top-right"
  | "center-left"
  | "center"
  | "center-right"
  | "bottom-left"
  | "bottom-center"
  | "bottom-right";

export const ANCHORS: Anchor[] = [
  "top-left",
  "top-center",
  "top-right",
  "center-left",
  "center",
  "center-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
];

/** An image watermark travels as its own bytes, so the worker can decode it. */
export type WatermarkImage = { name: string; blob: Blob; width: number; height: number };

export type Watermark = {
  kind: "text" | "image";
  text: string;
  image: WatermarkImage | null;
  anchor: Anchor;
  /** 0 to 1. */
  opacity: number;
  /** Fraction of the image's shorter edge the mark is drawn at. */
  scale: number;
  /** Degrees, anticlockwise on screen. */
  angle: number;
  tile: boolean;
  color: string;
};

/** What a file said about itself before the app re-encoded it. */
export type Metadata = {
  make?: string;
  model?: string;
  lens?: string;
  taken?: string;
  iso?: number;
  aperture?: number;
  shutter?: string;
  focal?: number;
  orientation?: number;
  software?: string;
  /** Present at all is the point; the value itself is never shown. */
  hasGps: boolean;
  /** How many fields the file carried, including ones not listed here. */
  fields: number;
};
