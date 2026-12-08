import type { LucideIcon } from "lucide-react";
import { Inbox } from "lucide-react";

interface EmptyStateProps {
  title: string;
  description: string;
  icon?: LucideIcon;
  action?: React.ReactNode;
}

export function EmptyState({ title, description, icon: Icon = Inbox, action }: EmptyStateProps) {
  return (
    <div className="flex max-w-2xl flex-col items-start gap-5 border-t-2 border-ink pt-8">
      <span aria-hidden className="text-accent-strong">
        <Icon className="size-7" strokeWidth={1.25} />
      </span>
      <h2 className="text-h2 text-ink">{title}</h2>
      <p className="max-w-[48ch] text-body text-muted">{description}</p>
      {action && (
        <div className="mt-2 flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:flex-wrap [&>*]:whitespace-normal">
          {action}
        </div>
      )}
    </div>
  );
}
