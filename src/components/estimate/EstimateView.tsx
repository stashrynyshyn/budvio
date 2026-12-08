"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { ArrowLeft, ListChecks, Plus, RotateCcw, SlidersHorizontal } from "lucide-react";
import type { CalculatorInput, Estimate, EstimateItem, WorkArea } from "@/lib/types";
import { useCalculatorStore } from "@/lib/store";
import {
  calculateEstimate,
  countEdited,
  livePricesNote,
  countExcluded,
  resetWorkOverrides,
  setItemOverride,
  toggleExclusion,
} from "@/lib/calculate";
import type { ItemField } from "./WorkItems";
import { formatDateTime, formatUAH } from "@/lib/format";
import { typicalLayout } from "@/lib/layouts";
import { EstimateSummary } from "./EstimateSummary";
import { BudgetBreakdown } from "./BudgetBreakdown";
import { RoomsBreakdown } from "./RoomsBreakdown";
import { SmartSavings } from "./SmartSavings";
import { Assumptions, ExcludedCosts, IncludedWorks } from "./ScopeNotes";
import { PriceSourceLabel } from "@/components/common/PriceSourceLabel";
import { Container } from "@/components/layout/Container";
import { Button } from "@/components/ui/button";

export function EstimateView({ estimate: saved, isSample = false }: { estimate: Estimate; isSample?: boolean }) {
  const router = useRouter();
  const loadDraft = useCalculatorStore((s) => s.loadDraft);
  const resetDraft = useCalculatorStore((s) => s.resetDraft);
  const saveEstimate = useCalculatorStore((s) => s.saveEstimate);
  // The sample is never stored: its switched-off works live only on this screen.
  const [sampleEdit, setSampleEdit] = React.useState<Estimate | null>(null);
  const e = isSample ? (sampleEdit ?? saved) : saved;
  const [announce, setAnnounce] = React.useState("");

  const excludedCount = countExcluded(e);
  const editedCount = countEdited(e);
  // Tips that actually changed the estimate (verified prices only).
  const tipCount = (e.savings ?? []).filter((t) => t.selected && t.status === "computed").length;
  // Budget with every work on, calculated values and no tips, to show what changed.
  const fullBudget = React.useMemo(() => {
    if (!excludedCount && !editedCount && !tipCount) return e.budget;
    try {
      const { exclusions: _x, itemOverrides: _o, savings: _s, ...plain } = e.input;
      void _x;
      void _o;
      void _s;
      return calculateEstimate(plain, e.id, undefined, new Date(e.createdAt)).budget;
    } catch {
      return e.budget;
    }
  }, [e, excludedCount, editedCount, tipCount]);

  /** Recalculates with changed exclusions or item edits, keeping the estimate's id and date. */
  const applyInput = (patch: Partial<Pick<CalculatorInput, "exclusions" | "itemOverrides" | "savings">>) => {
    try {
      const input: CalculatorInput = { ...e.input, ...patch };
      if (!input.exclusions || !Object.keys(input.exclusions).length) delete input.exclusions;
      if (!input.itemOverrides || !Object.keys(input.itemOverrides).length) delete input.itemOverrides;
      if (!input.savings?.length) delete input.savings;
      const next = calculateEstimate(input, e.id, undefined, new Date(e.createdAt));
      if (isSample) setSampleEdit(next);
      else saveEstimate(next);
      setAnnounce(`Бюджет перераховано: ${formatUAH(next.budget)}.`);
    } catch {
      setAnnounce("Не вдалося перерахувати: у кошторисі має залишитися хоча б одна робота з сумою більше нуля.");
    }
  };
  const applyExclusions = (exclusions: CalculatorInput["exclusions"]) => applyInput({ exclusions });
  const onEditItem = (roomId: string, item: EstimateItem, field: ItemField, value: number | undefined) =>
    applyInput({ itemOverrides: setItemOverride(e.input.itemOverrides, roomId, item, field, value) });
  const onResetWork = (roomId: string, area: WorkArea) =>
    applyInput({ itemOverrides: resetWorkOverrides(e.input.itemOverrides, roomId, area) });
  const onToggleWork = (roomId: string, area: WorkArea, included: boolean) =>
    applyExclusions(toggleExclusion(e.input.exclusions, roomId, area, included));
  const onToggleTip = (id: string, selected: boolean) => {
    const current = new Set(e.input.savings ?? []);
    if (selected) current.add(id);
    else current.delete(id);
    applyInput({ savings: [...current] });
  };
  const onResetRoom = (roomId: string) => {
    const next = { ...(e.input.exclusions ?? {}) };
    delete next[roomId];
    applyExclusions(next);
  };
  const basedOn = isSample ? undefined : e.id;
  const isRoom = e.input.propertyType === "room";

  const editParams = () => {
    loadDraft({ ...e.input, basedOn }, 1);
    router.push("/calculator");
  };
  const refineRooms = () => {
    const rooms = isRoom
      ? []
      : e.rooms.length
        ? e.rooms.map((r) => r.room)
        : typicalLayout(e.input.area, e.input.roomCount, e.input.propertyType, e.input.kitchenLayout);
    loadDraft({ ...e.input, layoutMode: isRoom ? e.input.layoutMode : "custom", rooms, basedOn }, 4);
    router.push("/calculator");
  };
  const startNew = () => {
    resetDraft();
    router.push("/calculator");
  };

  return (
    <Container className="flex flex-col gap-8 py-6 sm:gap-10 sm:py-10">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Link
          href={isSample ? "/" : "/estimates"}
          className="inline-flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] font-medium text-ink/80 hover:text-ink"
        >
          <ArrowLeft aria-hidden className="size-5" />
          {isSample ? "На головну" : "Мої розрахунки"}
        </Link>
        <p className="text-small text-ink/75">
          {isSample ? "Приклад розрахунку" : `Розраховано ${formatDateTime(e.createdAt)}`}
        </p>
      </div>

      {/* Block 1 */}
      <EstimateSummary estimate={e} />
      <PriceSourceLabel
        source={e.priceSource}
        coverage={e.priceCoverage}
        note={e.livePrices ? livePricesNote(e.input, e.livePrices, e.priceCoverage) : null}
        variant="full"
      />

      <div className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-[minmax(0,1fr)_340px] lg:gap-12">
        <div className="flex min-w-0 flex-col gap-14">
          {/* Block 2 */}
          <BudgetBreakdown estimate={e} />
          {/* Block 3 */}
          <div className="flex flex-col gap-4">
            <RoomsBreakdown
              estimate={e}
              onToggleWork={onToggleWork}
              onResetRoom={onResetRoom}
              onEditItem={onEditItem}
              onResetWork={onResetWork}
              action={
                <Button variant="secondary" size="lg" onClick={refineRooms}>
                  <ListChecks aria-hidden />
                  Вказати приміщення
                </Button>
              }
            />
            {e.rooms.length > 0 && (
              <BudgetNow
                estimate={e}
                fullBudget={fullBudget}
                excludedCount={excludedCount}
                editedCount={editedCount}
                tipCount={tipCount}
                isSample={isSample}
                onResetAll={() => applyInput({ exclusions: undefined, itemOverrides: undefined, savings: undefined })}
              />
            )}
            <p role="status" aria-live="polite" className="sr-only">
              {announce}
            </p>
          </div>
          <SmartSavings estimate={e} onToggleTip={onToggleTip} onClearTips={() => applyInput({ savings: undefined })} />
          {/* Block 4 */}
          <IncludedWorks estimate={e} />
          {/* Block 5 */}
          <ExcludedCosts />
          <Assumptions estimate={e} />
        </div>

        {/* Block 6 */}
        <aside aria-labelledby="actions-title" className="lg:sticky lg:top-24 lg:self-start">
          <div className="flex flex-col gap-4 border-t-2 border-ink pt-6">
            <h2 id="actions-title" className="font-sans text-h3 font-medium text-ink">
              Уточнити розрахунок
            </h2>
            <p className="text-body text-ink/75">
              {isSample
                ? "Це приклад. Змініть параметри — і отримаєте власний розрахунок."
                : "Зміни створять новий розрахунок. Цей залишиться в «Моїх розрахунках»."}
            </p>
            {!isRoom && (
              <Button size="lg" onClick={refineRooms} className="w-full">
                <ListChecks aria-hidden />
                Уточнити приміщення
              </Button>
            )}
            <Button variant={isRoom ? "primary" : "secondary"} size="lg" onClick={editParams} className="w-full">
              <SlidersHorizontal aria-hidden />
              Змінити параметри
            </Button>
            <Button variant="secondary" size="lg" onClick={startNew} className="w-full">
              <Plus aria-hidden />
              Новий розрахунок
            </Button>
          </div>
        </aside>
      </div>
    </Container>
  );
}

/** Current budget while switching works; sticks to the bottom while the rooms are on screen. */
function BudgetNow({
  estimate: e,
  fullBudget,
  excludedCount,
  editedCount,
  tipCount,
  isSample,
  onResetAll,
}: {
  estimate: Estimate;
  fullBudget: number;
  excludedCount: number;
  editedCount: number;
  tipCount: number;
  isSample: boolean;
  onResetAll: () => void;
}) {
  const diff = e.budget - fullBudget;
  const changes = [
    excludedCount > 0 ? `вимкнено робіт: ${excludedCount}` : "",
    editedCount > 0 ? `змінено позицій: ${editedCount}` : "",
    tipCount > 0 ? `враховано порад: ${tipCount}` : "",
  ].filter(Boolean);
  return (
    <div className="sticky bottom-3 z-10 flex items-center justify-between gap-3 rounded-[var(--radius-card)] bg-primary px-4 py-3 text-on-primary shadow-lift sm:px-6 sm:py-4">
      <div className="flex min-w-0 flex-col">
        <p className="text-small text-on-primary/80">
          {changes.length ? `Бюджет зараз. Змінено: ${changes.join(", ")}` : "Бюджет зараз, без змін"}
        </p>
        <p className="figure text-[1.625rem] leading-tight">
          {formatUAH(e.budget)}
          {diff !== 0 && (
            <span className="ml-2 inline-block text-body font-semibold text-accent-soft">
              {diff > 0 ? "+" : "−"}
              {"\u00a0"}
              {formatUAH(Math.abs(diff))}
            </span>
          )}
        </p>
        <p className="hidden text-small text-on-primary/80 sm:block">
          {isSample ? "У прикладі зміни не зберігаються." : "Зміни збережено в цьому розрахунку."}
        </p>
      </div>
      {(excludedCount > 0 || editedCount > 0 || tipCount > 0) && (
        <button
          type="button"
          onClick={onResetAll}
          className="inline-flex min-h-12 shrink-0 items-center justify-center gap-2 rounded-[var(--radius-control)] border border-on-primary/40 px-3 font-semibold text-on-primary hover:bg-on-primary/10 sm:px-4"
        >
          <RotateCcw aria-hidden className="size-4" />
          <span className="sm:hidden">Скинути</span>
          <span className="hidden sm:inline">Скинути всі зміни</span>
        </button>
      )}
    </div>
  );
}
