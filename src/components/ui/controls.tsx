"use client";

import type { ComponentProps, ReactNode } from "react";
import { Plus, X } from "lucide-react";
import { cn } from "@/lib/cn";

export function Field({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div>
      <p className="etch mb-2.5 text-ink-soft">{label}</p>
      {children}
    </div>
  );
}

export function Segment<T extends string>({
  options,
  value,
  onChange,
  label,
  disabled,
}: {
  options: Array<{ value: T; label: string; title?: string; disabled?: boolean }>;
  value: T;
  onChange: (next: T) => void;
  label: string;
  disabled?: boolean;
}) {
  return (
    <div
      role="radiogroup"
      aria-label={label}
      className="inline-flex flex-wrap gap-1 rounded-full bg-line/70 p-1"
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          role="radio"
          aria-checked={value === option.value}
          title={option.title}
          disabled={disabled || option.disabled}
          onClick={() => onChange(option.value)}
          className={cn(
            "h-7 rounded-full px-3 text-[13px] font-medium transition-colors",
            "disabled:cursor-not-allowed disabled:opacity-40",
            value === option.value ? "bg-fill text-on-fill" : "text-ink-muted hover:text-ink",
          )}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}

export function Chip({
  on,
  icon: Icon,
  label,
  onClick,
}: {
  on: boolean;
  icon: typeof Plus;
  label: string;
  onClick: () => void;
}) {
  return (
    <button
      type="button"
      aria-pressed={on}
      onClick={onClick}
      className={cn(
        "inline-flex h-8 items-center gap-1.5 rounded-full border px-3 text-[13px] font-medium transition-colors",
        on
          ? "border-ink bg-fill text-on-fill"
          : "border-line-strong bg-panel text-ink-muted hover:border-ink hover:text-ink",
      )}
    >
      <Icon className="size-3.5" strokeWidth={1.75} />
      {label}
      {on ? (
        <X className="size-3 opacity-60" strokeWidth={2} />
      ) : (
        <Plus className="size-3 opacity-50" strokeWidth={2} />
      )}
    </button>
  );
}

export const inputStyle =
  "h-8 rounded-full border border-line-strong bg-panel px-3 text-[13px] text-ink outline-none placeholder:text-ink-faint focus:border-ink";

export function NumberInput({
  className,
  ...props
}: ComponentProps<"input">) {
  return (
    <input
      type="number"
      inputMode="numeric"
      className={cn(inputStyle, "readout w-[74px]", className)}
      {...props}
    />
  );
}

export function Slider({ className, ...props }: ComponentProps<"input">) {
  return <input type="range" className={cn("rail w-40", className)} {...props} />;
}

export function Detail({ children }: { children: ReactNode }) {
  return (
    <div className="flex flex-wrap items-center gap-x-4 gap-y-2 rounded-[6px] bg-line/50 px-3 py-2.5">
      {children}
    </div>
  );
}
