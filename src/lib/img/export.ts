/**
 * Running a plan. One image at a time, so peak memory is a single output rather
 * than every output at once; an image that fails is reported and the rest still
 * run. Cancellation is the one thing that stops the whole run.
 */

import { engine } from "./engine";
import { stripMetadata } from "./jpeg";
import {
  MIME,
  canHandBack,
  codecFor,
  usableWatermark,
  type OutputConfig,
  type OutputGroup,
} from "./plan";
import type { RenderJob } from "./pipeline";
import type { Image, Source } from "./types";

export type ExportedFile = { name: string; blob: Blob };

export type ExportProgress = { done: number; total: number; name: string };

export type ExportOutcome = {
  files: ExportedFile[];
  failures: Array<{ name: string; message: string }>;
  originalBytes: number;
  finalBytes: number;
};

export class Cancelled extends Error {
  constructor() {
    super("Export stopped");
    this.name = "Cancelled";
  }
}

function throwIfCancelled(signal?: AbortSignal) {
  if (signal?.aborted) throw new Cancelled();
}

/** Whether the user did anything to this image that the export has to redraw. */
export function isEdited(image: Image) {
  return (
    image.crop !== null ||
    image.turn !== 0 ||
    image.tilt !== 0 ||
    image.flip.horizontal ||
    image.flip.vertical ||
    image.cutout !== null
  );
}

/** Everything the worker needs to redraw one image, and nothing it does not. */
export function jobFor(image: Image, source: Source, config: OutputConfig): RenderJob {
  return {
    blob: image.cutout?.blob ?? source.blob,
    metadataFrom: image.cutout ? null : source.blob,
    crop: image.crop,
    turn: image.turn,
    tilt: image.tilt,
    flip: image.flip,
    resize: config.resize,
    codec: codecFor(config.format, source.type),
    quality: config.quality,
    matte: config.matte,
    metadata: config.metadata,
    watermark: usableWatermark(config.watermark),
  };
}

/**
 * The bytes for one planned file. An image nobody asked anything of is handed
 * back exactly as it arrived — and if all that was asked is that its metadata
 * go, a JPEG has that cut out of it rather than being re-encoded, so the
 * default setting costs no quality.
 */
export async function renderOne(
  image: Image,
  source: Source,
  config: OutputConfig,
): Promise<{ blob: Blob; width: number; height: number }> {
  const codec = codecFor(config.format, source.type);

  if (canHandBack(config, isEdited(image), source.type)) {
    if (config.metadata === "keep") {
      return { blob: source.blob, width: source.width, height: source.height };
    }
    if (codec === "jpg" && source.type.includes("jpeg")) {
      const bytes = stripMetadata(new Uint8Array(await source.blob.arrayBuffer()));
      return {
        blob: new Blob([bytes as unknown as BlobPart], { type: MIME.jpg }),
        width: source.width,
        height: source.height,
      };
    }
  }

  return engine().render(jobFor(image, source, config));
}

type Options = { signal?: AbortSignal; onProgress?: (progress: ExportProgress) => void };

export async function runExport(
  groups: OutputGroup[],
  images: Image[],
  sources: Source[],
  config: OutputConfig,
  { signal, onProgress }: Options = {},
): Promise<ExportOutcome> {
  const imageById = new Map(images.map((image) => [image.id, image]));
  const sourceById = new Map(sources.map((source) => [source.id, source]));

  const files: ExportedFile[] = [];
  const failures: ExportOutcome["failures"] = [];
  let originalBytes = 0;
  let finalBytes = 0;

  for (const [index, group] of groups.entries()) {
    throwIfCancelled(signal);
    onProgress?.({ done: index, total: groups.length, name: group.name });

    const image = imageById.get(group.imageId);
    const source = sourceById.get(group.sourceId);
    if (!image || !source) continue;

    try {
      const { blob } = await renderOne(image, source, config);
      originalBytes += source.bytes;
      finalBytes += blob.size;
      files.push({ name: group.name, blob });
    } catch (error) {
      failures.push({
        name: group.name,
        message: error instanceof Error ? error.message : "Something went wrong",
      });
    }
  }

  throwIfCancelled(signal);
  onProgress?.({ done: groups.length, total: groups.length, name: "" });
  return { files, failures, originalBytes, finalBytes };
}
