"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { motion } from "motion/react";
import { Button } from "@/components/ui/button";
import { Preview } from "@/components/workbench/preview";
import { pluralize } from "@/lib/format";
import { displaySize, sourceBoxToDisplay, type Box, type Size } from "@/lib/img/geometry";
import type { Image, Source } from "@/lib/img/types";
import { cn } from "@/lib/cn";

/** Below this a drag reads as a mis-click rather than a crop. */
const MIN = 0.02;

type Handle = "nw" | "n" | "ne" | "e" | "se" | "s" | "sw" | "w";

const HANDLES: Handle[] = ["nw", "n", "ne", "e", "se", "s", "sw", "w"];

const CURSORS: Record<Handle, string> = {
  nw: "nwse-resize",
  n: "ns-resize",
  ne: "nesw-resize",
  e: "ew-resize",
  se: "nwse-resize",
  s: "ns-resize",
  sw: "nesw-resize",
  w: "ew-resize",
};

/** null is free-form; everything else is width over height, as shown. */
const PRESETS: Array<{ label: string; ratio: number | null }> = [
  { label: "Free", ratio: null },
  { label: "Original", ratio: 0 },
  { label: "1:1", ratio: 1 },
  { label: "4:3", ratio: 4 / 3 },
  { label: "3:4", ratio: 3 / 4 },
  { label: "16:9", ratio: 16 / 9 },
  { label: "9:16", ratio: 9 / 16 },
  { label: "3:2", ratio: 3 / 2 },
  { label: "2:3", ratio: 2 / 3 },
];

const clamp01 = (value: number) => Math.min(1, Math.max(0, value));

/**
 * The rectangle is kept as a fraction of what is on screen, so one drag can be
 * applied to a selection of images that are not all the same size or shape.
 * Ratios, though, are about pixels, so they are converted through the surface
 * the drag happened on.
 */
function normalizedRatio(ratio: number, surface: Size) {
  return (ratio * surface.height) / surface.width;
}

function resizeFrom(start: Box, handle: Handle, at: { x: number; y: number }): Box {
  let left = start.x;
  let top = start.y;
  let right = start.x + start.width;
  let bottom = start.y + start.height;

  if (handle.includes("w")) left = at.x;
  if (handle.includes("e")) right = at.x;
  if (handle.includes("n")) top = at.y;
  if (handle.includes("s")) bottom = at.y;

  return {
    x: Math.min(left, right),
    y: Math.min(top, bottom),
    width: Math.abs(right - left),
    height: Math.abs(bottom - top),
  };
}

/**
 * Holds the box to its ratio, growing or shrinking away from whichever edge the
 * user is not holding, then pulls the result back inside the image.
 */
function constrain(box: Box, target: number | null, handle: Handle | "new"): Box {
  let { width, height } = box;

  if (target) {
    if (handle === "n" || handle === "s") width = height * target;
    else if (handle === "e" || handle === "w") height = width / target;
    else if (width / height > target) width = height * target;
    else height = width / target;
  }

  const fixedRight = handle !== "new" && handle.includes("w");
  const fixedBottom = handle !== "new" && handle.includes("n");
  const centreX = handle === "n" || handle === "s";
  const centreY = handle === "e" || handle === "w";

  let x = fixedRight
    ? box.x + box.width - width
    : centreX
      ? box.x + (box.width - width) / 2
      : box.x;
  let y = fixedBottom
    ? box.y + box.height - height
    : centreY
      ? box.y + (box.height - height) / 2
      : box.y;

  // Scale about the held edge rather than clipping, so the ratio survives the
  // box being dragged off the side of the image.
  const room = Math.min(
    1,
    width > 0 ? (x < 0 ? width + x : x + width > 1 ? 1 - x : width) / width : 1,
    height > 0 ? (y < 0 ? height + y : y + height > 1 ? 1 - y : height) / height : 1,
  );
  if (room < 1 && room > 0) {
    const shrunkWidth = width * room;
    const shrunkHeight = height * room;
    x = fixedRight ? x + (width - shrunkWidth) : centreX ? x + (width - shrunkWidth) / 2 : x;
    y = fixedBottom ? y + (height - shrunkHeight) : centreY ? y + (height - shrunkHeight) / 2 : y;
    width = shrunkWidth;
    height = shrunkHeight;
  }

  x = clamp01(Math.min(x, 1 - width));
  y = clamp01(Math.min(y, 1 - height));
  return { x, y, width: Math.min(width, 1 - x), height: Math.min(height, 1 - y) };
}

type Drag =
  | { kind: "new"; from: { x: number; y: number } }
  | { kind: "move"; grab: { x: number; y: number }; start: Box }
  | { kind: "resize"; handle: Handle; start: Box };

export function CropOverlay({
  image,
  source,
  count,
  cropped,
  onApply,
  onClear,
  onClose,
}: {
  image: Image;
  source: Source;
  count: number;
  cropped: boolean;
  onApply: (box: Box) => void;
  onClear: () => void;
  onClose: () => void;
}) {
  const view = displaySize({ width: source.width, height: source.height }, image.turn);

  const [ratio, setRatio] = useState<number | null>(null);
  const [rect, setRect] = useState<Box | null>(() =>
    image.crop ? sourceBoxToDisplay(image.crop, image.turn, image.flip) : null,
  );
  const [fitted, setFitted] = useState<Size | null>(null);

  const frame = useRef<HTMLDivElement>(null);
  const surface = useRef<HTMLDivElement>(null);
  const drag = useRef<Drag | null>(null);

  useEffect(() => {
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") onClose();
      if (event.key === "Enter" && rect) onApply(rect);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose, onApply, rect]);

  // The surface holds nothing in flow, so an aspect ratio alone would leave it
  // with no size at all. It is fitted to the space around it instead.
  useEffect(() => {
    const node = frame.current;
    if (!node) return;

    const fit = () => {
      const scale = Math.min(node.clientWidth / view.width, node.clientHeight / view.height);
      if (scale > 0) setFitted({ width: view.width * scale, height: view.height * scale });
    };

    fit();
    const observer = new ResizeObserver(fit);
    observer.observe(node);
    return () => observer.disconnect();
  }, [view.width, view.height]);

  const target = ratio === 0 ? view.width / view.height : ratio;
  const normalized =
    target && fitted ? normalizedRatio(target, fitted) : target ? target : null;

  const pointAt = useCallback((event: React.PointerEvent) => {
    const bounds = surface.current!.getBoundingClientRect();
    return {
      x: clamp01((event.clientX - bounds.left) / bounds.width),
      y: clamp01((event.clientY - bounds.top) / bounds.height),
    };
  }, []);

  const applyPreset = (next: number | null) => {
    setRatio(next);
    if (!rect || next === null || !fitted) return;
    const wanted = normalizedRatio(next === 0 ? view.width / view.height : next, fitted);
    setRect(constrain(rect, wanted, "se"));
  };

  const start = (event: React.PointerEvent, action: Drag) => {
    event.stopPropagation();
    event.preventDefault();
    (event.target as Element).setPointerCapture(event.pointerId);
    drag.current = action;
    if (action.kind === "new") setRect(null);
  };

  const move = (event: React.PointerEvent) => {
    const action = drag.current;
    if (!action) return;
    const at = pointAt(event);

    if (action.kind === "new") {
      const raw = {
        x: Math.min(action.from.x, at.x),
        y: Math.min(action.from.y, at.y),
        width: Math.abs(at.x - action.from.x),
        height: Math.abs(at.y - action.from.y),
      };
      setRect(constrain(raw, normalized, "new"));
      return;
    }

    if (action.kind === "move") {
      const width = action.start.width;
      const height = action.start.height;
      setRect({
        x: Math.min(Math.max(0, action.start.x + at.x - action.grab.x), 1 - width),
        y: Math.min(Math.max(0, action.start.y + at.y - action.grab.y), 1 - height),
        width,
        height,
      });
      return;
    }

    setRect(constrain(resizeFrom(action.start, action.handle, at), normalized, action.handle));
  };

  const end = () => {
    const was = drag.current;
    drag.current = null;
    if (was?.kind !== "new") return;
    // A drag too small to be a crop was a mis-click on the image.
    setRect((current) =>
      current && current.width > MIN && current.height > MIN ? current : null,
    );
  };

  const pixels = rect
    ? {
        width: Math.max(1, Math.round(rect.width * view.width)),
        height: Math.max(1, Math.round(rect.height * view.height)),
      }
    : null;

  // The overlay always shows the whole image, with its crop as the starting
  // rectangle — so a second crop is not a crop of a crop.
  const whole: Image = { ...image, crop: null, tilt: 0 };

  // Below the header rather than over it: the header is sticky in the body's
  // own stacking context, so nothing rendered inside the route can cover it,
  // and anything placed up there would simply be unreachable.
  return (
    <div className="fixed top-11 right-0 bottom-0 left-0 z-50 flex flex-col bg-steel-950/80 backdrop-blur-sm">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
        className="flex min-h-0 flex-1 flex-col"
      >
        <div className="flex flex-wrap items-center gap-2 px-4 py-3 sm:px-6">
          <span className="etch mr-1 text-white/45">Ratio</span>
          {PRESETS.map((preset) => (
            <button
              key={preset.label}
              type="button"
              aria-pressed={ratio === preset.ratio}
              onClick={() => applyPreset(preset.ratio)}
              className={cn(
                "h-7 rounded-full px-3 text-[13px] font-medium transition-colors",
                ratio === preset.ratio
                  ? "bg-white text-steel-900"
                  : "text-white/60 hover:bg-white/10 hover:text-white",
              )}
            >
              {preset.label}
            </button>
          ))}
        </div>

        <div className="flex min-h-0 flex-1 px-4 pb-4 sm:px-6">
          <div ref={frame} className="relative min-h-0 flex-1">
            {fitted && (
              <div
                ref={surface}
                onPointerDown={(event) => start(event, { kind: "new", from: pointAt(event) })}
                onPointerMove={move}
                onPointerUp={end}
                onPointerCancel={end}
                className="absolute top-1/2 left-1/2 -translate-x-1/2 -translate-y-1/2 cursor-crosshair touch-none select-none"
                style={{ width: fitted.width, height: fitted.height }}
              >
                <Preview image={whole} source={source} className="size-full" />

                {rect && (
                  <>
                    <div
                      className="pointer-events-none absolute inset-0 bg-steel-950/60"
                      style={{
                        clipPath: `polygon(0% 0%, 0% 100%, ${rect.x * 100}% 100%, ${rect.x * 100}% ${rect.y * 100}%, ${(rect.x + rect.width) * 100}% ${rect.y * 100}%, ${(rect.x + rect.width) * 100}% ${(rect.y + rect.height) * 100}%, ${rect.x * 100}% ${(rect.y + rect.height) * 100}%, ${rect.x * 100}% 100%, 100% 100%, 100% 0%)`,
                      }}
                    />

                    <div
                      onPointerDown={(event) =>
                        start(event, { kind: "move", grab: pointAt(event), start: rect })
                      }
                      className="absolute cursor-move"
                      style={{
                        left: `${rect.x * 100}%`,
                        top: `${rect.y * 100}%`,
                        width: `${rect.width * 100}%`,
                        height: `${rect.height * 100}%`,
                      }}
                    >
                      <div className="pointer-events-none absolute inset-0 border border-seal-lamp" />
                      {/* Thirds, which is what the rectangle is usually being
                          placed against. */}
                      <div className="pointer-events-none absolute inset-0 opacity-40">
                        <div className="absolute top-1/3 right-0 left-0 border-t border-white/60" />
                        <div className="absolute top-2/3 right-0 left-0 border-t border-white/60" />
                        <div className="absolute top-0 bottom-0 left-1/3 border-l border-white/60" />
                        <div className="absolute top-0 bottom-0 left-2/3 border-l border-white/60" />
                      </div>

                      {HANDLES.map((handle) => (
                        <button
                          key={handle}
                          type="button"
                          aria-label={`Resize from ${handle}`}
                          onPointerDown={(event) =>
                            start(event, { kind: "resize", handle, start: rect })
                          }
                          style={{ cursor: CURSORS[handle] }}
                          className={cn(
                            "absolute size-4 rounded-[2px] border border-steel-950/40 bg-seal-lamp",
                            handle.includes("n") && "-top-2",
                            handle.includes("s") && "-bottom-2",
                            !handle.includes("n") && !handle.includes("s") && "top-1/2 -mt-2",
                            handle.includes("w") && "-left-2",
                            handle.includes("e") && "-right-2",
                            !handle.includes("w") && !handle.includes("e") && "left-1/2 -ml-2",
                          )}
                        />
                      ))}
                    </div>
                  </>
                )}
              </div>
            )}
          </div>
        </div>

        <div className="border-t border-white/10 bg-steel-950">
          <div className="mx-auto flex max-w-[1440px] items-center gap-3 px-4 py-3 sm:px-6">
            <p className="min-w-0 flex-1 truncate text-[13px] text-white/55">
              {pixels ? (
                <span className="readout text-white">
                  {pixels.width} × {pixels.height}
                </span>
              ) : (
                "Drag across the image to keep only that area"
              )}
              {image.tilt !== 0 && (
                <span className="ml-2 text-white/40">· the tilt is applied after this</span>
              )}
            </p>

            {cropped && (
              <Button
                variant="quiet"
                size="sm"
                onClick={onClear}
                className="text-white/60 hover:bg-white/10 hover:text-white"
              >
                Clear crop
              </Button>
            )}
            <Button
              variant="quiet"
              size="sm"
              onClick={onClose}
              className="text-white/60 hover:bg-white/10 hover:text-white"
            >
              Cancel
            </Button>
            <Button
              size="sm"
              disabled={!rect}
              onClick={() => rect && onApply(rect)}
              className="bg-white text-steel-900 hover:bg-white/90"
            >
              Crop {count} {pluralize(count, "image")}
            </Button>
          </div>
        </div>
      </motion.div>
    </div>
  );
}
