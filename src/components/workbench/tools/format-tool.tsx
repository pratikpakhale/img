"use client";

import { useEffect, useState } from "react";
import { Field, Segment } from "@/components/ui/controls";
import { writableCodecs } from "@/lib/img/codecs";
import { CODECS, isLossy, keepsAlpha, type Codec, type Format, type OutputConfig } from "@/lib/img/plan";

const LABELS: Record<Codec, string> = {
  jpg: "JPG",
  png: "PNG",
  webp: "WebP",
  avif: "AVIF",
};

const NOTES: Record<Codec, string> = {
  jpg: "Universal, no transparency",
  png: "Lossless, transparent, large",
  webp: "Smaller than JPG at the same quality",
  avif: "Smallest, encoded in WebAssembly so it is slower",
};

export function FormatTool({
  config,
  onChange,
  transparent,
}: {
  config: OutputConfig;
  onChange: (next: OutputConfig) => void;
  /** Whether anything in the workspace has transparency to lose. */
  transparent: boolean;
}) {
  const [writable, setWritable] = useState<Set<Codec> | null>(null);

  useEffect(() => {
    let live = true;
    void writableCodecs().then((found) => live && setWritable(found));
    return () => {
      live = false;
    };
  }, []);

  const set = (patch: Partial<OutputConfig>) => onChange({ ...config, ...patch });

  const options: Array<{ value: Format; label: string; title?: string; disabled?: boolean }> = [
    { value: "keep", label: "Keep", title: "Write each image back in the format it arrived as" },
    ...CODECS.map((codec) => ({
      value: codec as Format,
      label: LABELS[codec],
      title: writable && !writable.has(codec) ? `This browser cannot write ${LABELS[codec]}` : NOTES[codec],
      disabled: writable ? !writable.has(codec) : false,
    })),
  ];

  // "Keep" can still land on a lossy codec, so the slider stays useful for it.
  const lossy = config.format === "keep" || isLossy(config.format);
  const matters = config.format === "keep" || !keepsAlpha(config.format);

  return (
    <div className="flex flex-wrap gap-x-12 gap-y-6">
      <Field label="Format">
        <Segment label="Format" options={options} value={config.format} onChange={(format) => set({ format })} />
      </Field>

      {lossy && (
        <Field label="Quality">
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={5}
              max={100}
              step={1}
              value={Math.round(config.quality * 100)}
              onChange={(event) => set({ quality: Number(event.target.value) / 100 })}
              className="rail w-48"
              aria-label="Quality"
            />
            <span className="readout w-10 text-[13px] text-ink">
              {Math.round(config.quality * 100)}
            </span>
            <span className="text-[13px] text-ink-faint">
              {config.quality >= 0.9
                ? "Barely touched"
                : config.quality >= 0.7
                  ? "Nothing you would see"
                  : config.quality >= 0.45
                    ? "Small, softens detail"
                    : "Smallest, visibly rough"}
            </span>
          </div>
        </Field>
      )}

      {matters && transparent && (
        <Field label="Behind transparency">
          <label className="flex h-8 items-center gap-2 text-[13px] text-ink-muted">
            <input
              type="color"
              value={config.matte}
              onChange={(event) => set({ matte: event.target.value })}
              className="size-8 cursor-pointer rounded-full border border-line-strong bg-panel p-0.5"
              aria-label="Colour behind transparency"
            />
            JPG has nowhere to put it
          </label>
        </Field>
      )}
    </div>
  );
}
