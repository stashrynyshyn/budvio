"use client";

import { Progress } from "@/components/ui/progress";
import { cn } from "@/lib/utils";

interface StepperProgressProps {
  steps: string[];
  /** 1-based current step. */
  current: number;
  /** Lets the user jump back to a step they already completed. */
  onStepClick?: (step: number) => void;
}

/**
 * The calculator's sequence. Phones: one line with the step and a hairline
 * progress. Desktop: a vertical index with Literata numerals; completed steps
 * can be reopened.
 */
export function StepperProgress({ steps, current, onStepClick }: StepperProgressProps) {
  const total = steps.length;
  const pct = ((current - 1) / total) * 100;
  return (
    <nav aria-label="Кроки розрахунку" className="flex flex-col gap-3">
      <div className="flex items-baseline justify-between gap-4 lg:hidden">
        <p className="flex flex-wrap gap-x-3 text-small">
          <span className="font-medium text-ink">Крок {current} з {total}</span>
          <span className="text-muted">{steps[current - 1]}</span>
        </p>
        <p className="tabular text-small text-muted">{Math.round(pct)}% готово</p>
      </div>
      <Progress value={pct} aria-label="Прогрес розрахунку" className="lg:hidden" />

      <ol className="hidden border-t border-ink/20 lg:block">
        {steps.map((label, i) => {
          const n = i + 1;
          const done = n < current;
          const active = n === current;
          const inner = (
            <>
              <span
                aria-hidden
                className={cn(
                  "figure w-7 shrink-0 text-[1.625rem] leading-none",
                  active ? "text-ink" : done ? "text-accent-strong" : "text-ink/30",
                )}
              >
                {n}
              </span>
              <span className={cn("text-body leading-snug", active ? "font-medium text-ink" : done ? "text-ink" : "text-muted")}>
                {label}
                {done && <span className="sr-only"> (виконано)</span>}
                {done && onStepClick && <span className="mt-0.5 block text-small text-accent-strong">Змінити відповіді</span>}
              </span>
            </>
          );
          return (
            <li key={label} className={cn("relative border-b border-ink/20", active && "border-b-ink")}>
              {active && <span aria-hidden className="absolute -left-px bottom-0 top-0 w-[2px] bg-ink" />}
              {done && onStepClick ? (
                <button
                  type="button"
                  onClick={() => onStepClick(n)}
                  className="flex min-h-16 w-full items-start gap-4 py-4 pl-4 text-left transition-colors hover:bg-ink/[0.03]"
                >
                  {inner}
                </button>
              ) : (
                <div className="flex min-h-16 items-start gap-4 py-4 pl-4" aria-current={active ? "step" : undefined}>
                  {inner}
                </div>
              )}
            </li>
          );
        })}
      </ol>
      <p className="tabular hidden text-small text-muted lg:block">
        Готово на {Math.round(pct)}%
      </p>
    </nav>
  );
}
