"use client";

import { Link2, Unlink2 } from "lucide-react";
import { Field, NumberInput, Segment } from "@/components/ui/controls";
import { editedSize, type Size } from "@/lib/img/geometry";
import { outputSize } from "@/lib/img/pipeline";
import type { OutputConfig } from "@/lib/img/plan";
import { pairedEdge, type ResizeMode, type ResizeSpec } from "@/lib/img/resize";
import type { Image, Source } from "@/lib/img/types";
import { cn } from "@/lib/cn";

const MODES: Array<{ value: ResizeMode; label: string }> = [
  { value: "none", label: "As is" },
  { value: "pixels", label: "Pixels" },
  { value: "percent", label: "Percent" },
  { value: "longest", label: "Longest edge" },
];

export function SizeTool({
  config,
  onChange,
  image,
  source,
}: {
  config: OutputConfig;
  onChange: (next: OutputConfig) => void;
  image: Image | undefined;
  source: Source | undefined;
}) {
  const resize = config.resize;
  const set = (patch: Partial<ResizeSpec>) =>
    onChange({ ...config, resize: { ...resize, ...patch } });

  const edited: Size | null =
    image && source
      ? editedSize({ width: source.width, height: source.height }, image.crop, image.turn, image.tilt)
      : null;
  const out =
    image && source
      ? outputSize(
          { width: source.width, height: source.height },
          image.crop,
          image.turn,
          image.tilt,
          resize,
        )
      : null;

  /** Typing in one edge fills in the other, so the ratio stays visible. */
  const typed = (axis: "width" | "height", raw: string) => {
    const value = raw === "" ? null : Math.max(1, Number(raw) || 1);
    if (!resize.lock || value === null || !edited) {
      set({ [axis]: value } as Partial<ResizeSpec>);
      return;
    }
    const other = axis === "width" ? "height" : "width";
    set({ [axis]: value, [other]: pairedEdge(edited, axis, value) } as Partial<ResizeSpec>);
  };

  return (
    <div className="flex flex-wrap gap-x-12 gap-y-6">
      <Field label="Size">
        <Segment label="Size" options={MODES} value={resize.mode} onChange={(mode) => set({ mode })} />
      </Field>

      {resize.mode === "pixels" && (
        <Field label="Pixels">
          <div className="flex items-center gap-2">
            <NumberInput
              min={1}
              placeholder={edited ? String(edited.width) : "width"}
              value={resize.width ?? ""}
              onChange={(event) => typed("width", event.target.value)}
              aria-label="Width in pixels"
            />
            <span className="text-[13px] text-ink-faint">×</span>
            <NumberInput
              min={1}
              placeholder={edited ? String(edited.height) : "height"}
              value={resize.height ?? ""}
              onChange={(event) => typed("height", event.target.value)}
              aria-label="Height in pixels"
            />
            <button
              type="button"
              aria-pressed={resize.lock}
              title={resize.lock ? "Ratio locked" : "Ratio free"}
              onClick={() => set({ lock: !resize.lock })}
              className={cn(
                "flex size-8 items-center justify-center rounded-full border transition-colors",
                resize.lock
                  ? "border-ink bg-fill text-on-fill"
                  : "border-line-strong bg-panel text-ink-muted hover:border-ink",
              )}
            >
              {resize.lock ? (
                <Link2 className="size-3.5" strokeWidth={1.75} />
              ) : (
                <Unlink2 className="size-3.5" strokeWidth={1.75} />
              )}
              <span className="sr-only">Lock the aspect ratio</span>
            </button>
          </div>
        </Field>
      )}

      {resize.mode === "percent" && (
        <Field label="Scale">
          <div className="flex items-center gap-3">
            <input
              type="range"
              min={1}
              max={200}
              step={1}
              value={resize.percent}
              onChange={(event) => set({ percent: Number(event.target.value) })}
              className="rail w-48"
              aria-label="Scale"
            />
            <span className="readout w-12 text-[13px] text-ink">{resize.percent}%</span>
          </div>
        </Field>
      )}

      {resize.mode === "longest" && (
        <Field label="Longest edge">
          <div className="flex items-center gap-2">
            <NumberInput
              min={1}
              value={resize.longest}
              onChange={(event) => set({ longest: Math.max(1, Number(event.target.value) || 1) })}
              aria-label="Longest edge in pixels"
            />
            <span className="text-[13px] text-ink-soft">px</span>
            {[640, 1080, 1600, 2560].map((edge) => (
              <button
                key={edge}
                type="button"
                onClick={() => set({ longest: edge })}
                className="readout h-8 rounded-full px-2.5 text-[12px] text-ink-muted transition-colors hover:bg-line/60 hover:text-ink"
              >
                {edge}
              </button>
            ))}
          </div>
        </Field>
      )}

      {resize.mode !== "none" && (
        <Field label="Smaller images">
          <label className="flex h-8 cursor-pointer items-center gap-2 text-[13px] text-ink-muted">
            <input
              type="checkbox"
              checked={resize.upscale}
              onChange={(event) => set({ upscale: event.target.checked })}
              className="size-4 accent-[var(--fill)]"
            />
            Enlarge them to fit
          </label>
        </Field>
      )}

      {out && edited && (
        <Field label="This image">
          <p className="readout flex h-8 items-center text-[13px] text-ink">
            {edited.width}×{edited.height}
            <span className="mx-2 text-ink-faint">→</span>
            {out.width}×{out.height}
          </p>
        </Field>
      )}
    </div>
  );
}
