"use client";

import * as React from "react";
import { Controller, useFieldArray, useForm, useWatch } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import * as RadioGroup from "@radix-ui/react-radio-group";
import { AlertTriangle, CheckCircle2, DoorOpen, LayoutGrid, Pencil, Plus, SkipForward, UtensilsCrossed } from "lucide-react";
import { ChoiceCard, ChoiceCardGroup } from "@/components/common/ChoiceCard";
import { Button } from "@/components/ui/button";
import { formatArea } from "@/lib/format";
import { applyKitchenLayout, maxRoomCount, newRoomId, typicalLayout } from "@/lib/layouts";
import { KITCHEN_LAYOUTS, roomName } from "@/lib/options";
import { PlanDrawing } from "@/components/estimate/PlanDrawing";
import { step4Schema, type Step4Values } from "@/lib/validation";
import type { KitchenLayout, Room } from "@/lib/types";
import { cn } from "@/lib/utils";
import type { StepProps } from "./types";
import { CalculatorLayout, focusFirstError } from "../CalculatorLayout";
import { RoomCard } from "../RoomCard";

const MODES = [
  { value: "typical", label: "Типове планування", hint: "Площу між кімнатами розподілимо самі. Підходить, якщо не знаєте розмірів.", icon: LayoutGrid },
  { value: "custom", label: "Вкажу кімнати сам", hint: "Додайте, перейменуйте чи видаліть кімнати й вкажіть площі.", icon: Pencil },
  { value: "skip", label: "Пропустити", hint: "Порахуємо за загальною площею, без розподілу на кімнати.", icon: SkipForward },
] as const;

const ROOM_COUNTS = [1, 2, 3, 4] as const;
const LAYOUT_ICONS = { combined: UtensilsCrossed, separate: DoorOpen } as const;
const countLabel = (n: number) => (n === 4 ? "4 і більше" : `${n} ${n === 1 ? "кімната" : "кімнати"}`);

interface StepRoomsProps extends StepProps<Step4Values> {
  submitting?: boolean;
}

export function StepRooms({ draft, onNext, onBack, onStepClick, submitting, notice }: StepRoomsProps) {
  const area = draft.area ?? 50;
  const propertyType = draft.propertyType ?? "apartment";
  const maxRooms = maxRoomCount(area);

  const { control, handleSubmit, getValues, setValue, formState } = useForm<Step4Values>({
    shouldFocusError: false,
    resolver: zodResolver(step4Schema),
    defaultValues: {
      layoutMode: draft.layoutMode ?? "typical",
      roomCount: Math.min(draft.roomCount ?? 2, maxRooms),
      kitchenLayout: draft.kitchenLayout ?? "separate",
      rooms: draft.layoutMode === "custom" ? (draft.rooms ?? []) : [],
    },
  });
  const { fields, append, remove, replace } = useFieldArray({ control, name: "rooms", keyName: "_key" });
  const mode = useWatch({ control, name: "layoutMode" });
  const roomCount = useWatch({ control, name: "roomCount" });
  const rooms = useWatch({ control, name: "rooms" });
  const kitchenLayout = useWatch({ control, name: "kitchenLayout" });

  const typical = React.useMemo(
    () => typicalLayout(area, roomCount, propertyType, kitchenLayout),
    [area, roomCount, propertyType, kitchenLayout],
  );

  /** Combined: one «Кухня-вітальня» instead of a kitchen and a living room; separate: split it back. */
  const changeKitchenLayout = (next: KitchenLayout) => {
    setValue("kitchenLayout", next);
    if (getValues("layoutMode") === "custom") replace(applyKitchenLayout(getValues("rooms"), next));
  };

  const switchToCustom = (prefill: Room[]) => {
    setValue("layoutMode", "custom");
    if (fields.length === 0) replace(prefill.map((r) => ({ ...r, id: newRoomId() })));
  };

  const submit = handleSubmit((values) => {
    if (values.layoutMode === "typical") onNext({ ...values, rooms: typical });
    else if (values.layoutMode === "skip") onNext({ ...values, rooms: [] });
    else onNext(values);
  }, focusFirstError);

  const roomsError = formState.errors.rooms?.message ?? formState.errors.rooms?.root?.message;

  return (
    <CalculatorLayout
      step={4}
      title="Які приміщення ремонтуємо?"
      description="Кухня й санвузол коштують дорожче за кімнати, тому це трохи уточнює суму. Крок можна пропустити."
      onBack={() => onBack?.(getValues())}
      onStepClick={onStepClick}
      onSubmit={submit}
      submitLabel="Отримати розрахунок"
      submitLabelShort="Розрахувати"
      submitting={submitting}
      notice={notice}
    >
      <Controller
        control={control}
        name="layoutMode"
        render={({ field }) => (
          <ChoiceCardGroup
            name={field.name}
            legend="Як вказати приміщення?"
            value={field.value}
            onValueChange={(v) => {
              if (v === "custom") switchToCustom(typical);
              else field.onChange(v);
            }}
            columns={3}
          >
            {MODES.map((m) => (
              <ChoiceCard key={m.value} value={m.value} label={m.label} hint={m.hint} icon={m.icon} layout="tile" />
            ))}
          </ChoiceCardGroup>
        )}
      />

      {mode !== "skip" && (
        <Controller
          control={control}
          name="kitchenLayout"
          render={({ field }) => (
            <ChoiceCardGroup
              name={field.name}
              legend="Яке у вас планування?"
              description="Кухню-вітальню рахуємо одним приміщенням: підлогу, стіни й стелю — один раз, а кухонні роботи — для кухонної зони."
              value={field.value}
              onValueChange={(v) => changeKitchenLayout(v as KitchenLayout)}
              columns={2}
              size="md"
            >
              {KITCHEN_LAYOUTS.map((o) => (
                <ChoiceCard key={o.value} value={o.value} label={o.label} hint={o.hint} icon={LAYOUT_ICONS[o.value]} />
              ))}
            </ChoiceCardGroup>
          )}
        />
      )}

      {mode === "typical" && (
        <div className="flex flex-col gap-6">
          <Controller
            control={control}
            name="roomCount"
            render={({ field }) => (
              <div role="group" aria-labelledby="room-count-label" className="flex flex-col gap-3">
                <p id="room-count-label" className="text-lead font-medium text-ink">
                  Скільки житлових кімнат?
                </p>
                <RadioGroup.Root
                  value={String(field.value)}
                  onValueChange={(v) => field.onChange(Number(v))}
                  aria-labelledby="room-count-label"
                  orientation="horizontal"
                  className="flex flex-wrap gap-3"
                >
                  {ROOM_COUNTS.map((n) => (
                    <RadioGroup.Item
                      key={n}
                      value={String(n)}
                      disabled={n > maxRooms}
                      aria-label={countLabel(n)}
                      className="tabular grid h-14 min-w-16 place-items-center rounded-[var(--radius-control)] border-2 border-border-strong bg-surface px-5 text-lead font-semibold text-ink transition-colors hover:border-accent data-[state=checked]:border-primary data-[state=checked]:bg-primary data-[state=checked]:text-on-primary disabled:cursor-not-allowed disabled:border-dashed disabled:text-ink/40"
                    >
                      {n === 4 ? "4+" : n}
                    </RadioGroup.Item>
                  ))}
                </RadioGroup.Root>
                {maxRooms < 4 && (
                  <p className="text-small text-ink/75">
                    Для {formatArea(area)} — не більше: {countLabel(maxRooms)}.
                  </p>
                )}
              </div>
            )}
          />

          <section aria-labelledby="typical-title" className="flex flex-col gap-5 border-t border-ink/20 pt-6">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h2 id="typical-title" className="font-sans text-lead font-medium text-ink">
                  Так ми розподілимо {formatArea(area)}
                </h2>
                <p className="text-small text-muted">Приблизно, за типовими пропорціями — не за вашим планом.</p>
              </div>
              <Button variant="secondary" onClick={() => switchToCustom(typical)}>
                <Pencil aria-hidden />
                Змінити
              </Button>
            </div>
            <PlanDrawing
              rooms={typical.map((r) => ({ room: r }))}
              label={`Схема типового планування: ${typical.map((r) => `${roomName(r).toLowerCase()} ${formatArea(r.area)}`).join(", ")}.`}
              className="max-w-xl"
            />
            <ul className="grid gap-x-8 sm:grid-cols-2">
              {typical.map((r) => (
                <li key={r.id} className="flex items-baseline justify-between gap-4 border-t border-ink/15 py-2.5 text-body">
                  <span className="text-ink">{roomName(r)}</span>
                  <span className="tabular text-muted">{formatArea(r.area)}</span>
                </li>
              ))}
            </ul>
          </section>
        </div>
      )}

      {mode === "custom" && (
        <section aria-labelledby="custom-title" className="flex flex-col gap-4">
          <h2 id="custom-title" className="font-sans text-lead font-medium text-ink">
            Ваші приміщення
          </h2>
          {fields.length === 0 && (
            <p className="out-of-scope p-5 text-body text-muted">
              Поки що немає жодного приміщення. Додайте перше.
            </p>
          )}
          <ul className="flex flex-col gap-3">
            {fields.map((f, i) => (
              <li key={f._key}>
                <RoomCard
                  mode="edit"
                  room={rooms?.[i] ?? f}
                  index={i}
                  onChange={(r) => {
                    // setValue keeps the row mounted, so the input keeps focus while typing.
                    const opts = { shouldDirty: true, shouldValidate: formState.isSubmitted };
                    setValue(`rooms.${i}.kind`, r.kind, opts);
                    setValue(`rooms.${i}.name`, r.name, opts);
                    setValue(`rooms.${i}.area`, r.area, opts);
                  }}
                  onRemove={() => remove(i)}
                  areaError={formState.errors.rooms?.[i]?.area?.message}
                  nameError={formState.errors.rooms?.[i]?.name?.message}
                />
              </li>
            ))}
          </ul>
          <Button
            variant="secondary"
            size="lg"
            className="w-full sm:w-fit"
            onClick={() => append({ id: newRoomId(), kind: "bedroom", area: 12 })}
          >
            <Plus aria-hidden />
            Додати приміщення
          </Button>
          <AreaSummary rooms={rooms ?? []} total={area} />
          {roomsError && (
            <p role="alert" data-form-error tabIndex={-1} className="border-l-2 border-danger py-1 pl-3 text-body font-medium text-danger">
              {roomsError}
            </p>
          )}
        </section>
      )}

      {mode === "skip" && (
        <p className="rounded-[var(--radius-card)] bg-surface-2 p-5 text-body text-ink">
          Порахуємо всю площу {formatArea(area)} із середньою складністю приміщень. Кімнати можна вказати пізніше на сторінці
          результату.
        </p>
      )}
    </CalculatorLayout>
  );
}

/** Live total of room areas against the total area, with a plain-words warning. */
function AreaSummary({ rooms, total }: { rooms: Room[]; total: number }) {
  const sum = Math.round(rooms.reduce((s, r) => s + (Number.isFinite(r.area) ? r.area : 0), 0) * 10) / 10;
  const diff = Math.round((sum - total) * 10) / 10;
  const off = Math.abs(diff) > Math.max(1, total * 0.1);
  return (
    <div
      aria-live="polite"
      className={cn("flex gap-3 rounded-[var(--radius-card)] border p-4", off ? "border-warning/40 bg-warning-soft" : "border-border bg-surface")}
    >
      {off ? (
        <AlertTriangle aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
      ) : (
        <CheckCircle2 aria-hidden className="mt-0.5 size-5 shrink-0 text-accent-strong" />
      )}
      <div className="flex flex-col gap-1">
        <p className="tabular font-semibold text-ink">
          Разом {formatArea(sum)} із {formatArea(total)}
        </p>
        {off && (
          <p className="text-body text-ink">
            {diff < 0
              ? `Це на ${formatArea(-diff)} менше за загальну площу. Порахуємо тільки вказані приміщення — так можна, якщо ремонтуєте не все.`
              : `Це на ${formatArea(diff)} більше за загальну площу. Перевірте площі — розрахунок буде для суми кімнат.`}
          </p>
        )}
      </div>
    </div>
  );
}
