import type { Estimate } from "@/lib/types";
import { formatUAHShort } from "@/lib/format";
import { cn } from "@/lib/utils";

interface RangeBarProps {
  estimate: Estimate;
  /** Light colours on a dark panel. */
  inverted?: boolean;
  compact?: boolean;
  className?: string;
}

/**
 * The min–max range drawn as a dimension line, with a notch at the most
 * likely budget. Decorative: the same numbers are always stated in text.
 */
export function RangeBar({ estimate: e, inverted, compact, className }: RangeBarProps) {
  const pos = ((e.budget - e.low) / (e.high - e.low)) * 100;
  const line = inverted ? "bg-on-primary/50" : "bg-ink/45";
  return (
    <div aria-hidden className={cn("flex flex-col gap-2", className)}>
      <div className="relative h-5">
        {/* The measured span, with end ticks. */}
        <span className={cn("absolute inset-x-0 top-1/2 h-px", line)} />
        <span className={cn("absolute left-0 top-0.5 h-4 w-px", line)} />
        <span className={cn("absolute right-0 top-0.5 h-4 w-px", line)} />
        {/* The likely budget: a solid section around the notch. */}
        <span
          className={cn("absolute top-1/2 h-[3px] -translate-y-1/2", inverted ? "bg-on-primary" : "bg-ink")}
          style={{ left: `${Math.max(0, pos - 18)}%`, right: `${Math.max(0, 100 - pos - 18)}%` }}
        />
        <span
          className={cn("absolute top-0 h-5 w-[2px] -translate-x-1/2", inverted ? "bg-on-primary" : "bg-ink")}
          style={{ left: `${pos}%` }}
        />
      </div>
      {!compact && (
        <div className={cn("tabular flex justify-between text-small", inverted ? "text-on-primary/70" : "text-muted")}>
          <span>від {formatUAHShort(e.low)}</span>
          <span>до {formatUAHShort(e.high)}</span>
        </div>
      )}
    </div>
  );
}

/**
 * Budget and reserve side by side on one scale: solid for the budget,
 * umber hatching for the reserve that sits on top of it.
 */
export function BudgetReserveBar({ estimate: e, className }: { estimate: Estimate; className?: string }) {
  const total = e.totalWithReserve || 1;
  const budgetPct = (e.budget / total) * 100;
  return (
    <div aria-hidden className={cn("flex h-3 w-full overflow-hidden", className)}>
      <span className="h-full bg-ink" style={{ width: `${budgetPct}%` }} />
      <span className="h-full w-px bg-background" />
      <span className="hatch-umber h-full flex-1" />
    </div>
  );
}
