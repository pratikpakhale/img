"use client";

import { CropOverlay } from "@/components/workbench/crop-overlay";
import { useWorkspace } from "@/lib/workspace/store";

/**
 * Turns the cropping mode into the overlay's props. The overlay itself stays a
 * plain drawing surface that knows nothing about the workspace.
 */
export function CropStage() {
  const cropping = useWorkspace((state) => state.mode.kind === "cropping");
  const images = useWorkspace((state) => state.images);
  const sources = useWorkspace((state) => state.sources);
  const selected = useWorkspace((state) => state.selection.ids);
  const applyCrop = useWorkspace((state) => state.applyCrop);
  const dropCrop = useWorkspace((state) => state.dropCrop);
  const stopCropping = useWorkspace((state) => state.stopCropping);

  if (!cropping) return null;

  const target = images.find((image) => selected.has(image.id));
  const source = target && sources.find((entry) => entry.id === target.sourceId);
  if (!target || !source) return null;

  return (
    <CropOverlay
      image={target}
      source={source}
      count={selected.size}
      cropped={images.some((image) => selected.has(image.id) && image.crop)}
      onApply={applyCrop}
      onClear={dropCrop}
      onClose={stopCropping}
    />
  );
}
