import Link from "next/link";
import { cn } from "@/lib/utils";

/**
 * Wordmark with a plan symbol: a room outline whose door swing (the quarter
 * arc architects draw for a door) opens into it.
 */
export function Logo({ className, inverted }: { className?: string; inverted?: boolean }) {
  return (
    <Link
      href="/"
      className={cn("inline-flex min-h-12 items-center gap-2.5", inverted ? "text-on-primary" : "text-ink", className)}
      aria-label="Budvio — на головну"
    >
      <LogoMark className="size-7" />
      <span className="font-display text-[1.625rem] font-[430] leading-none tracking-[-0.03em]">Budvio</span>
    </Link>
  );
}

export function LogoMark({ className }: { className?: string }) {
  return (
    <svg aria-hidden viewBox="0 0 28 28" className={className} fill="none" stroke="currentColor" strokeWidth="1.6">
      {/* Walls with a door opening between x=6 and x=14. */}
      <path d="M6 26H2V2h24v24H14" strokeLinecap="square" />
      {/* Door leaf hinged at (6,26), drawn open, and its swing. */}
      <path d="M6 26V18" />
      <path d="M14 26A8 8 0 0 0 6 18" strokeWidth="1" />
    </svg>
  );
}
