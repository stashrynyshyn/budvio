import { cn } from "@/lib/utils";

/** Page-width wrapper: 1360 px measure, 16 px minimum side gutter (20 / 32 / 48 px as the screen grows). */
export function Container({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-[1360px] px-4 min-[400px]:px-5 sm:px-8 lg:px-12", className)}>{children}</div>;
}
