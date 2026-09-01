"use client";

import { Stamp } from "lucide-react";
import { Chip, Detail, Field, Segment, inputStyle } from "@/components/ui/controls";
import { decodeOffThread } from "@/lib/img/decode-client";
import { DEFAULT_WATERMARK, type MetadataChoice, type OutputConfig } from "@/lib/img/plan";
import { ANCHORS, type Anchor, type Watermark } from "@/lib/img/types";
import { cn } from "@/lib/cn";

const METADATA: Array<{ value: MetadataChoice; label: string }> = [
  { value: "strip", label: "Strip it" },
  { value: "keep", label: "Keep it" },
];

const KINDS: Array<{ value: Watermark["kind"]; label: string }> = [
  { value: "text", label: "Text" },
  { value: "image", label: "Image" },
];

function AnchorPicker({ value, onChange }: { value: Anchor; onChange: (next: Anchor) => void }) {
  return (
    <div
      role="radiogroup"
      aria-label="Position"
      className="grid w-[52px] grid-cols-3 gap-px rounded-[3px] border border-line-strong bg-line-strong p-px"
    >
      {ANCHORS.map((anchor) => (
        <button
          key={anchor}
          type="button"
          role="radio"
          aria-checked={value === anchor}
          aria-label={anchor.replace("-", " ")}
          onClick={() => onChange(anchor)}
          className={cn(
            "h-3.5 transition-colors",
            value === anchor ? "bg-fill" : "bg-panel hover:bg-line",
          )}
        />
      ))}
    </div>
  );
}

export function FinishTool({
  config,
  onChange,
  metadataCount,
}: {
  config: OutputConfig;
  onChange: (next: OutputConfig) => void;
  /** How many loaded files are carrying metadata right now. */
  metadataCount: number;
}) {
  const set = (patch: Partial<OutputConfig>) => onChange({ ...config, ...patch });
  const mark = config.watermark;
  const setMark = (patch: Partial<Watermark>) =>
    mark && set({ watermark: { ...mark, ...patch } });

  const pickArt = async (file: File | undefined) => {
    if (!file || !mark) return;
    const bitmap = await decodeOffThread(file);
    setMark({
      image: { name: file.name, blob: file, width: bitmap.width, height: bitmap.height },
    });
    bitmap.close();
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap gap-x-12 gap-y-6">
        <Field label="Metadata">
          <div className="flex items-center gap-3">
            <Segment
              label="Metadata"
              options={METADATA}
              value={config.metadata}
              onChange={(metadata) => set({ metadata })}
            />
            <span className="text-[13px] text-ink-faint">
              {config.metadata === "strip"
                ? metadataCount > 0
                  ? `${metadataCount} of these carry camera, date or location data`
                  : "Nothing loaded is carrying any"
                : "Only JPEG can carry it across; the pixels are re-encoded either way"}
            </span>
          </div>
        </Field>

        <Field label="Watermark">
          <Chip
            on={mark !== null}
            icon={Stamp}
            label="Watermark"
            onClick={() => set({ watermark: mark ? null : { ...DEFAULT_WATERMARK } })}
          />
        </Field>
      </div>

      {mark && (
        <div className="space-y-2">
          <Detail>
            <Segment
              label="Watermark kind"
              options={KINDS}
              value={mark.kind}
              onChange={(kind) => setMark({ kind })}
            />

            {mark.kind === "text" ? (
              <input
                autoFocus
                value={mark.text}
                onChange={(event) => setMark({ text: event.target.value })}
                placeholder="© your name"
                maxLength={60}
                aria-label="Watermark text"
                className={cn(inputStyle, "w-56")}
              />
            ) : (
              <label className="inline-flex">
                <input
                  type="file"
                  accept="image/png,image/webp,image/jpeg,image/svg+xml"
                  className="sr-only"
                  onChange={(event) => {
                    void pickArt(event.target.files?.[0]);
                    event.target.value = "";
                  }}
                />
                <span className="inline-flex h-8 cursor-pointer items-center rounded-full border border-line-strong bg-panel px-3 text-[13px] font-medium text-ink transition-colors hover:border-ink">
                  {mark.image ? mark.image.name : "Choose a logo"}
                </span>
              </label>
            )}

            {mark.kind === "text" && (
              <label className="flex items-center gap-2 text-[13px] text-ink-soft">
                Colour
                <input
                  type="color"
                  value={mark.color}
                  onChange={(event) => setMark({ color: event.target.value })}
                  className="size-8 cursor-pointer rounded-full border border-line-strong bg-panel p-0.5"
                  aria-label="Watermark colour"
                />
              </label>
            )}
          </Detail>

          <Detail>
            {!mark.tile && <AnchorPicker value={mark.anchor} onChange={(anchor) => setMark({ anchor })} />}

            <label className="flex items-center gap-2 text-[13px] text-ink-soft">
              Size
              <input
                type="range"
                min={2}
                max={60}
                value={Math.round(mark.scale * 100)}
                onChange={(event) => setMark({ scale: Number(event.target.value) / 100 })}
                className="rail w-28"
                aria-label="Watermark size"
              />
              <span className="readout w-8 text-ink">{Math.round(mark.scale * 100)}%</span>
            </label>

            <label className="flex items-center gap-2 text-[13px] text-ink-soft">
              Opacity
              <input
                type="range"
                min={2}
                max={100}
                value={Math.round(mark.opacity * 100)}
                onChange={(event) => setMark({ opacity: Number(event.target.value) / 100 })}
                className="rail w-28"
                aria-label="Watermark opacity"
              />
              <span className="readout w-8 text-ink">{Math.round(mark.opacity * 100)}%</span>
            </label>

            <label className="flex items-center gap-2 text-[13px] text-ink-soft">
              Angle
              <input
                type="range"
                min={-90}
                max={90}
                value={mark.angle}
                onChange={(event) => setMark({ angle: Number(event.target.value) })}
                className="rail w-28"
                aria-label="Watermark angle"
              />
              <span className="readout w-10 text-ink">{mark.angle}°</span>
            </label>

            <label className="flex cursor-pointer items-center gap-2 text-[13px] text-ink-muted">
              <input
                type="checkbox"
                checked={mark.tile}
                onChange={(event) => setMark({ tile: event.target.checked })}
                className="size-4 accent-[var(--fill)]"
              />
              Repeat across the whole image
            </label>
          </Detail>
        </div>
      )}
    </div>
  );
}
