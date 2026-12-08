import { AlertTriangle } from "lucide-react";

interface ErrorStateProps {
  title?: string;
  description: string;
  action?: React.ReactNode;
}

export function ErrorState({ title = "Щось пішло не так", description, action }: ErrorStateProps) {
  return (
    <div
      role="alert"
      className="flex max-w-2xl flex-col items-start gap-5 border-t-2 border-danger pt-8"
    >
      <span aria-hidden className="text-danger">
        <AlertTriangle className="size-7" />
      </span>
      <h2 className="text-h2 text-ink">{title}</h2>
      <p className="max-w-[48ch] text-body text-ink/80">{description}</p>
      {action && (
        <div className="mt-2 flex w-full flex-col items-stretch gap-3 sm:w-auto sm:flex-row sm:flex-wrap [&>*]:whitespace-normal">
          {action}
        </div>
      )}
    </div>
  );
}
