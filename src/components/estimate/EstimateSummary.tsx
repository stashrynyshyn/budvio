import type { Estimate } from "@/lib/types";
import { MATERIAL_LEVELS, REGIONS, REPAIR_TYPES, labelOf } from "@/lib/options";
import { estimateTitle, formatArea, formatUAH, formatUAHShort } from "@/lib/format";
import { PriceSourceLabel } from "@/components/common/PriceSourceLabel";
import { AnimatedNumber } from "@/components/motion/AnimatedNumber";
import { BudgetReserveBar, RangeBar } from "./RangeBar";
import { cn } from "@/lib/utils";

interface EstimateSummaryProps {
  estimate: Estimate;
  /** "page" renders the h1 title; "preview" is used on the home page. */
  variant?: "page" | "preview";
  className?: string;
}

/**
 * Block 1: what is being renovated (as a drawing's title block), the likely
 * budget, its range, and the reserve kept visibly apart from the budget.
 */
export function EstimateSummary({ estimate: e, variant = "page", className }: EstimateSummaryProps) {
  const page = variant === "page";
  const TitleTag = page ? "h1" : "h3";
  const facts = [
    Math.abs(e.scopeArea - e.input.area) >= 0.5
      ? { label: "Ремонт", value: `${formatArea(e.scopeArea)} із ${formatArea(e.input.area)}` }
      : { label: "Площа", value: formatArea(e.scopeArea) },
    { label: "Тип ремонту", value: labelOf(REPAIR_TYPES, e.input.repairType) },
    { label: "Матеріали", value: labelOf(MATERIAL_LEVELS, e.input.materialLevel) },
    { label: "Регіон", value: e.input.region !== "unspecified" ? labelOf(REGIONS, e.input.region) : "Не вказано" },
  ];
  const reservePct = Math.round(e.reservePercent * 100);

  return (
    <section aria-labelledby={`summary-${e.id}`} className={cn("flex flex-col", className)}>
      <div className="flex flex-wrap items-start justify-between gap-x-6 gap-y-3 pb-5">
        <TitleTag
          id={`summary-${e.id}`}
          className={cn(page ? "text-h1" : "font-display text-[1.75rem] font-[360] leading-tight tracking-[-0.015em]", "text-ink")}
        >
          {estimateTitle(e.input)}
        </TitleTag>
        <PriceSourceLabel source={e.priceSource} className="mt-1.5" />
      </div>

      {/* Title block: the facts the estimate rests on. */}
      <dl className="grid grid-cols-2 border-y border-ink/20 sm:grid-cols-4">
        {facts.map((f, i) => (
          <div
            key={f.label}
            className={cn(
              "flex flex-col gap-0.5 py-3 pr-3",
              i % 2 === 1 && "border-l border-ink/15 pl-4",
              i >= 2 && "border-t border-ink/15 sm:border-t-0",
              i === 2 && "sm:border-l sm:pl-4",
            )}
          >
            <dt className="text-small text-muted">{f.label}</dt>
            <dd className="text-body font-medium text-ink">{f.value}</dd>
          </div>
        ))}
      </dl>

      <div className={cn("grid grid-cols-[minmax(0,1fr)] gap-6 pt-8", page && "lg:grid-cols-2 lg:gap-x-16")}>
        <div className="flex flex-col gap-6">
        <div className="flex flex-col gap-1">
          <p className="text-small text-muted">Найімовірніша сума ремонту</p>
          <p className="figure text-money text-ink">
            <AnimatedNumber value={e.budget} format="uah" from={page ? undefined : Math.round(e.budget * 0.6)} />
          </p>
        </div>

        <div className="flex max-w-xl flex-col gap-1.5">
          <p className="text-small text-ink">
            Діапазон: <span className="tabular font-medium">{formatUAHShort(e.low)}</span> –{" "}
            <span className="tabular font-medium">{formatUAHShort(e.high)}</span>
          </p>
          <RangeBar estimate={e} compact />
        </div>
        </div>

        {/* Budget vs reserve: the reserve is money on top, set aside — never part of the budget. */}
        <div className={cn("flex flex-col gap-3", page && "lg:justify-end lg:pb-1")}>
          <BudgetReserveBar estimate={e} />
          <dl className={cn("grid gap-x-8 gap-y-4", page ? "grid-cols-2 sm:grid-cols-3" : "grid-cols-2")}>
            <div>
              <dt className="flex items-center gap-2 text-small text-muted">
                <span aria-hidden className="size-2.5 bg-ink" />
                Бюджет
              </dt>
              <dd className="tabular mt-0.5 text-lead font-medium text-ink">{formatUAH(e.budget)}</dd>
            </div>
            <div>
              <dt className="flex items-center gap-2 text-small text-umber">
                <span aria-hidden className="hatch-umber size-3" />
                {page ? `Резерв ${reservePct}%` : `Резерв ${reservePct}%, понад бюджет`}
              </dt>
              <dd className="tabular mt-0.5 text-lead font-medium text-umber">+{" "}{formatUAH(e.reserve)}</dd>
            </div>
            {page && (
              <div>
                <dt className="text-small text-muted">Разом із резервом</dt>
                <dd className="tabular mt-0.5 text-lead font-medium text-ink">{formatUAH(e.totalWithReserve)}</dd>
              </div>
            )}
          </dl>

          {page && (
            <p className="max-w-[60ch] pt-2 text-small text-muted">
              Приблизно {formatUAH(e.perSquareMeter)} за 1 м². Резерв — гроші, які варто відкласти на роботи, що
              виявляться під час ремонту.
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
