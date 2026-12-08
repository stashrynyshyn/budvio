"use client";

import { useInView } from "@/components/motion/useInView";
import { cn } from "@/lib/utils";

/**
 * One bar split into the budget's parts. Grows into place the first time it is
 * seen; decorative — the ledger next to it carries the numbers.
 */
export function StackedBar({ parts, className }: { parts: { key: string; share: number; color: string }[]; className?: string }) {
  const [ref, seen] = useInView<HTMLDivElement>();
  return (
    <div ref={ref} aria-hidden className={cn("flex h-10 w-full gap-[2px]", className)}>
      {parts.map((p, i) => (
        <span
          key={p.key}
          className="h-full origin-left transition-transform duration-[900ms] ease-[var(--ease-out-soft)] motion-reduce:transition-none"
          style={{
            width: `${p.share * 100}%`,
            background: p.color,
            transform: seen ? "scaleX(1)" : "scaleX(0)",
            transitionDelay: `${i * 70}ms`,
          }}
        />
      ))}
    </div>
  );
}
