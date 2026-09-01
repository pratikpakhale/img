"use client";

import { sourceLabel } from "@/lib/img/plan";
import { usePresentSources } from "@/lib/workspace/store";

export function SourceLegend() {
  const sources = usePresentSources();
  if (sources.length < 2) return null;

  return (
    <ul className="mt-10 flex flex-wrap gap-x-6 gap-y-2 border-t border-line pt-5">
      {sources.map((source, index) => (
        <li key={source.id} className="flex items-center gap-2">
          <span className="readout rounded-[2px] bg-fill px-1.5 py-0.5 text-[10px] leading-none text-on-fill">
            {sourceLabel(index)}
          </span>
          <span className="text-[13px] text-ink-muted">{source.name}</span>
        </li>
      ))}
    </ul>
  );
}
