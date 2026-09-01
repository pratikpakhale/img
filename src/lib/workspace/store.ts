"use client";

import { useMemo } from "react";
import { create } from "zustand";
import { collect, usableFiles } from "@/lib/intake";
import { formatBytes, formatDelta, pluralize } from "@/lib/format";
import { Cancelled, runExport, type ExportOutcome, type ExportProgress } from "@/lib/img/export";
import { deliver } from "@/lib/img/download";
import type { Box } from "@/lib/img/geometry";
import {
  EMPTY_SELECTION,
  clearCrop,
  clearCutout,
  cropImages,
  flipImages,
  moveImage,
  newImage,
  pruneSelection,
  removeImages,
  resetImages,
  restoreImages,
  selectAll,
  selectImage,
  tiltImages,
  turnImages,
  type Axis,
  type RemovedImage,
  type Selection,
} from "@/lib/img/images";
import {
  baseNameFor,
  defaultsFor,
  labelFor,
  planOutputs,
  presentSources,
  toolFor,
  type OutputConfig,
  type Tool,
} from "@/lib/img/plan";
import { openSource } from "@/lib/img/sources";
import { releaseAllThumbnails } from "@/lib/img/thumbnails";
import type { Image, Source } from "@/lib/img/types";
import type { Stage } from "@/lib/img/cutout";

/**
 * What the workspace is doing. Only one of these at a time, which is the whole
 * point: an export cannot start mid-intake, and a crop cannot be drawn over a
 * workspace that is busy rewriting its own pixels.
 */
export type Mode =
  | { kind: "idle" }
  | { kind: "ingesting"; file: string; done: number; total: number }
  | { kind: "cropping" }
  | { kind: "cutting"; file: string; done: number; total: number; stage: Stage }
  | { kind: "exporting"; progress: ExportProgress | null };

export type Notice =
  | { kind: "removed"; count: number; restore: () => void }
  | { kind: "saved"; message: string; detail?: string }
  | { kind: "failed"; message: string; detail?: string }
  | { kind: "cancelled" };

export type WorkspaceState = {
  sources: Source[];
  images: Image[];
  selection: Selection;
  config: OutputConfig;
  tool: Tool;
  mode: Mode;
  /** Bumped whenever the workspace is emptied, so in-flight work can tell. */
  epoch: number;
  notice: Notice | null;

  ingest: (files: FileList | File[] | null) => Promise<void>;
  claimHandoff: (intent?: string) => void;

  toggleImage: (id: string, extend: boolean) => void;
  selectEverything: () => void;
  clearSelection: () => void;

  turn: (ids: Iterable<string>, degrees: number) => void;
  turnSelection: (degrees: number) => void;
  tiltSelection: (degrees: number) => void;
  flipSelection: (axis: Axis) => void;
  resetSelection: () => void;
  remove: (ids: Iterable<string>) => void;
  removeSelection: () => void;
  reorder: (activeId: string, overId: string) => void;

  startCropping: () => void;
  applyCrop: (box: Box) => void;
  dropCrop: () => void;
  stopCropping: () => void;

  cutOut: (ids: Iterable<string>) => Promise<void>;
  cutOutSelection: () => Promise<void>;
  restoreBackground: (ids: Iterable<string>) => void;

  setConfig: (next: OutputConfig) => void;
  setTool: (tool: Tool) => void;
  startExport: () => Promise<void>;
  cancelExport: () => void;

  clear: () => void;
  clearNotice: () => void;
};

let abort: AbortController | null = null;
let imageIds = 0;

function nextImageId() {
  imageIds += 1;
  return `i${imageIds}`;
}

/**
 * Images may be edited while idle or cropping. Mid-intake, mid-cutout and
 * mid-export they may not: the export planned its outputs from the images as
 * they stood when it started, so an edit accepted now would show in the grid
 * and never in the file.
 */
function editable(mode: Mode) {
  return mode.kind === "idle" || mode.kind === "cropping";
}

function busyWith(mode: Mode) {
  if (mode.kind === "ingesting") return "Still reading the last batch";
  if (mode.kind === "cutting") return "A background removal is running";
  if (mode.kind === "exporting") return "An export is running";
  return "Finish the crop first";
}

function describe(error: unknown) {
  return error instanceof Error ? error.message : "Something went wrong";
}

export const useWorkspace = create<WorkspaceState>((set, get) => ({
  sources: [],
  images: [],
  selection: EMPTY_SELECTION,
  config: defaultsFor(),
  tool: "size",
  mode: { kind: "idle" },
  epoch: 0,
  notice: null,

  clearNotice: () => set({ notice: null }),

  claimHandoff: (intent) => {
    set({ config: defaultsFor(intent), tool: toolFor(intent) });
    const handed = collect();
    if (handed.length > 0) void get().ingest(handed);
  },

  ingest: async (incoming) => {
    const offered = incoming ? [...incoming] : [];
    const files = usableFiles(offered);
    if (files.length === 0) {
      if (offered.length > 0) {
        set({
          notice: {
            kind: "failed",
            message:
              offered.length === 1
                ? `${offered[0].name} is not an image`
                : "None of those are images",
          },
        });
      }
      return;
    }

    const { mode, epoch } = get();
    if (mode.kind !== "idle") {
      set({
        notice: {
          kind: "failed",
          message: busyWith(mode),
          detail: "Add these once it settles",
        },
      });
      return;
    }

    set({ mode: { kind: "ingesting", file: files[0].name, done: 0, total: files.length } });

    try {
      for (const [index, file] of files.entries()) {
        if (get().epoch !== epoch) return;
        set({
          mode: { kind: "ingesting", file: file.name, done: index, total: files.length },
        });

        // One unreadable file must not take the rest of the batch with it.
        try {
          const source = await openSource(file);
          if (get().epoch !== epoch) return;
          set((state) => ({
            sources: [...state.sources, source],
            images: [...state.images, newImage(nextImageId(), source.id)],
          }));
        } catch (error) {
          if (get().epoch !== epoch) return;
          set({
            notice: {
              kind: "failed",
              message: `${file.name} could not be opened`,
              detail: describe(error),
            },
          });
        }
      }
    } finally {
      if (get().epoch === epoch) set({ mode: { kind: "idle" } });
    }
  },

  toggleImage: (id, extend) =>
    set((state) => ({ selection: selectImage(state.images, state.selection, id, extend) })),

  selectEverything: () => set((state) => ({ selection: selectAll(state.images) })),

  clearSelection: () => set({ selection: EMPTY_SELECTION }),

  turn: (ids, degrees) =>
    set((state) =>
      editable(state.mode) ? { images: turnImages(state.images, new Set(ids), degrees) } : {},
    ),

  turnSelection: (degrees) => get().turn(get().selection.ids, degrees),

  tiltSelection: (degrees) =>
    set((state) =>
      editable(state.mode)
        ? { images: tiltImages(state.images, state.selection.ids, degrees) }
        : {},
    ),

  flipSelection: (axis) =>
    set((state) =>
      editable(state.mode)
        ? { images: flipImages(state.images, state.selection.ids, axis) }
        : {},
    ),

  resetSelection: () =>
    set((state) =>
      editable(state.mode)
        ? { images: resetImages(state.images, state.selection.ids), mode: { kind: "idle" } }
        : {},
    ),

  removeSelection: () => get().remove(get().selection.ids),

  remove: (ids) => {
    const state = get();
    if (!editable(state.mode)) return;
    const { images, removed } = removeImages(state.images, new Set(ids));
    if (removed.length === 0) return;

    const epoch = state.epoch;
    set({
      images,
      selection: pruneSelection(state.selection, images),
      mode: state.mode.kind === "cropping" ? { kind: "idle" } : state.mode,
      notice: {
        kind: "removed",
        count: removed.length,
        restore: () => restore(epoch, removed),
      },
    });
  },

  reorder: (activeId, overId) =>
    set((state) =>
      editable(state.mode) ? { images: moveImage(state.images, activeId, overId) } : {},
    ),

  startCropping: () =>
    set((state) =>
      state.mode.kind === "idle" && state.selection.ids.size > 0
        ? { mode: { kind: "cropping" } }
        : {},
    ),

  applyCrop: (box) =>
    set((state) =>
      state.mode.kind === "cropping"
        ? {
            images: cropImages(state.images, state.selection.ids, box),
            mode: { kind: "idle" },
          }
        : {},
    ),

  dropCrop: () =>
    set((state) =>
      state.mode.kind === "cropping"
        ? { images: clearCrop(state.images, state.selection.ids), mode: { kind: "idle" } }
        : {},
    ),

  stopCropping: () =>
    set((state) => (state.mode.kind === "cropping" ? { mode: { kind: "idle" } } : {})),

  cutOutSelection: () => get().cutOut(get().selection.ids),

  /**
   * The model is a separate download and a separate worker, so it is imported
   * here rather than anywhere the rest of the bench would drag it in.
   */
  cutOut: async (ids) => {
    const state = get();
    if (state.mode.kind !== "idle") {
      set({ notice: { kind: "failed", message: busyWith(state.mode) } });
      return;
    }

    const wanted = new Set(ids);
    const targets = state.images.filter((image) => wanted.has(image.id) && !image.cutout);
    if (targets.length === 0) return;

    const epoch = state.epoch;
    const byId = new Map(state.sources.map((source) => [source.id, source]));
    const { removeBackground } = await import("@/lib/img/cutout");
    if (get().epoch !== epoch) return;

    let failure: string | null = null;

    for (const [index, image] of targets.entries()) {
      const source = byId.get(image.sourceId);
      if (!source) continue;

      const report = (stage: Stage) => {
        if (get().epoch !== epoch) return;
        set({
          mode: { kind: "cutting", file: source.name, done: index, total: targets.length, stage },
        });
      };
      report("loading");

      try {
        const cutout = await removeBackground(source.blob, report);
        if (get().epoch !== epoch) return;
        set((current) => ({
          images: current.images.map((entry) =>
            entry.id === image.id ? { ...entry, cutout } : entry,
          ),
        }));
      } catch (error) {
        // The model either loads or it does not; one failure will be all of them.
        failure = describe(error);
        break;
      }
    }

    if (get().epoch !== epoch) return;
    set({
      mode: { kind: "idle" },
      notice: failure
        ? { kind: "failed", message: "Background removal failed", detail: failure }
        : {
            kind: "saved",
            message: `Background removed from ${targets.length} ${pluralize(targets.length, "image")}`,
            detail: "Export as PNG or WebP to keep the transparency",
          },
    });
  },

  restoreBackground: (ids) =>
    set((state) =>
      editable(state.mode) ? { images: clearCutout(state.images, new Set(ids)) } : {},
    ),

  setConfig: (next) => set({ config: next }),

  setTool: (tool) => set({ tool }),

  startExport: async () => {
    const state = get();
    if (state.mode.kind !== "idle" || state.images.length === 0) return;

    const groups = planOutputs(state.images, state.sources, state.config);
    if (groups.length === 0) return;

    const epoch = state.epoch;
    const base = baseNameFor(presentSources(state.sources, state.images));
    // Only this invocation may retire its own controller — a later export can
    // already have installed its own by the time this one unwinds.
    const controller = new AbortController();
    abort = controller;
    const release = () => {
      if (abort === controller) abort = null;
    };
    set({ mode: { kind: "exporting", progress: null } });

    let outcome: ExportOutcome;
    try {
      outcome = await runExport(groups, state.images, state.sources, state.config, {
        signal: controller.signal,
        onProgress: (progress) => {
          if (get().epoch === epoch) set({ mode: { kind: "exporting", progress } });
        },
      });
    } catch (error) {
      release();
      if (get().epoch === epoch) {
        set({
          mode: { kind: "idle" },
          notice:
            error instanceof Cancelled
              ? { kind: "cancelled" }
              : { kind: "failed", message: "Export failed", detail: describe(error) },
        });
      }
      return;
    }

    release();
    if (get().epoch !== epoch) return;

    if (outcome.files.length > 0) await deliver(outcome.files, base);
    set({ mode: { kind: "idle" }, notice: noticeFor(outcome) });
  },

  cancelExport: () => abort?.abort(),

  /**
   * Empties the workspace and releases what it was holding. The epoch bump is
   * what tells anything still in flight that the workspace it started against
   * is gone.
   */
  clear: () => {
    abort?.abort();
    abort = null;
    releaseAllThumbnails();
    void import("@/lib/img/cutout").then((module) => module.shutdown());
    void import("@/lib/img/decode-client").then((module) => module.shutdown());
    set((state) => ({
      sources: [],
      images: [],
      selection: EMPTY_SELECTION,
      mode: { kind: "idle" },
      notice: null,
      epoch: state.epoch + 1,
    }));
  },
}));

/** Undo is only meaningful for the workspace the images were removed from. */
function restore(epoch: number, removed: RemovedImage[]) {
  useWorkspace.setState((state) =>
    state.epoch === epoch ? { images: restoreImages(state.images, removed) } : {},
  );
}

function noticeFor(outcome: ExportOutcome): Notice {
  if (outcome.files.length === 0) {
    return {
      kind: "failed",
      message: "Nothing could be exported",
      detail: outcome.failures[0]?.message,
    };
  }

  const size =
    outcome.originalBytes > 0
      ? `${formatBytes(outcome.finalBytes)} — ${formatDelta(outcome.originalBytes, outcome.finalBytes)}`
      : formatBytes(outcome.finalBytes);

  return {
    kind: "saved",
    message:
      outcome.files.length === 1
        ? `Saved ${outcome.files[0].name}`
        : `Saved ${outcome.files.length} files`,
    detail:
      outcome.failures.length > 0
        ? `${size} · ${outcome.failures.length} could not be made`
        : size,
  };
}

/** Whether the grid will accept edits right now. */
export function useEditable() {
  return useWorkspace((state) => editable(state.mode));
}

export function useImageSelected(id: string) {
  return useWorkspace((state) => state.selection.ids.has(id));
}

/** The sources the grid is actually showing an image of. */
export function usePresentSources() {
  const sources = useWorkspace((state) => state.sources);
  const images = useWorkspace((state) => state.images);
  return useMemo(() => presentSources(sources, images), [sources, images]);
}

export function useSourceLabel(sourceId: string) {
  const present = usePresentSources();
  return useMemo(() => labelFor(present, sourceId), [present, sourceId]);
}

export function useSource(sourceId: string) {
  return useWorkspace((state) => state.sources.find((source) => source.id === sourceId));
}

/** The one image an edit panel talks about: the first one selected, or the first. */
export function usePrimaryImage(): Image | undefined {
  const images = useWorkspace((state) => state.images);
  const selection = useWorkspace((state) => state.selection.ids);
  return useMemo(
    () => images.find((image) => selection.has(image.id)) ?? images[0],
    [images, selection],
  );
}
