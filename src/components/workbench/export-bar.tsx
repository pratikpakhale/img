"use client";

import { useMemo, useState } from "react";
import { AnimatePresence, motion } from "motion/react";
import { ChevronDown, Download, Loader2, SlidersHorizontal } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Segment } from "@/components/ui/controls";
import { FinishTool } from "@/components/workbench/tools/finish-tool";
import { FormatTool } from "@/components/workbench/tools/format-tool";
import { SizeTool } from "@/components/workbench/tools/size-tool";
import { formatBytes, formatDelta, pluralize } from "@/lib/format";
import { planOutputs, type Tool } from "@/lib/img/plan";
import { useEstimate } from "@/lib/workspace/estimate";
import { isWorking, statusFor } from "@/lib/workspace/progress";
import { usePrimaryImage, useSource, useWorkspace } from "@/lib/workspace/store";
import { cn } from "@/lib/cn";

const TOOLS: Array<{ value: Tool; label: string }> = [
  { value: "size", label: "Size" },
  { value: "format", label: "Format" },
  { value: "finish", label: "Finish" },
];

export function ExportBar() {
  const [open, setOpen] = useState(true);

  const config = useWorkspace((state) => state.config);
  const setConfig = useWorkspace((state) => state.setConfig);
  const tool = useWorkspace((state) => state.tool);
  const setTool = useWorkspace((state) => state.setTool);
  const images = useWorkspace((state) => state.images);
  const sources = useWorkspace((state) => state.sources);
  const mode = useWorkspace((state) => state.mode);
  const startExport = useWorkspace((state) => state.startExport);
  const cancelExport = useWorkspace((state) => state.cancelExport);

  const primary = usePrimaryImage();
  const source = useSource(primary?.sourceId ?? "");
  const { estimate, failed } = useEstimate(primary, source);

  const plan = useMemo(
    () => planOutputs(images, sources, config),
    [images, sources, config],
  );

  const transparent = useMemo(
    () =>
      images.some((image) => image.cutout) ||
      sources.some((entry) => entry.type === "image/png" || entry.type === "image/webp"),
    [images, sources],
  );

  const carrying = useMemo(
    () => sources.filter((entry) => entry.exif !== null).length,
    [sources],
  );

  if (images.length === 0) return null;

  const working = isWorking(mode);
  const status = statusFor(mode);
  const exporting = mode.kind === "exporting";

  return (
    <div className="sticky bottom-0 z-40 border-t border-line bg-surface/92 backdrop-blur-md">
      <AnimatePresence initial={false}>
        {open && (
          <motion.div
            id="export-options"
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: "auto", opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.26, ease: [0.22, 1, 0.36, 1] }}
            className="overflow-hidden border-b border-line"
          >
            <div className="mx-auto flex max-w-[1440px] flex-col gap-6 px-4 py-6 sm:px-6">
              <Segment label="Tool" options={TOOLS} value={tool} onChange={setTool} />

              {tool === "size" && (
                <SizeTool config={config} onChange={setConfig} image={primary} source={source} />
              )}
              {tool === "format" && (
                <FormatTool config={config} onChange={setConfig} transparent={transparent} />
              )}
              {tool === "finish" && (
                <FinishTool config={config} onChange={setConfig} metadataCount={carrying} />
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-4 py-3 sm:px-6">
        <p className="min-w-0 flex-1 truncate text-[13px] text-ink-muted">
          {status ? (
            <span className="readout text-ink">{status}</span>
          ) : failed ? (
            <span className="text-breach">{failed}</span>
          ) : estimate ? (
            <>
              <span className="readout text-ink">
                {estimate.width}×{estimate.height} · {formatBytes(estimate.bytes)}
              </span>{" "}
              <span className="text-ink-faint">
                {formatDelta(estimate.was, estimate.bytes)}
                {estimate.count > 1 && ` · about ${formatBytes(estimate.totalBytes)} for all ${estimate.count}`}
              </span>
            </>
          ) : (
            <span className="text-ink-faint">Measuring…</span>
          )}
        </p>

        {exporting ? (
          <Button variant="outline" size="sm" onClick={cancelExport}>
            Stop
          </Button>
        ) : (
          <Button
            variant="outline"
            size="sm"
            onClick={() => setOpen((value) => !value)}
            aria-expanded={open}
            aria-controls="export-options"
            disabled={working}
            className={cn(open && "border-ink bg-line/60")}
          >
            <SlidersHorizontal className="size-3.5" strokeWidth={1.75} />
            {open ? "Hide options" : "Options"}
            <ChevronDown
              className={cn("size-3.5 transition-transform duration-200", open && "rotate-180")}
              strokeWidth={1.75}
            />
          </Button>
        )}

        <Button size="sm" onClick={() => void startExport()} disabled={working}>
          {working ? (
            <Loader2 className="size-3.5 animate-spin" strokeWidth={2} />
          ) : (
            <Download className="size-3.5" strokeWidth={1.75} />
          )}
          {plan.length === 1
            ? `Save ${plan[0].name}`
            : `Save ${plan.length} ${pluralize(plan.length, "image")} as ZIP`}
        </Button>
      </div>
    </div>
  );
}
