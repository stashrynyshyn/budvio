"use client";

import { ChevronDown, Trash2 } from "lucide-react";
import { NumberField } from "@/components/common/NumberField";
import { Label } from "@/components/ui/label";
import { Button } from "@/components/ui/button";
import { ROOM_KINDS, roomName } from "@/lib/options";
import { formatArea } from "@/lib/format";
import { ROOM_AREA_MAX, ROOM_AREA_MIN } from "@/lib/validation";
import type { Room, RoomKind } from "@/lib/types";
import { cn } from "@/lib/utils";

type RoomCardProps =
  | {
      mode: "edit";
      room: Room;
      index: number;
      onChange: (room: Room) => void;
      onRemove: () => void;
      areaError?: string;
      nameError?: string;
    }
  | { mode: "view"; room: Room };

/** One room: editable in the calculator, read-only in the typical-layout preview. */
export function RoomCard(props: RoomCardProps) {
  const { room } = props;
  if (props.mode === "view") {
    return (
      <div className="flex items-center justify-between gap-4 rounded-[var(--radius-control)] border border-border bg-surface px-4 py-3">
        <p className="font-semibold text-ink">{roomName(room)}</p>
        <p className="tabular text-body text-ink/80">{formatArea(room.area)}</p>
      </div>
    );
  }

  const { index, onChange, onRemove, areaError, nameError } = props;
  const base = `room-${room.id}`;
  return (
    <fieldset
      className={cn(
        "flex flex-col gap-4 rounded-[var(--radius-card)] border bg-background/70 p-4 sm:p-5",
        areaError || nameError ? "border-danger/50" : "border-border",
      )}
    >
      <legend className="sr-only">
        Приміщення {index + 1}: {roomName(room)}
      </legend>
      <div className="flex items-center justify-between gap-3">
        <p aria-hidden className="text-lead font-medium text-ink">
          {roomName(room)}
        </p>
        <Button variant="danger" size="md" onClick={onRemove} className="-mr-2 px-3">
          <Trash2 aria-hidden />
          Видалити<span className="sr-only">: {roomName(room)}</span>
        </Button>
      </div>
      <div className="grid gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${base}-kind`}>Тип приміщення</Label>
          <div className="relative">
            <select
              id={`${base}-kind`}
              value={room.kind}
              onChange={(e) => onChange({ ...room, kind: e.target.value as RoomKind })}
              className="h-12 w-full appearance-none rounded-[var(--radius-control)] border border-ink/35 bg-surface px-3 pr-10 text-ink focus:border-ink focus:shadow-[inset_0_0_0_1px_var(--color-ink)]"
            >
              {ROOM_KINDS.map((k) => (
                <option key={k.value} value={k.value}>
                  {k.label}
                </option>
              ))}
            </select>
            <ChevronDown aria-hidden className="pointer-events-none absolute right-3 top-1/2 size-5 -translate-y-1/2 text-ink" />
          </div>
        </div>
        <div className="flex flex-col gap-2">
          <Label htmlFor={`${base}-name`}>
            Назва <span className="font-normal text-ink/70">— за бажанням</span>
          </Label>
          <input
            id={`${base}-name`}
            type="text"
            value={room.name ?? ""}
            maxLength={40}
            placeholder="Наприклад, Кабінет"
            autoComplete="off"
            onChange={(e) => onChange({ ...room, name: e.target.value || undefined })}
            aria-invalid={nameError ? true : undefined}
            className="h-12 w-full rounded-[var(--radius-control)] border-2 border-border-strong bg-surface px-3 text-ink placeholder:text-ink/45 focus:border-accent-strong"
          />
        </div>
      </div>
      <NumberField
        id={`${base}-area`}
        label="Площа"
        suffix="м²"
        size="md"
        value={room.area}
        onChange={(v) => onChange({ ...room, area: v as number })}
        error={areaError}
        min={ROOM_AREA_MIN}
        max={ROOM_AREA_MAX}
        withSteppers
        hint={room.kind === "kitchen-living" ? "Загальна площа кухні й вітальні разом" : undefined}
        className="sm:max-w-xs"
      />
    </fieldset>
  );
}
