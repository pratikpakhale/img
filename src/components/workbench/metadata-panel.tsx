"use client";

import { AlertTriangle, MapPin } from "lucide-react";
import { metadataLines } from "@/lib/img/exif";
import { formatBytes } from "@/lib/format";
import { usePrimaryImage, useSource, useWorkspace } from "@/lib/workspace/store";

/**
 * What the selected file is carrying, shown at intake rather than buried in an
 * export setting — the point of the toggle is lost on someone who does not know
 * their photo has their address in it.
 */
export function MetadataPanel() {
  const primary = usePrimaryImage();
  const source = useSource(primary?.sourceId ?? "");
  const metadata = useWorkspace((state) => state.config.metadata);
  const setTool = useWorkspace((state) => state.setTool);

  if (!source) return null;
  const lines = source.exif ? metadataLines(source.exif) : [];

  return (
    <aside className="rounded-panel border border-line bg-panel p-4">
      <p className="etch text-ink-soft">This file</p>
      <p className="mt-3 truncate text-[13px] font-medium text-ink" title={source.name}>
        {source.name}
      </p>
      <p className="readout mt-1 text-[12px] text-ink-faint">
        {source.width}×{source.height} · {formatBytes(source.bytes)} ·{" "}
        {source.type.replace("image/", "").toUpperCase()}
      </p>

      {lines.length > 0 ? (
        <dl className="mt-4 space-y-2 border-t border-line pt-4">
          {lines.map(([term, value]) => (
            <div key={term} className="flex gap-3 text-[12px]">
              <dt className="w-20 shrink-0 text-ink-faint">{term}</dt>
              <dd className="min-w-0 flex-1 break-words text-ink-muted">
                {term === "Location" ? (
                  <span className="inline-flex items-center gap-1.5 text-breach">
                    <MapPin className="size-3" strokeWidth={2} />
                    {value}
                  </span>
                ) : (
                  value
                )}
              </dd>
            </div>
          ))}
        </dl>
      ) : (
        <p className="mt-4 border-t border-line pt-4 text-[12px] text-ink-faint">
          {source.exif === null
            ? "No metadata in this file."
            : "Nothing worth showing in this file's metadata."}
        </p>
      )}

      {lines.length > 0 && (
        <button
          type="button"
          onClick={() => setTool("finish")}
          className="mt-4 flex w-full items-start gap-2 rounded-[6px] bg-line/50 px-3 py-2 text-left text-[12px] text-ink-muted transition-colors hover:bg-line"
        >
          {metadata === "strip" ? (
            <>
              <span className="mt-px size-3 shrink-0 rounded-full bg-seal-ink" />
              This will be removed from the export.
            </>
          ) : (
            <>
              <AlertTriangle className="mt-px size-3 shrink-0 text-breach" strokeWidth={2} />
              This will be written into the export.
            </>
          )}
        </button>
      )}
    </aside>
  );
}
