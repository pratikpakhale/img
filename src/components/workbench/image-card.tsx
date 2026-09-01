"use client";

import { memo } from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { Crop, RotateCw, Scissors, Trash2 } from "lucide-react";
import { Preview } from "@/components/workbench/preview";
import { formatBytes } from "@/lib/format";
import { editedSize } from "@/lib/img/geometry";
import { outputSize } from "@/lib/img/pipeline";
import type { Image, Source } from "@/lib/img/types";
import { useImageSelected, useSourceLabel, useWorkspace } from "@/lib/workspace/store";
import { cn } from "@/lib/cn";

function Card({
  image,
  source,
  position,
  editable,
}: {
  image: Image;
  source: Source;
  position: number;
  editable: boolean;
}) {
  const selected = useImageSelected(image.id);
  const label = useSourceLabel(image.sourceId);
  const resize = useWorkspace((state) => state.config.resize);
  const toggleImage = useWorkspace((state) => state.toggleImage);
  const turn = useWorkspace((state) => state.turn);
  const remove = useWorkspace((state) => state.remove);
  const restoreBackground = useWorkspace((state) => state.restoreBackground);

  const { attributes, listeners, setNodeRef, transform, transition, isDragging } = useSortable({
    id: image.id,
    disabled: !editable,
  });

  const natural = { width: source.width, height: source.height };
  const edited = editedSize(natural, image.crop, image.turn, image.tilt);
  const out = outputSize(natural, image.crop, image.turn, image.tilt, resize);
  const resized = out.width !== edited.width || out.height !== edited.height;

  return (
    <li
      ref={setNodeRef}
      style={{
        transform: CSS.Transform.toString(transform),
        transition,
        zIndex: isDragging ? 30 : undefined,
      }}
      className={cn("group relative", isDragging && "opacity-40")}
    >
      <div
        {...attributes}
        {...listeners}
        onClick={(event) => toggleImage(image.id, event.shiftKey)}
        onKeyDown={(event) => {
          if (event.key === "Enter") {
            event.preventDefault();
            toggleImage(image.id, event.shiftKey);
          }
        }}
        aria-pressed={selected}
        aria-label={source.name}
        className={cn(
          "relative block w-full touch-none overflow-hidden rounded-[3px] bg-panel",
          "shadow-[0_1px_2px_rgba(21,26,24,0.10),0_6px_16px_-8px_rgba(21,26,24,0.22)]",
          "outline-offset-[3px] transition-shadow duration-150",
          editable && "cursor-grab active:cursor-grabbing",
          selected
            ? "outline outline-2 outline-ink"
            : "outline outline-1 outline-line hover:outline-ink-faint",
        )}
      >
        <Preview image={image} source={source} />

        <div className="absolute top-1.5 left-1.5 flex items-center gap-1">
          {label && (
            <span className="readout rounded-[2px] bg-steel-900/85 px-1.5 py-0.5 text-[10px] leading-none text-white">
              {label}
            </span>
          )}
          {image.crop && (
            <Badge title="Cropped">
              <Crop className="size-3" strokeWidth={2} />
            </Badge>
          )}
          {image.cutout && (
            <Badge title="Background removed">
              <Scissors className="size-3" strokeWidth={2} />
            </Badge>
          )}
        </div>

        {editable && (
          <div
            className={cn(
              "absolute top-1.5 right-1.5 flex gap-0.5 rounded-full bg-steel-900/88 p-0.5",
              "opacity-0 transition-opacity duration-150",
              "group-hover:opacity-100 group-focus-within:opacity-100",
            )}
          >
            {image.cutout && (
              <Action
                title="Put the background back"
                onClick={() => restoreBackground([image.id])}
              >
                <Scissors className="size-3.5" strokeWidth={1.75} />
                <span className="sr-only">Put the background of {source.name} back</span>
              </Action>
            )}
            <Action title="Turn 90° right" onClick={() => turn([image.id], 90)}>
              <RotateCw className="size-3.5" strokeWidth={1.75} />
              <span className="sr-only">Turn {source.name} right</span>
            </Action>
            <Action title="Remove" danger onClick={() => remove([image.id])}>
              <Trash2 className="size-3.5" strokeWidth={1.75} />
              <span className="sr-only">Remove {source.name}</span>
            </Action>
          </div>
        )}
      </div>

      <p className="mt-2 truncate text-center text-[11px] text-ink-muted" title={source.name}>
        {source.name}
      </p>
      <p
        className={cn(
          "readout truncate text-center text-[10px] transition-colors",
          selected ? "text-ink-soft" : "text-ink-faint",
        )}
      >
        {resized ? (
          <>
            {out.width}×{out.height} · {formatBytes(source.bytes)}
          </>
        ) : (
          <>
            {edited.width}×{edited.height} · {formatBytes(source.bytes)}
          </>
        )}
      </p>
      <span className="sr-only">Image {position}</span>
    </li>
  );
}

function Badge({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <span
      title={title}
      className="flex size-[18px] items-center justify-center rounded-[2px] bg-steel-900/85 text-white"
    >
      {children}
    </span>
  );
}

function Action({
  title,
  danger,
  onClick,
  children,
}: {
  title: string;
  danger?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <button
      type="button"
      title={title}
      onPointerDown={(event) => event.stopPropagation()}
      onClick={(event) => {
        event.stopPropagation();
        onClick();
      }}
      className={cn(
        "flex size-6 items-center justify-center rounded-full text-white/70 transition-colors",
        danger ? "hover:bg-breach-solid hover:text-white" : "hover:bg-white/15 hover:text-white",
      )}
    >
      {children}
    </button>
  );
}

export const ImageCard = memo(Card);
