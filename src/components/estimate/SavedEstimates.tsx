"use client";

import * as React from "react";
import Link from "next/link";
import { FileText, Trash2 } from "lucide-react";
import { sortedEstimates, useCalculatorStore, useHydrated } from "@/lib/store";
import { estimateTitle, formatDateTime, formatUAHShort } from "@/lib/format";
import { MATERIAL_LEVELS, REPAIR_TYPES, labelOf } from "@/lib/options";
import { EmptyState } from "@/components/common/EmptyState";
import { PrimaryButton } from "@/components/common/PrimaryButton";
import { PriceSourceLabel } from "@/components/common/PriceSourceLabel";
import { Button } from "@/components/ui/button";

/** All estimates saved in this browser, newest first, with delete-with-confirmation. */
export function SavedEstimates() {
  const hydrated = useHydrated();
  const estimates = useCalculatorStore((s) => s.estimates);
  const deleteEstimate = useCalculatorStore((s) => s.deleteEstimate);
  const [confirming, setConfirming] = React.useState<string | null>(null);
  const [announce, setAnnounce] = React.useState("");

  if (!hydrated) return <div aria-busy="true" className="h-64 rounded-[var(--radius-panel)] bg-surface-2" />;
  const list = sortedEstimates(estimates);

  if (list.length === 0) {
    return (
      <>
        <p role="status" className="sr-only">
          {announce}
        </p>
        <EmptyState
          icon={FileText}
          title="Тут поки порожньо"
          description="Після розрахунку він з'явиться тут. Розрахунки зберігаються лише в цьому браузері."
          action={<PrimaryButton href="/calculator">Розрахувати вартість</PrimaryButton>}
        />
      </>
    );
  }

  return (
    <>
      <p role="status" className="sr-only">
        {announce}
      </p>
      <ul className="flex flex-col border-t-2 border-ink">
        {list.map((e) => {
          const title = estimateTitle(e.input);
          const isConfirming = confirming === e.id;
          return (
            <li key={e.id} className="grid grid-cols-[minmax(0,1fr)] gap-4 border-b border-ink/20 py-6 md:grid-cols-[minmax(0,1fr)_auto] md:items-center md:gap-x-10">
              <div className="flex min-w-0 flex-col gap-1">
                <h2 className="font-sans text-h3 font-medium text-ink">
                  <Link href={`/estimate/${e.id}`} className="hover:underline hover:underline-offset-4">
                    {title}
                  </Link>
                </h2>
                <p className="flex flex-wrap gap-x-4 text-small text-muted">
                  <span>
                    {labelOf(REPAIR_TYPES, e.input.repairType)} ремонт, матеріали «
                    {labelOf(MATERIAL_LEVELS, e.input.materialLevel).toLowerCase()}»
                  </span>
                  <span>{formatDateTime(e.createdAt)}</span>
                </p>
                <p className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-2">
                  <span className="figure text-[1.75rem] leading-none text-ink">{formatUAHShort(e.budget)}</span>
                  <span className="tabular text-small text-muted">
                    від {formatUAHShort(e.low)} до {formatUAHShort(e.high)}
                  </span>
                  <PriceSourceLabel source={e.priceSource} />
                </p>
              </div>
              <div className="flex shrink-0 flex-wrap items-center gap-2">
                {isConfirming ? (
                  <>
                    <span className="text-body font-medium text-ink">Видалити назавжди?</span>
                    <Button
                      variant="danger"
                      className="border border-danger/40"
                      onClick={() => {
                        deleteEstimate(e.id);
                        setConfirming(null);
                        setAnnounce(`Розрахунок «${title}» видалено`);
                      }}
                    >
                      Так, видалити
                    </Button>
                    <Button variant="ghost" onClick={() => setConfirming(null)} autoFocus>
                      Скасувати
                    </Button>
                  </>
                ) : (
                  <>
                    <Button asChild variant="secondary">
                      <Link href={`/estimate/${e.id}`}>Відкрити</Link>
                    </Button>
                    <Button variant="ghost" aria-label={`Видалити: ${title}`} onClick={() => setConfirming(e.id)}>
                      <Trash2 aria-hidden strokeWidth={1.5} />
                      <span aria-hidden>Видалити</span>
                    </Button>
                  </>
                )}
              </div>
            </li>
          );
        })}
      </ul>
    </>
  );
}
