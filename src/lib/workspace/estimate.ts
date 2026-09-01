"use client";

import { useEffect, useState } from "react";
import { renderOne } from "@/lib/img/export";
import { outputSize } from "@/lib/img/pipeline";
import { codecFor, planOutputs, type OutputConfig } from "@/lib/img/plan";
import type { Image, Source } from "@/lib/img/types";
import { useWorkspace } from "./store";

export type Estimate = {
  name: string;
  /** Exact, for the one image measured. */
  bytes: number;
  was: number;
  width: number;
  height: number;
  /** How many files the settings would produce in total. */
  count: number;
  /** Scaled from the one measured, so it is only ever a guide. */
  totalBytes: number;
};

const DEBOUNCE = 450;

/**
 * What the settings would actually produce, measured rather than guessed: one
 * image is put through the real pipeline and its size read off. Guessing from
 * a quality number is what makes every other compressor's estimate a lie.
 *
 * Only one image is measured, however many are loaded — encoding forty of them
 * on every slider move would make the slider unusable — so the total it reports
 * is scaled from that one and says so.
 */
export function useEstimate(image: Image | undefined, source: Source | undefined) {
  const config = useWorkspace((state) => state.config);
  const images = useWorkspace((state) => state.images);
  const sources = useWorkspace((state) => state.sources);
  const idle = useWorkspace((state) => state.mode.kind === "idle");

  const [estimate, setEstimate] = useState<Estimate | null>(null);
  const [failed, setFailed] = useState<string | null>(null);

  useEffect(() => {
    if (!image || !source || !idle) return;

    let live = true;
    const timer = setTimeout(() => {
      void measure(image, source, config)
        .then((measured) => {
          if (!live) return;
          const count = planOutputs(images, sources, config).length;
          setFailed(null);
          setEstimate({
            ...measured,
            count,
            totalBytes: Math.round(measured.bytes * count),
          });
        })
        .catch((error: unknown) => {
          if (!live) return;
          setEstimate(null);
          setFailed(error instanceof Error ? error.message : "Could not be measured");
        });
    }, DEBOUNCE);

    return () => {
      live = false;
      clearTimeout(timer);
    };
    // Remeasured whenever anything it drew from changed: the image, the file
    // behind it, or the settings. The debounce above is what keeps that from
    // being one encode per keystroke.
  }, [image, source, config, idle, images, sources]);

  return { estimate, failed };
}

async function measure(image: Image, source: Source, config: OutputConfig) {
  const { blob } = await renderOne(image, source, config);
  const size = outputSize(
    { width: source.width, height: source.height },
    image.crop,
    image.turn,
    image.tilt,
    config.resize,
  );
  return {
    name: `${source.name} → ${codecFor(config.format, source.type).toUpperCase()}`,
    bytes: blob.size,
    was: source.bytes,
    width: size.width,
    height: size.height,
  };
}
