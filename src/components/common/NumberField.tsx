"use client";

import * as React from "react";
import { Minus, Plus } from "lucide-react";
import { Label } from "@/components/ui/label";
import { cn } from "@/lib/utils";

interface NumberFieldProps {
  id: string;
  label: string;
  value: number | undefined;
  onChange: (value: number | undefined) => void;
  onBlur?: () => void;
  hint?: string;
  error?: string;
  suffix?: string;
  step?: number;
  min?: number;
  max?: number;
  /** Shows −/+ buttons for people who find typing harder. */
  withSteppers?: boolean;
  size?: "lg" | "md";
  className?: string;
}

/** Parses "54", "54,5", "54.5", "54 м²" or "54 кв.м" into a number; empty input gives undefined. */
export function parseNumber(raw: string): number | undefined {
  const cleaned = raw
    .replace(/кв\.?\s*м\.?|м²|м2/gi, "")
    .replace(/\s/g, "")
    .replace(",", ".");
  if (cleaned === "") return undefined;
  const n = Number(cleaned);
  return Number.isFinite(n) ? n : NaN;
}

const display = (n: number | undefined) =>
  n === undefined || Number.isNaN(n) ? "" : String(n).replace(".", ",");

/** Numeric input with a visible label, unit suffix, hint and error message. */
export const NumberField = React.forwardRef<HTMLInputElement, NumberFieldProps>(function NumberField(
  { id, label, value, onChange, onBlur, hint, error, suffix, step = 1, min, max, withSteppers, size = "lg", className },
  ref,
) {
  const [text, setText] = React.useState(display(value));
  const lastValue = React.useRef(value);
  React.useEffect(() => {
    if (value !== lastValue.current) {
      lastValue.current = value;
      setText(display(value));
    }
  }, [value]);

  const commit = (next: number | undefined) => {
    lastValue.current = next;
    onChange(next);
  };
  const nudge = (dir: 1 | -1) => {
    const base = value === undefined || Number.isNaN(value) ? (min ?? 0) : value;
    let next = Math.round((base + dir * step) * 10) / 10;
    if (min !== undefined) next = Math.max(min, next);
    if (max !== undefined) next = Math.min(max, next);
    setText(display(next));
    commit(next);
  };

  const hintId = hint ? `${id}-hint` : undefined;
  const errId = error ? `${id}-error` : undefined;
  const h = size === "lg" ? "h-14 text-xl" : "h-12 text-lg";

  return (
    <div className={cn("flex flex-col gap-2", className)}>
      <Label htmlFor={id}>{label}</Label>
      {hint && (
        <p id={hintId} className="-mt-1 text-small text-muted">
          {hint}
        </p>
      )}
      <div className="flex items-stretch gap-2">
        {withSteppers && (
          <button
            type="button"
            onClick={() => nudge(-1)}
            aria-label={`Зменшити: ${label}`}
            className={cn(
              "grid shrink-0 place-items-center rounded-[var(--radius-control)] border border-ink/30 text-ink transition-colors hover:border-ink hover:bg-ink/[0.04]",
              size === "lg" ? "size-14" : "size-12",
            )}
          >
            <Minus aria-hidden className="size-5" strokeWidth={1.5} />
          </button>
        )}
        <div className="relative min-w-0 flex-1">
          <input
            ref={ref}
            id={id}
            type="text"
            inputMode="decimal"
            autoComplete="off"
            value={text}
            onChange={(e) => {
              setText(e.target.value);
              commit(parseNumber(e.target.value));
            }}
            onBlur={onBlur}
            aria-invalid={error ? true : undefined}
            aria-describedby={[hintId, errId].filter(Boolean).join(" ") || undefined}
            className={cn(
              "tabular w-full rounded-[var(--radius-control)] border bg-surface px-4 font-medium text-ink transition-[border-color,box-shadow]",
              "focus:border-ink focus:shadow-[inset_0_0_0_1px_var(--color-ink)]",
              error ? "border-danger shadow-[inset_0_0_0_1px_var(--color-danger)]" : "border-ink/35",
              suffix && "pr-14",
              h,
            )}
          />
          {suffix && (
            <span aria-hidden className="pointer-events-none absolute inset-y-0 right-4 flex items-center text-lg text-muted">
              {suffix}
            </span>
          )}
        </div>
        {withSteppers && (
          <button
            type="button"
            onClick={() => nudge(1)}
            aria-label={`Збільшити: ${label}`}
            className={cn(
              "grid shrink-0 place-items-center rounded-[var(--radius-control)] border border-ink/30 text-ink transition-colors hover:border-ink hover:bg-ink/[0.04]",
              size === "lg" ? "size-14" : "size-12",
            )}
          >
            <Plus aria-hidden className="size-5" strokeWidth={1.5} />
          </button>
        )}
      </div>
      {error && (
        <p id={errId} role="alert" className="text-body font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
});
