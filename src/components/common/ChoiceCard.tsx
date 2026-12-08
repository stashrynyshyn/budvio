"use client";

import * as React from "react";
import * as RadioGroup from "@radix-ui/react-radio-group";
import { type LucideIcon } from "lucide-react";
import { cn } from "@/lib/utils";

interface ChoiceCardGroupProps {
  /** Visible question, also the group's accessible name. */
  legend: string;
  description?: string;
  value: string | undefined;
  onValueChange: (value: string) => void;
  error?: string;
  columns?: 1 | 2 | 3;
  children: React.ReactNode;
  name: string;
  /** Visually smaller legend for secondary questions. */
  size?: "lg" | "md";
}

const colClass = {
  1: "grid-cols-1",
  2: "grid-cols-1 sm:grid-cols-2",
  3: "grid-cols-1 md:grid-cols-3",
};

/** A labelled radio group of large selectable cards. Arrow keys move between cards. */
export function ChoiceCardGroup({
  legend,
  description,
  value,
  onValueChange,
  error,
  columns = 3,
  children,
  name,
  size = "lg",
}: ChoiceCardGroupProps) {
  const id = React.useId();
  const legendId = `${id}-legend`;
  const descId = description ? `${id}-desc` : undefined;
  const errId = error ? `${id}-err` : undefined;
  return (
    <div role="group" aria-labelledby={legendId} className="flex flex-col gap-4">
      <div>
        <p id={legendId} className={cn("font-medium text-ink", size === "lg" ? "text-h3" : "text-lead")}>
          {legend}
        </p>
        {description && (
          <p id={descId} className="mt-1 max-w-[60ch] text-body text-muted">
            {description}
          </p>
        )}
      </div>
      <RadioGroup.Root
        name={name}
        value={value ?? ""}
        onValueChange={onValueChange}
        aria-labelledby={legendId}
        aria-describedby={[descId, errId].filter(Boolean).join(" ") || undefined}
        aria-invalid={error ? true : undefined}
        aria-required
        className={cn("grid gap-2.5", colClass[columns])}
      >
        {children}
      </RadioGroup.Root>
      {error && <FieldError id={errId!}>{error}</FieldError>}
    </div>
  );
}

export function FieldError({ id, children }: { id: string; children: React.ReactNode }) {
  return (
    <p id={id} role="alert" className="flex items-start gap-2 border-l-2 border-danger py-1 pl-3 text-body font-medium text-danger">
      <svg aria-hidden viewBox="0 0 20 20" className="mt-1 size-4 shrink-0" fill="currentColor">
        <path d="M10 1.5a8.5 8.5 0 1 0 0 17 8.5 8.5 0 0 0 0-17Zm-.9 4h1.8v6h-1.8v-6Zm0 7.5h1.8v1.8h-1.8V13Z" />
      </svg>
      <span>{children}</span>
    </p>
  );
}

interface ChoiceCardProps {
  value: string;
  label: string;
  hint?: string;
  icon?: LucideIcon;
  disabled?: boolean;
  /** Shown instead of the hint when disabled, so the reason is always visible. */
  disabledReason?: string;
  layout?: "row" | "tile";
}

export function ChoiceCard({ value, label, hint, icon: Icon, disabled, disabledReason, layout = "row" }: ChoiceCardProps) {
  const tile = layout === "tile";
  return (
    <RadioGroup.Item
      value={value}
      disabled={disabled}
      className={cn(
        "group relative flex w-full gap-4 rounded-[var(--radius-card)] border border-ink/20 bg-transparent text-left transition-[border-color,background-color,box-shadow] duration-200",
        tile ? "min-h-[84px] items-start p-5 md:min-h-[132px] md:flex-col" : "min-h-[84px] items-start p-5",
        "hover:border-ink/55 hover:bg-surface/60",
        "data-[state=checked]:border-ink data-[state=checked]:bg-surface data-[state=checked]:shadow-[inset_0_0_0_1px_var(--color-ink)]",
        "disabled:cursor-not-allowed disabled:border-dashed disabled:bg-transparent disabled:hover:border-ink/20",
      )}
    >
      {Icon && (
        <span aria-hidden className="shrink-0 pt-0.5 text-accent-strong transition-colors group-data-[state=checked]:text-ink group-disabled:text-muted">
          <Icon className="size-7" strokeWidth={1.25} />
        </span>
      )}
      <span className="flex min-w-0 flex-1 flex-col gap-1 pr-8">
        <span className="text-[1.0625rem] font-medium leading-snug text-ink group-disabled:text-ink/70">{label}</span>
        {disabled && disabledReason ? (
          <span className="text-small leading-snug text-ink/80">{disabledReason}</span>
        ) : (
          hint && <span className="text-small leading-snug text-muted">{hint}</span>
        )}
      </span>
      <span
        aria-hidden
        className="absolute right-4 top-4 grid size-5 place-items-center rounded-full border border-ink/50 transition-colors group-data-[state=checked]:border-ink group-disabled:hidden"
      >
        <RadioGroup.Indicator className="block size-2.5 rounded-full bg-ink motion-safe:animate-[fade_.2s_ease-out]" />
      </span>
    </RadioGroup.Item>
  );
}
