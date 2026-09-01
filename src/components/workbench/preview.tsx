"use client";

import { useEffect, useState } from "react";
import {
  boxToPixels,
  displaySize,
  isQuarterTurned,
  sourceBoxToDisplay,
  tiltedBounds,
} from "@/lib/img/geometry";
import { thumbnail } from "@/lib/img/thumbnails";
import type { Image, Source } from "@/lib/img/types";
import { cn } from "@/lib/cn";

/** The pixels a card should be showing: the cutout if there is one, else the file. */
export function previewOf(image: Image, source: Source) {
  return {
    key: `${source.id}:${image.cutout ? "cutout" : "source"}`,
    blob: image.cutout?.blob ?? source.blob,
    transparent: image.cutout !== null || source.type === "image/png",
  };
}

/**
 * The image as the user has left it, drawn with CSS rather than redrawn on a
 * canvas: a crop or a turn shows the instant it is applied, at any size, and
 * costs nothing to undo. The export redraws it properly.
 *
 * Laid out as three nested boxes:
 *   the tilted bounding box → the cropped image, turned → the whole image.
 */
export function Preview({
  image,
  source,
  className,
}: {
  image: Image;
  source: Source;
  className?: string;
}) {
  const { key, blob, transparent } = previewOf(image, source);

  // Adjusted during render rather than in an effect: a cutout replaces the
  // pixels under an image that is already on screen, and clearing the old URL
  // one render later would show the picture it just replaced.
  const [drawn, setDrawn] = useState({ key, url: null as string | null, failed: false });
  if (drawn.key !== key) setDrawn({ key, url: null, failed: false });
  const { url, failed } = drawn.key === key ? drawn : { url: null, failed: false };

  useEffect(() => {
    let live = true;
    thumbnail(key, blob)
      .then((ready) => live && setDrawn({ key, url: ready, failed: false }))
      .catch(() => live && setDrawn({ key, url: null, failed: true }));
    return () => {
      live = false;
    };
  }, [key, blob]);

  const natural = { width: source.width, height: source.height };
  const kept = image.crop ? boxToPixels(image.crop, natural) : natural;
  const turned = displaySize(kept, image.turn);
  const bounds = image.tilt === 0 ? turned : tiltedBounds(turned, image.tilt);

  const window = image.crop
    ? sourceBoxToDisplay(image.crop, image.turn, image.flip)
    : { x: 0, y: 0, width: 1, height: 1 };

  const whole = displaySize(natural, image.turn);
  const quarter = isQuarterTurned(image.turn);

  return (
    <div
      className={cn("relative overflow-hidden", transparent && "checker", className)}
      style={{ aspectRatio: `${bounds.width} / ${bounds.height}` }}
    >
      {url && (
        <div
          className="absolute top-1/2 left-1/2 overflow-hidden"
          style={{
            width: `${(turned.width / bounds.width) * 100}%`,
            height: `${(turned.height / bounds.height) * 100}%`,
            transform: `translate(-50%, -50%) rotate(${image.tilt}deg)`,
          }}
        >
          <div
            className="absolute"
            style={{
              left: `${(-window.x / window.width) * 100}%`,
              top: `${(-window.y / window.height) * 100}%`,
              width: `${(1 / window.width) * 100}%`,
              height: `${(1 / window.height) * 100}%`,
            }}
          >
            {/* A blob: URL drawn on this device. Routing it through next/image
                would send the picture to an image proxy. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={url}
              alt=""
              draggable={false}
              className="absolute top-1/2 left-1/2 max-w-none"
              style={{
                width: quarter ? `${(whole.height / whole.width) * 100}%` : "100%",
                transform: `translate(-50%, -50%) rotate(${image.turn}deg) scale(${
                  image.flip.horizontal ? -1 : 1
                }, ${image.flip.vertical ? -1 : 1})`,
              }}
            />
          </div>
        </div>
      )}

      {!url && !failed && <div className="absolute inset-0 animate-pulse bg-sunken" />}

      {failed && (
        <div className="absolute inset-0 flex items-center justify-center bg-sunken p-3">
          <span className="etch text-center text-breach">Will not draw</span>
        </div>
      )}
    </div>
  );
}
