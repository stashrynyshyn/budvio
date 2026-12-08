"use client";

import * as React from "react";
import { cn } from "@/lib/utils";

interface SwitchProps {
  checked: boolean;
  onCheckedChange: (checked: boolean) => void;
  /** Accessible name, e.g. «Стіни, Ванна кімната». */
  label: string;
  /** Id of an element that explains the switch further. */
  describedBy?: string;
  disabled?: boolean;
  className?: string;
}

/**
 * On/off switch with a 48 px target. The state is also written in text
 * («Увімкнено» / «Вимкнено»), so it never relies on colour alone.
 */
export function Switch({ checked, onCheckedChange, label, describedBy, disabled, className }: SwitchProps) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      disabled={disabled}
      onClick={() => onCheckedChange(!checked)}
      className={cn(
        "group inline-flex min-h-12 shrink-0 items-center gap-2.5 rounded-full py-1 pl-1 pr-1 disabled:cursor-not-allowed disabled:opacity-60 sm:pr-3",
        className,
      )}
    >
      <span
        aria-hidden
        className={cn(
          "relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border-2 transition-colors duration-200",
          checked ? "border-primary bg-primary" : "border-border-strong bg-surface-2",
        )}
      >
        <span
          className={cn(
            "absolute top-1/2 size-6 -translate-y-1/2 rounded-full bg-surface shadow-soft transition-[left] duration-200",
            checked ? "left-[calc(100%-1.625rem)]" : "left-0.5 bg-ink/45",
          )}
        />
      </span>
      <span aria-hidden className={cn("hidden w-[5.5rem] text-left text-small font-semibold sm:inline", checked ? "text-ink" : "text-ink/70")}>
        {checked ? "Увімкнено" : "Вимкнено"}
      </span>
    </button>
  );
}
