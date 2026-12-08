"use client";

import * as React from "react";
import { formatUAH, formatUAHShort } from "@/lib/format";
import { useInView, usePrefersReducedMotion } from "./useInView";

/** Named formats, so server components can choose one (functions can't cross into client components). */
const FORMATS = { uah: formatUAH, uahShort: formatUAHShort } as const;

interface AnimatedNumberProps {
  value: number;
  format: keyof typeof FORMATS;
  /** Count up from this value the first time the number scrolls into view. */
  from?: number;
  duration?: number;
  className?: string;
}

/**
 * A figure that moves to its new value instead of jumping, so a change in the
 * budget is seen, not just shown. The final value is always in the DOM for
 * assistive tech and for the server render; the moving copy is decorative.
 */
export function AnimatedNumber({ value, format: formatKey, from, duration = 700, className }: AnimatedNumberProps) {
  const format = FORMATS[formatKey];
  const [ref, inView] = useInView<HTMLSpanElement>();
  const reduced = usePrefersReducedMotion();
  const [shown, setShown] = React.useState<number>(value);
  const current = React.useRef<number>(from ?? value);
  const started = React.useRef(false);

  // Snap to the starting figure before the first painted frame of the count-up.
  React.useLayoutEffect(() => {
    if (inView && !started.current && from !== undefined && !reduced) setShown(from);
  }, [inView, from, reduced]);

  React.useEffect(() => {
    if (!inView) return;
    if (reduced) {
      current.current = value;
      setShown(value);
      return;
    }
    const start = started.current ? current.current : (from ?? current.current);
    started.current = true;
    if (start === value) {
      setShown(value);
      return;
    }
    let raf = 0;
    const t0 = performance.now();
    const ease = (t: number) => 1 - Math.pow(1 - t, 3);
    const tick = (t: number) => {
      const k = Math.min(1, (t - t0) / duration);
      const v = start + (value - start) * ease(k);
      current.current = v;
      setShown(v);
      if (k < 1) raf = requestAnimationFrame(tick);
    };
    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, inView, reduced, from, duration]);

  return (
    <span ref={ref} className={className}>
      <span className="sr-only">{format(value)}</span>
      <span aria-hidden>{format(Math.round(shown))}</span>
    </span>
  );
}
