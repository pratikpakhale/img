import type { ExportProgress } from "@/lib/img/export";
import type { Stage } from "@/lib/img/cutout";
import type { Mode } from "./store";

// Typed against Stage so a new one cannot ship without its wording.
const CUTOUT: Record<Stage, string> = {
  loading: "Loading the model",
  thinking: "Finding the subject",
  matting: "Cutting it out",
};

function describeExport(progress: ExportProgress | null) {
  if (!progress || progress.total === 0) return "Preparing";
  if (progress.done >= progress.total) return "Packing";
  return progress.total === 1
    ? `Writing ${progress.name}`
    : `Writing ${progress.name} — ${progress.done + 1} of ${progress.total}`;
}

/** The one place a mode becomes words. */
export function statusFor(mode: Mode): string | null {
  if (mode.kind === "ingesting") return `Reading ${mode.file}`;
  if (mode.kind === "cutting") {
    const of = mode.total > 1 ? ` — ${mode.done + 1} of ${mode.total}` : "";
    return `${CUTOUT[mode.stage]}${of}`;
  }
  if (mode.kind === "exporting") return describeExport(mode.progress);
  return null;
}

export function isWorking(mode: Mode) {
  return mode.kind === "ingesting" || mode.kind === "exporting" || mode.kind === "cutting";
}
