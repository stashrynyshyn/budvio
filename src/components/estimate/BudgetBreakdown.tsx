import type { Estimate } from "@/lib/types";
import { GROUP_LABELS } from "@/lib/options";
import { groupColors } from "@/lib/design-tokens";
import { formatPercent, formatUAH } from "@/lib/format";
import { cn } from "@/lib/utils";
import { StackedBar } from "./StackedBar";

interface BudgetBreakdownProps {
  estimate: Estimate;
  showHints?: boolean;
  headingLevel?: "h2" | "h3";
  className?: string;
}

/**
 * Block 2: budget structure. One bar for proportions, a ledger for the
 * figures. Groups sum exactly to the budget; the reserve sits below the
 * total, hatched, clearly outside it.
 */
export function BudgetBreakdown({ estimate: e, showHints = true, headingLevel = "h2", className }: BudgetBreakdownProps) {
  const H = headingLevel;
  const reservePct = Math.round(e.reservePercent * 100);
  return (
    <section aria-labelledby={`breakdown-${e.id}`} className={cn("flex flex-col gap-6", className)}>
      <div className="flex flex-col gap-2">
        <H
          id={`breakdown-${e.id}`}
          className={cn(H === "h2" ? "text-h2" : "font-display text-[1.75rem] font-[360] leading-tight tracking-[-0.015em]", "text-ink")}
        >
          Структура бюджету
        </H>
        <p className="max-w-[52ch] text-body text-muted">На що підуть гроші. Суми статей дорівнюють бюджету.</p>
      </div>

      <StackedBar parts={e.groups.map((g) => ({ key: g.group, share: g.share, color: groupColors[g.group] }))} />

      <table className="w-full border-collapse text-left">
        <caption className="sr-only">Статті бюджету</caption>
        <thead className="sr-only">
          <tr>
            <th scope="col">Стаття</th>
            <th scope="col">Сума</th>
            <th scope="col">Частка</th>
          </tr>
        </thead>
        <tbody>
          {e.groups.map((g) => {
            const meta = GROUP_LABELS[g.group];
            return (
              <tr key={g.group} className="border-t border-ink/15 align-baseline">
                <th scope="row" className="py-3.5 pr-4 font-normal">
                  <span className="flex items-baseline gap-3">
                    <span aria-hidden className="size-2.5 shrink-0 translate-y-[-1px]" style={{ background: groupColors[g.group] }} />
                    <span className="flex flex-col">
                      <span className="font-medium text-ink">{meta.label}</span>
                      {showHints && <span className="text-small text-muted">{meta.hint}</span>}
                    </span>
                  </span>
                </th>
                <td className="tabular whitespace-nowrap py-3.5 text-right font-medium text-ink">{formatUAH(g.amount)}</td>
                <td className="tabular w-16 whitespace-nowrap py-3.5 pl-3 text-right text-small text-muted">{formatPercent(g.share)}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot>
          <tr className="border-t-2 border-ink align-baseline">
            <th scope="row" className="pb-3 pt-4 pr-4 text-left font-semibold text-ink">
              Попередній бюджет
            </th>
            <td colSpan={2} className="figure whitespace-nowrap pb-3 pt-4 text-right text-[1.75rem] leading-none text-ink">
              {formatUAH(e.budget)}
            </td>
          </tr>
          <tr className="align-baseline">
            <th scope="row" className="py-3 pr-4 text-left font-normal">
              <span className="flex items-baseline gap-3">
                <span aria-hidden className="hatch-umber size-3 shrink-0" />
                <span className="flex flex-col">
                  <span className="font-medium text-umber">Резерв {reservePct}%</span>
                  <span className="text-small text-muted">не входить у бюджет, відкладіть окремо</span>
                </span>
              </span>
            </th>
            <td colSpan={2} className="tabular whitespace-nowrap py-3 text-right font-medium text-umber">
              +{" "}{formatUAH(e.reserve)}
            </td>
          </tr>
          <tr className="border-t border-ink/15 align-baseline">
            <th scope="row" className="py-3 pr-4 text-left font-medium text-ink">
              Разом із резервом
            </th>
            <td colSpan={2} className="tabular whitespace-nowrap py-3 text-right font-semibold text-ink">
              {formatUAH(e.totalWithReserve)}
            </td>
          </tr>
        </tfoot>
      </table>
    </section>
  );
}
