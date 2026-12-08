import { cn } from "@/lib/utils";

interface SectionHeadingProps {
  id: string;
  eyebrow: string;
  title: string;
  lead?: string;
  className?: string;
  inverted?: boolean;
}

export function SectionHeading({ id, eyebrow, title, lead, className, inverted }: SectionHeadingProps) {
  return (
    <div className={cn("flex max-w-2xl flex-col gap-3", className)}>
      <p className={cn("eyebrow", inverted && "text-accent-soft")}>{eyebrow}</p>
      <h2 id={id} className={cn("text-h2", inverted ? "text-on-primary" : "text-ink")}>
        {title}
      </h2>
      {lead && <p className={cn("text-lead", inverted ? "text-on-primary/80" : "text-ink/75")}>{lead}</p>}
    </div>
  );
}
