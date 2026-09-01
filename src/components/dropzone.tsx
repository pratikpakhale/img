"use client";

import { useId, useRef, useState } from "react";
import { ACCEPT } from "@/lib/intake";
import { cn } from "@/lib/cn";

/** Sorting the usable files from the rest belongs to whoever takes them in. */
export function Dropzone({ onFiles }: { onFiles: (files: FileList | null) => void }) {
  const inputId = useId();
  const [armed, setArmed] = useState(false);
  const depth = useRef(0);

  return (
    <label
      htmlFor={inputId}
      onDragEnter={(event) => {
        event.preventDefault();
        depth.current += 1;
        setArmed(true);
      }}
      onDragOver={(event) => event.preventDefault()}
      onDragLeave={() => {
        depth.current -= 1;
        if (depth.current <= 0) setArmed(false);
      }}
      onDrop={(event) => {
        event.preventDefault();
        depth.current = 0;
        setArmed(false);
        onFiles(event.dataTransfer.files);
      }}
      className={cn(
        "group relative flex cursor-pointer flex-col items-center justify-center text-center",
        "rounded-panel border border-dashed bg-panel transition-all duration-200",
        "gap-3 px-8 py-16 sm:py-24",
        armed
          ? "border-solid border-seal-ink bg-seal-wash"
          : "border-line-strong hover:border-ink-soft",
      )}
    >
      <input
        id={inputId}
        type="file"
        accept={ACCEPT}
        multiple
        className="sr-only"
        onChange={(event) => {
          onFiles(event.target.files);
          event.target.value = "";
        }}
      />

      <span
        aria-hidden
        className={cn(
          "mb-1 flex size-11 items-center justify-center rounded-full border transition-colors",
          armed
            ? "border-seal-ink text-seal-ink"
            : "border-line-strong text-ink-faint group-hover:border-ink-soft group-hover:text-ink-muted",
        )}
      >
        <svg
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="1.5"
          strokeLinecap="round"
          className="size-5"
        >
          <path d="M12 16V4m0 0L7.5 8.5M12 4l4.5 4.5" />
          <path d="M4 15v3a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2v-3" />
        </svg>
      </span>

      <span className="text-lg font-medium text-ink">
        {armed ? "Let go" : "Drop images"}
      </span>

      {!armed && (
        <span className="text-sm text-ink-soft">
          or <span className="underline underline-offset-4">choose files</span>
        </span>
      )}
    </label>
  );
}
