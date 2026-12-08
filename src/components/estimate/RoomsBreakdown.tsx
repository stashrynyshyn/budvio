"use client";

import * as React from "react";
import * as AccordionPrimitive from "@radix-ui/react-accordion";
import { ChevronDown, RotateCcw } from "lucide-react";
import { PlanDrawing } from "./PlanDrawing";
import type { Estimate, EstimateItem, RegionId, WorkArea, WorkCost } from "@/lib/types";
import { WorkItems, type ItemField } from "./WorkItems";
import { WORK_LABELS, roomName } from "@/lib/options";
import { formatArea, formatPercent, formatUAH } from "@/lib/format";
import { Switch } from "@/components/common/Switch";
import { cn } from "@/lib/utils";

interface RoomsBreakdownProps {
  estimate: Estimate;
  /** Shown when there are no rooms, e.g. a button to specify them. */
  action?: React.ReactNode;
  /** Switch a work on or off. Omit to show the breakdown read-only. */
  onToggleWork?: (roomId: string, area: WorkArea, included: boolean) => void;
  /** Switch every work of a room back on. */
  onResetRoom?: (roomId: string) => void;
  /** Edit a quantity or unit price in the detailed estimate. */
  onEditItem?: (roomId: string, item: EstimateItem, field: ItemField, value: number | undefined) => void;
  /** Restore calculated values for one work. */
  onResetWork?: (roomId: string, area: WorkArea) => void;
}

/**
 * Block 3: rooms. Each room opens to show its works (floor, walls, ceiling,
 * electrical, plumbing) with their cost; each work can be switched off.
 */
export function RoomsBreakdown({ estimate: e, action, onToggleWork, onResetRoom, onEditItem, onResetWork }: RoomsBreakdownProps) {
  // The additional-costs line carries its percent as its quantity.
  const additionalPercent = (e.lines.find((l) => l.group === "additional")?.quantity ?? 6) / 100;
  const isSingle = e.input.propertyType === "room";
  const note =
    e.input.layoutMode === "typical" && !isSingle
      ? "Площі розподілено за типовим плануванням — це приблизно."
      : "За площами, які ви вказали.";
  const includedTotal = e.rooms.reduce((s, r) => s + r.works.filter((w) => w.included).length, 0);
  // A single room opens by default: there is nothing else to choose.
  const [open, setOpen] = React.useState<string[]>(isSingle && e.rooms[0] ? [e.rooms[0].room.id] : []);

  return (
    <section aria-labelledby="rooms-title" className="flex flex-col gap-5">
      <div>
        <h2 id="rooms-title" className="text-h2 text-ink">
          Приміщення
        </h2>
        {e.rooms.length > 0 ? (
          <p className="mt-2 text-body text-ink/75">
            Відкрийте приміщення, щоб побачити, з чого складається сума.
            {onToggleWork && " Вимкніть роботи, які не плануєте, — бюджет перерахується одразу."} {note}
          </p>
        ) : (
          <p className="mt-2 text-body text-ink/75">
            Кімнати не вказано, тому бюджет не розподілено за приміщеннями. Вкажіть їх — і зможете бачити й вимикати
            окремі роботи.
          </p>
        )}
      </div>

      {e.rooms.length > 1 && (
        <PlanDrawing
          rooms={e.rooms.filter((r) => r.works.some((w) => w.included)).map((r) => ({ room: r.room, amount: r.amount }))}
          label={`Схема приміщень із вартістю ремонту кожного: ${e.rooms.map((r) => `${roomName(r.room).toLowerCase()} ${formatUAH(r.amount)}`).join("; ")}.`}
          className="my-4 max-w-2xl"
        />
      )}

      {e.rooms.length === 0 ? (
        action && <div>{action}</div>
      ) : (
        <AccordionPrimitive.Root type="multiple" value={open} onValueChange={setOpen} className="flex flex-col">
          {e.rooms.map((r) => {
            const off = r.works.filter((w) => !w.included).length;
            const name = roomName(r.room);
            const panelId = `room-works-${r.room.id}`;
            return (
              <AccordionPrimitive.Item
                key={r.room.id}
                value={r.room.id}
                className="border-t border-ink/20 transition-colors last:border-b data-[state=open]:border-t-ink"
              >
                <AccordionPrimitive.Header asChild>
                  <h3>
                    <AccordionPrimitive.Trigger className="group flex w-full items-start gap-4 py-5 text-left transition-colors hover:bg-ink/[0.025] sm:items-center sm:py-6">
                      <span className="flex min-w-0 flex-1 flex-col gap-1">
                        <span className="break-words font-display text-[1.5rem] font-[360] leading-tight tracking-[-0.015em] text-ink">{name}</span>
                        <span className="tabular flex flex-wrap gap-x-4 text-small text-muted">
                          <span>{formatArea(r.room.area)}</span>
                          <span>{formatPercent(r.share)} бюджету</span>
                          {off > 0 && (
                            <span className="font-medium text-warning">
                              Вимкнено: {off} з {r.works.length}
                            </span>
                          )}
                        </span>
                      </span>
                      <span className="flex shrink-0 items-center gap-3">
                        <span className="figure text-right text-[1.375rem] text-ink">{formatUAH(r.amount)}</span>
                        <span aria-hidden className="relative ml-2 size-4 shrink-0 text-ink">
                          <span className="absolute inset-x-0 top-1/2 h-px -translate-y-1/2 bg-current" />
                          <span className="absolute inset-y-0 left-1/2 w-px -translate-x-1/2 bg-current transition-transform duration-300 ease-[var(--ease-out-soft)] group-data-[state=open]:rotate-90" />
                        </span>
                      </span>
                    </AccordionPrimitive.Trigger>
                  </h3>
                </AccordionPrimitive.Header>

                <AccordionPrimitive.Content id={panelId} className="mb-6 border border-ink/15 bg-surface">
                  <ul className="flex flex-col">
                    {r.works.map((w) => {
                      const meta = WORK_LABELS[w.area];
                      const hintId = `${panelId}-${w.area}-hint`;
                      const isLastOn = w.included && includedTotal === 1;
                      return (
                        <li
                          key={w.area}
                          className={cn("border-b border-border last:border-b-0", !w.included && "bg-surface-2/70")}
                        >
                          <div className="flex items-center gap-3 px-5 pt-3 sm:gap-4 sm:px-6">
                            <div className="min-w-0 flex-1">
                              <p className={cn("font-semibold", w.included ? "text-ink" : "text-ink/70")}>{meta.label}</p>
                              <p id={hintId} className="text-small text-ink/70">
                                {isLastOn ? "Остання увімкнена робота — її не можна вимкнути." : meta.hint}
                              </p>
                            </div>
                            <div className="tabular shrink-0 text-right">
                              {w.included ? (
                                <p className="font-semibold text-ink">{formatUAH(w.amount)}</p>
                              ) : (
                                <>
                                  <p className="font-semibold text-ink/60 line-through decoration-ink/40">{formatUAH(w.fullAmount)}</p>
                                  <p className="text-small font-medium text-ink/75">не враховано</p>
                                </>
                              )}
                            </div>
                            {onToggleWork && (
                              <Switch
                                checked={w.included}
                                onCheckedChange={(v) => onToggleWork(r.room.id, w.area, v)}
                                label={`${meta.label}, ${name}`}
                                describedBy={hintId}
                                disabled={isLastOn}
                              />
                            )}
                          </div>
                          <WorkDetails
                            work={w}
                            roomId={r.room.id}
                            roomName={name}
                            label={meta.label}
                            additionalPercent={additionalPercent}
                            region={e.input.region}
                            livePrices={e.livePrices}
                            onEditItem={onEditItem}
                            onResetWork={onResetWork}
                          />
                        </li>
                      );
                    })}
                  </ul>
                  <div className="flex flex-col gap-2 px-5 py-4 sm:flex-row sm:items-center sm:justify-between sm:px-6">
                    <p className="text-small text-ink/70">
                      Суми включають матеріали, роботу, демонтаж і додаткові витрати. Відкрийте «Кошторис робіт», щоб
                      побачити кількості й ціни.
                    </p>
                    {onResetRoom && off > 0 && (
                      <button
                        type="button"
                        onClick={() => onResetRoom(r.room.id)}
                        className="inline-flex min-h-12 shrink-0 items-center gap-2 self-start rounded-[var(--radius-control)] px-2 font-semibold text-ink underline underline-offset-4 hover:bg-accent-soft/60 sm:self-auto"
                      >
                        <RotateCcw aria-hidden className="size-4" />
                        Увімкнути всі роботи<span className="sr-only">: {name}</span>
                      </button>
                    )}
                  </div>
                </AccordionPrimitive.Content>
              </AccordionPrimitive.Item>
            );
          })}
        </AccordionPrimitive.Root>
      )}
    </section>
  );
}

/** "Кошторис робіт" disclosure under a work: the detailed, editable items. */
function WorkDetails({
  work,
  roomId,
  roomName,
  label,
  additionalPercent,
  region,
  livePrices,
  onEditItem,
  onResetWork,
}: {
  work: WorkCost;
  roomId: string;
  roomName: string;
  label: string;
  additionalPercent: number;
  region: RegionId;
  livePrices?: Estimate["livePrices"];
  onEditItem?: RoomsBreakdownProps["onEditItem"];
  onResetWork?: RoomsBreakdownProps["onResetWork"];
}) {
  const [open, setOpen] = React.useState(false);
  const panelId = `items-${roomId}-${work.area}`;
  const edited = work.items.filter((i) => i.edited).length;
  return (
    <div className="px-5 pb-3 sm:px-6">
      <button
        type="button"
        aria-expanded={open}
        aria-controls={panelId}
        onClick={() => setOpen((v) => !v)}
        className="group flex min-h-12 items-center gap-2 rounded-[var(--radius-control)] pr-2 text-left"
      >
        <ChevronDown aria-hidden className={cn("size-5 shrink-0 text-accent-strong transition-transform duration-200", open && "rotate-180")} />
        <span>
          <span className="font-semibold text-accent-strong group-hover:underline group-hover:underline-offset-4">Кошторис робіт</span>
          <span className="text-ink/70">
            , {work.items.length} {work.items.length === 1 ? "позиція" : work.items.length < 5 ? "позиції" : "позицій"}
            {edited > 0 && `, змінено ${edited}`}
          </span>
        </span>
        <span className="sr-only">: {label}, {roomName}</span>
      </button>
      {open && (
        <div id={panelId} className="mt-2">
          <WorkItems
            work={work}
            roomName={roomName}
            additionalPercent={additionalPercent}
            region={region}
            livePrices={livePrices}
            onEdit={onEditItem ? (item, field, value) => onEditItem(roomId, item, field, value) : undefined}
            onReset={onResetWork ? () => onResetWork(roomId, work.area) : undefined}
          />
        </div>
      )}
    </div>
  );
}
