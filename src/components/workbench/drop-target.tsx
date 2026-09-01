"use client";

import { useEffect, useRef, useState } from "react";
import { useWorkspace } from "@/lib/workspace/store";

function carriesFiles(transfer: DataTransfer | null): transfer is DataTransfer {
  return !!transfer && transfer.types.includes("Files");
}

/**
 * The whole route takes files, not just the panel in the middle of it. This
 * also catches drops that land nowhere in particular: without it the browser
 * opens the dropped image and navigates away from a workspace that is not saved
 * anywhere.
 *
 * Anything that handles its own drop — the Dropzone — has already called
 * preventDefault by the time the event reaches the window, which is how a drop
 * on it is not also taken here.
 */
export function DropTarget() {
  const [armed, setArmed] = useState(false);
  const disarm = useRef<ReturnType<typeof setTimeout> | null>(null);

  useEffect(() => {
    const stand = () => {
      if (disarm.current) clearTimeout(disarm.current);
      disarm.current = null;
      setArmed(false);
    };

    // A drag leaving the window fires nothing dependable, so the overlay stays
    // up only as long as dragover keeps arriving.
    const over = (event: DragEvent) => {
      if (event.defaultPrevented) return;
      if (!carriesFiles(event.dataTransfer)) return;
      event.preventDefault();
      if (useWorkspace.getState().mode.kind !== "idle") return;
      setArmed(true);
      if (disarm.current) clearTimeout(disarm.current);
      disarm.current = setTimeout(stand, 120);
    };

    const drop = (event: DragEvent) => {
      if (event.defaultPrevented) return;
      if (!carriesFiles(event.dataTransfer)) return;
      event.preventDefault();
      const dropped = event.dataTransfer.files;
      stand();
      void useWorkspace.getState().ingest(dropped);
    };

    window.addEventListener("dragover", over);
    window.addEventListener("drop", drop);
    window.addEventListener("dragend", stand);
    return () => {
      window.removeEventListener("dragover", over);
      window.removeEventListener("drop", drop);
      window.removeEventListener("dragend", stand);
      if (disarm.current) clearTimeout(disarm.current);
    };
  }, []);

  if (!armed) return null;

  return (
    <div
      aria-hidden
      className="pointer-events-none fixed top-11 right-0 bottom-0 left-0 z-[60] flex bg-surface/70 p-4 backdrop-blur-[2px] sm:p-6"
    >
      <div className="flex flex-1 items-center justify-center rounded-panel border-2 border-dashed border-seal-ink bg-seal-wash/80">
        <p className="text-lg font-medium text-ink">Let go to add these</p>
      </div>
    </div>
  );
}
