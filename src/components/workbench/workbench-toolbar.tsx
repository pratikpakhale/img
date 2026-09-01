"use client";

import {
  Crop,
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  RotateCcw,
  RotateCw,
  Scissors,
  Trash2,
  Undo2,
  X,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { ACCEPT } from "@/lib/intake";
import { pluralize } from "@/lib/format";
import { usePresentSources, useWorkspace } from "@/lib/workspace/store";
import { isWorking } from "@/lib/workspace/progress";
import { cn } from "@/lib/cn";

export function WorkbenchToolbar() {
  const fileCount = usePresentSources().length;
  const count = useWorkspace((state) => state.images.length);
  const selection = useWorkspace((state) => state.selection.ids);
  const mode = useWorkspace((state) => state.mode);
  const tilt = useWorkspace((state) => {
    const first = state.images.find((image) => state.selection.ids.has(image.id));
    return first?.tilt ?? 0;
  });

  const ingest = useWorkspace((state) => state.ingest);
  const turnSelection = useWorkspace((state) => state.turnSelection);
  const tiltSelection = useWorkspace((state) => state.tiltSelection);
  const flipSelection = useWorkspace((state) => state.flipSelection);
  const resetSelection = useWorkspace((state) => state.resetSelection);
  const removeSelection = useWorkspace((state) => state.removeSelection);
  const selectEverything = useWorkspace((state) => state.selectEverything);
  const clearSelection = useWorkspace((state) => state.clearSelection);
  const startCropping = useWorkspace((state) => state.startCropping);
  const cutOutSelection = useWorkspace((state) => state.cutOutSelection);
  const clear = useWorkspace((state) => state.clear);

  const working = isWorking(mode);
  const selected = selection.size;

  return (
    <div className="sticky top-11 z-30 border-b border-line bg-surface/92 backdrop-blur-md">
      <div className="mx-auto flex max-w-[1440px] flex-wrap items-center gap-x-4 gap-y-2 px-4 py-2.5 sm:px-6">
        <p className="etch text-ink-soft">
          {count > 0
            ? `${fileCount} ${pluralize(fileCount, "file")} · ${count} ${pluralize(count, "image")}`
            : "Nothing loaded"}
        </p>

        <div className="ml-auto flex flex-wrap items-center gap-1.5">
          {selected > 0 ? (
            <>
              <span className="readout mr-1 text-[12px] text-ink">{selected} selected</span>
              <Button
                variant="quiet"
                size="sm"
                disabled={working}
                onClick={() => turnSelection(-90)}
                title="Turn left"
              >
                <RotateCcw className="size-3.5" strokeWidth={1.75} />
                Left
              </Button>
              <Button
                variant="quiet"
                size="sm"
                disabled={working}
                onClick={() => turnSelection(90)}
                title="Turn right"
              >
                <RotateCw className="size-3.5" strokeWidth={1.75} />
                Right
              </Button>
              <Button
                variant="quiet"
                size="sm"
                disabled={working}
                onClick={() => flipSelection("horizontal")}
                title="Mirror left to right"
              >
                <FlipHorizontal2 className="size-3.5" strokeWidth={1.75} />
                <span className="sr-only">Flip horizontally</span>
              </Button>
              <Button
                variant="quiet"
                size="sm"
                disabled={working}
                onClick={() => flipSelection("vertical")}
                title="Mirror top to bottom"
              >
                <FlipVertical2 className="size-3.5" strokeWidth={1.75} />
                <span className="sr-only">Flip vertically</span>
              </Button>
              <Button variant="quiet" size="sm" disabled={working} onClick={startCropping}>
                <Crop className="size-3.5" strokeWidth={1.75} />
                Crop
              </Button>
              <Button
                variant="quiet"
                size="sm"
                disabled={working}
                onClick={() => void cutOutSelection()}
                title="Cut the subject out of its background, on this device"
              >
                <Scissors className="size-3.5" strokeWidth={1.75} />
                Cut out
              </Button>
              <Button
                variant="quiet"
                size="sm"
                disabled={working}
                onClick={resetSelection}
                title="Undo every edit on these images"
              >
                <Undo2 className="size-3.5" strokeWidth={1.75} />
                Reset
              </Button>
              <Button variant="danger" size="sm" disabled={working} onClick={removeSelection}>
                <Trash2 className="size-3.5" strokeWidth={1.75} />
                Remove
              </Button>
              <Button variant="quiet" size="sm" onClick={clearSelection}>
                <X className="size-3.5" strokeWidth={1.75} />
                Deselect
              </Button>
            </>
          ) : (
            count > 0 && (
              <Button variant="quiet" size="sm" onClick={selectEverything}>
                Select all
              </Button>
            )
          )}

          <label className="inline-flex">
            <input
              type="file"
              accept={ACCEPT}
              multiple
              disabled={working}
              className="sr-only"
              onChange={(event) => {
                void ingest(event.target.files);
                event.target.value = "";
              }}
            />
            <span
              className={cn(
                "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium",
                working
                  ? "cursor-not-allowed border-line bg-panel text-ink-faint"
                  : "cursor-pointer border-line-strong bg-panel text-ink transition-colors hover:border-ink",
              )}
            >
              <ImagePlus className="size-3.5" strokeWidth={1.75} />
              Add
            </span>
          </label>

          {count > 0 && (
            <Button variant="quiet" size="sm" disabled={working} onClick={clear}>
              Clear
            </Button>
          )}
        </div>

        {selected > 0 && (
          <label className="flex w-full items-center gap-3 border-t border-line pt-2 sm:w-auto sm:border-0 sm:pt-0">
            <span className="etch text-ink-soft">Tilt</span>
            <input
              type="range"
              min={-45}
              max={45}
              step={0.5}
              value={tilt}
              disabled={working}
              onChange={(event) => tiltSelection(Number(event.target.value))}
              className="rail w-40"
            />
            <span className="readout w-12 text-[12px] text-ink-muted">
              {tilt > 0 ? "+" : ""}
              {tilt}°
            </span>
            {tilt !== 0 && (
              <Button variant="quiet" size="sm" onClick={() => tiltSelection(0)}>
                Level
              </Button>
            )}
          </label>
        )}
      </div>
    </div>
  );
}
