/**
 * How the workspace comes out: the output config, and the plan it produces.
 * The plan is the single answer to "what files will I get", so what the bar
 * says and what the download contains can never disagree.
 */

import { stripExtension } from "@/lib/format";
import { DEFAULT_RESIZE, isPassthrough, type ResizeSpec } from "./resize";
import type { Anchor, Image, Source, Watermark } from "./types";

/** `keep` leaves each image in the format it arrived as. */
export type Format = "keep" | "jpg" | "png" | "webp" | "avif";

/** A format an image can actually be written as. */
export type Codec = Exclude<Format, "keep">;

/** What happens to a file's own metadata on the way out. */
export type MetadataChoice = "strip" | "keep";

export type OutputConfig = {
  format: Format;
  resize: ResizeSpec;
  /** 0 to 1, for the formats that have a say in it. */
  quality: number;
  watermark: Watermark | null;
  metadata: MetadataChoice;
  /** What shows through where a transparent image is written to JPG. */
  matte: string;
};

export const MIME: Record<Codec, string> = {
  jpg: "image/jpeg",
  png: "image/png",
  webp: "image/webp",
  avif: "image/avif",
};

export const EXTENSION: Record<Codec, string> = {
  jpg: "jpg",
  png: "png",
  webp: "webp",
  avif: "avif",
};

export const CODECS: Codec[] = ["jpg", "png", "webp", "avif"];

/** PNG is the odd one out: its quality slider would change nothing. */
export const LOSSY: Codec[] = ["jpg", "webp", "avif"];

export function isLossy(codec: Codec) {
  return LOSSY.includes(codec);
}

/** Only these keep an alpha channel; a JPG has to be matted onto something. */
export function keepsAlpha(codec: Codec) {
  return codec !== "jpg";
}

const FROM_MIME: Record<string, Codec> = {
  "image/jpeg": "jpg",
  "image/jpg": "jpg",
  "image/png": "png",
  "image/webp": "webp",
  "image/avif": "avif",
};

/**
 * The codec a file already is, or null when it is a format the app can open
 * but not write — a GIF, a BMP, a HEIC, a TIFF.
 */
export function codecOf(sourceType: string): Codec | null {
  return FROM_MIME[sourceType.toLowerCase()] ?? null;
}

/**
 * The format an image would be written as. A file the app can open but not
 * write — a GIF, a BMP, a HEIC off a phone, a TIFF off a scanner — becomes a
 * PNG, which is the only lossless choice that can hold whatever it had.
 */
export function codecFor(format: Format, sourceType: string): Codec {
  if (format !== "keep") return format;
  return codecOf(sourceType) ?? "png";
}

export const DEFAULT_WATERMARK: Watermark = {
  kind: "text",
  text: "",
  image: null,
  anchor: "bottom-right",
  opacity: 0.45,
  scale: 0.18,
  angle: 0,
  tile: false,
  color: "#ffffff",
};

export const DEFAULT_OUTPUT: OutputConfig = {
  format: "keep",
  resize: DEFAULT_RESIZE,
  quality: 0.82,
  watermark: null,
  metadata: "strip",
  matte: "#ffffff",
};

/**
 * Where each landing-page door drops the user. It only chooses where the
 * output settings start; the bench itself is the same room whatever the intent.
 */
const INTENT_PRESETS: Record<string, Partial<OutputConfig>> = {
  resize: { resize: { ...DEFAULT_RESIZE, mode: "longest" } },
  crop: {},
  rotate: {},
  compress: { quality: 0.62 },
  convert: { format: "webp" },
  watermark: { watermark: { ...DEFAULT_WATERMARK } },
  metadata: {},
  cutout: { format: "png" },
  batch: {},
};

export const KNOWN_INTENTS = Object.keys(INTENT_PRESETS);

/** Which tool panel an intent opens on. */
export const INTENT_TOOL: Record<string, Tool> = {
  resize: "size",
  crop: "size",
  rotate: "size",
  compress: "format",
  convert: "format",
  watermark: "finish",
  metadata: "finish",
  cutout: "format",
  batch: "format",
};

export type Tool = "size" | "format" | "finish";

export function defaultsFor(intent?: string): OutputConfig {
  const preset = intent ? INTENT_PRESETS[intent] : undefined;
  return { ...DEFAULT_OUTPUT, ...preset };
}

export function toolFor(intent?: string): Tool {
  return (intent && INTENT_TOOL[intent]) || "size";
}

const LABELS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ";

export function sourceLabel(index: number): string {
  return index < LABELS.length ? LABELS[index] : `#${index + 1}`;
}

/**
 * The sources still contributing an image. A source whose image was removed
 * stays in the workspace so the removal can be undone, but until it comes back
 * it names nothing and counts for nothing.
 */
export function presentSources(sources: Source[], images: Image[]): Source[] {
  const live = new Set(images.map((image) => image.sourceId));
  return sources.filter((source) => live.has(source.id));
}

export function labelFor(sources: Source[], sourceId: string): string | null {
  if (sources.length < 2) return null;
  const index = sources.findIndex((source) => source.id === sourceId);
  return index === -1 ? null : sourceLabel(index);
}

/** A zip of several images has no name of its own, and the app's is not one. */
export function baseNameFor(sources: Source[]): string {
  return sources.length === 1 ? stripExtension(sources[0].name) : "images";
}

/** One planned file: which image it is, and what it will be called. */
export type OutputGroup = {
  imageId: string;
  sourceId: string;
  stem: string;
  codec: Codec;
  name: string;
};

/**
 * Two files can easily share a name, and outputs that share a name overwrite
 * each other on the way into a zip. Colliding names are numbered instead.
 */
function withUniqueNames(groups: OutputGroup[]): OutputGroup[] {
  const taken = new Set<string>();
  return groups.map((group) => {
    let stem = group.stem;
    let attempt = 1;
    const suffix = EXTENSION[group.codec];
    while (taken.has(`${stem}.${suffix}`.toLowerCase())) {
      attempt += 1;
      stem = `${group.stem}-${attempt}`;
    }
    taken.add(`${stem}.${suffix}`.toLowerCase());
    return stem === group.stem ? group : { ...group, stem, name: `${stem}.${suffix}` };
  });
}

/**
 * One output per image, in the order the grid shows them. Every count, name and
 * button label the app prints is read off this.
 */
export function planOutputs(
  images: Image[],
  sources: Source[],
  config: OutputConfig,
): OutputGroup[] {
  const byId = new Map(sources.map((source) => [source.id, source]));

  return withUniqueNames(
    images.flatMap((image) => {
      const source = byId.get(image.sourceId);
      if (!source) return [];
      const codec = codecFor(config.format, source.type);
      const stem = stripExtension(source.name) || "image";
      return [
        {
          imageId: image.id,
          sourceId: source.id,
          stem,
          codec,
          name: `${stem}.${EXTENSION[codec]}`,
        },
      ];
    }),
  );
}

/**
 * Watermark and metadata are what is applied to a finished image. Keeping them
 * in one place is what lets the bar say "finished with" in one breath.
 */
export type Finish = { watermark: Watermark | null; metadata: MetadataChoice };

export function finishFor(config: OutputConfig): Finish {
  return { watermark: usableWatermark(config.watermark), metadata: config.metadata };
}

/** A watermark with nothing in it is not a watermark. */
export function usableWatermark(watermark: Watermark | null): Watermark | null {
  if (!watermark) return null;
  if (watermark.kind === "text") return watermark.text.trim() ? watermark : null;
  return watermark.image ? watermark : null;
}

/**
 * Original bytes can only be handed through untouched when nothing at all was
 * asked of them — any edit, any resize, any finish means a re-encode.
 */
export function hasWork(config: OutputConfig, edited: boolean) {
  return (
    edited ||
    config.format !== "keep" ||
    !isPassthrough(config.resize) ||
    usableWatermark(config.watermark) !== null
  );
}

/**
 * Whether the file that came in is also the file that goes out. Asking nothing
 * of an image is not enough on its own: a HEIC, a TIFF, a GIF or a BMP is
 * planned as a PNG, and handing back the original bytes under a `.png` name
 * would be writing a mislabelled file.
 */
export function canHandBack(config: OutputConfig, edited: boolean, sourceType: string) {
  return !hasWork(config, edited) && codecOf(sourceType) !== null;
}

/** Where a mark sits, as a fraction of the space it is placed in. */
export function anchorPoint(anchor: Anchor): { x: number; y: number } {
  const [vertical, horizontal] = anchor.split("-") as [string, string];
  const y = vertical === "top" ? 0 : vertical === "bottom" ? 1 : 0.5;
  const x = horizontal === "left" ? 0 : horizontal === "right" ? 1 : 0.5;
  return { x, y };
}
