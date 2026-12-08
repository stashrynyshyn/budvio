import { FlaskConical, BadgeCheck } from "lucide-react";
import type { PriceCoverage, PriceSource } from "@/lib/types";
import { formatDate } from "@/lib/format";
import { cn } from "@/lib/utils";

interface PriceSourceLabelProps {
  source: PriceSource;
  /** Detailed coverage, shown in the full variant for mixed estimates. */
  coverage?: PriceCoverage;
  variant?: "badge" | "full";
  /** Which cities have real prices and what it means here (full variant). */
  note?: string | null;
  className?: string;
}

/**
 * Says where the prices come from. Demo catalogs are always labelled as such,
 * so a demo number is never mistaken for a real quote.
 */
export function PriceSourceLabel({ source, coverage, variant = "badge", note, className }: PriceSourceLabelProps) {
  const mixed = source.id === "mixed";
  if (variant === "badge") {
    return (
      <span
        className={cn(
          "inline-flex shrink-0 items-center gap-1.5 whitespace-nowrap rounded-[2px] px-2.5 py-1 text-small font-medium",
          source.isDemo ? "bg-warning-soft text-warning" : "bg-accent-soft text-accent-strong",
          className,
        )}
      >
        {source.isDemo ? <FlaskConical aria-hidden className="size-4" strokeWidth={1.75} /> : <BadgeCheck aria-hidden className="size-4" strokeWidth={1.75} />}
        {mixed ? "Частково демо" : source.isDemo ? "Демо-ціни" : "Перевірені ціни"}
      </span>
    );
  }
  return (
    <div
      className={cn(
        "flex gap-3 border-l-2 py-1 pl-4 pr-2",
        source.isDemo ? "border-warning" : "border-accent-strong",
        className,
      )}
    >
      {source.isDemo ? (
        <FlaskConical aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" strokeWidth={1.75} />
      ) : (
        <BadgeCheck aria-hidden className="mt-0.5 size-5 shrink-0 text-accent-strong" strokeWidth={1.75} />
      )}
      <div className="flex flex-col gap-1">
        <p className="font-medium text-ink">
          {mixed
            ? "Частина цін — перевірені, решта — демонстраційні"
            : source.isDemo
              ? "Це демонстраційний розрахунок"
              : "Ціни з каталогу перевірених цін"}
        </p>
        <p className="text-small text-ink/80">
          {mixed && coverage
            ? `Перевірені ціни з джерелом і датою є для ${coverage.catalogParts} з ${coverage.catalogParts + coverage.demoParts + coverage.userParts} цін у кошторисі. Решта — з тестового каталогу й не відображають ринкові ціни. Кнопка «Звідки ця ціна?» біля кожної позиції в «Кошторисі робіт» показує джерела.`
            : source.isDemo
              ? "Перевірених цін для цього розрахунку поки немає, тому використано тестовий каталог. Ці ціни не відображають ринкові й не є кошторисом. Пояснення — під кнопкою «Звідки ця ціна?» біля позицій."
              : `Найновіше оновлення цін — ${formatDate(source.updatedAt)}. Джерела кожної ціни — під кнопкою «Звідки ця ціна?» у «Кошторисі робіт».`}
          {coverage && coverage.staleParts > 0 && ` Увага: ${coverage.staleParts} цін давно не оновлювалися.`}
        </p>
        {note && <p className="text-small font-semibold text-ink">{note}</p>}
      </div>
    </div>
  );
}
