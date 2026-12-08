"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Baby, Bath, Bed, CookingPot, DoorOpen, Sofa, UtensilsCrossed, type LucideIcon } from "lucide-react";
import { ChoiceCard, ChoiceCardGroup } from "@/components/common/ChoiceCard";
import { ROOM_KINDS, SINGLE_ROOM_KINDS, labelOf } from "@/lib/options";
import { singleRoomSchema, type SingleRoomValues } from "@/lib/validation";
import type { RoomKind } from "@/lib/types";
import type { StepProps } from "./types";
import { CalculatorLayout, focusFirstError } from "../CalculatorLayout";

const ICONS: Partial<Record<RoomKind, LucideIcon>> = {
  kitchen: CookingPot,
  "kitchen-living": UtensilsCrossed,
  bathroom: Bath,
  bedroom: Bed,
  living: Sofa,
  kids: Baby,
  hallway: DoorOpen,
};
const HINTS: Partial<Record<RoomKind, string>> = {
  kitchen: "Плитка, фартух, підключення мийки",
  "kitchen-living": "Один простір: кухонна зона й вітальня",
  bathroom: "Гідроізоляція, плитка, сантехніка",
  bedroom: "Стіни, підлога, стеля, розетки",
  living: "Стіни, підлога, стеля, освітлення",
  kids: "Стіни, підлога, стеля, розетки",
  hallway: "Стіни, підлога, освітлення",
};

/** Step 4 for a single room: which room it is. */
export function StepSingleRoom({ draft, onNext, onBack, onStepClick, submitting, notice }: StepProps<SingleRoomValues> & { submitting?: boolean }) {
  const { control, handleSubmit, getValues } = useForm<SingleRoomValues>({
    shouldFocusError: false,
    resolver: zodResolver(singleRoomSchema),
    defaultValues: { roomKind: draft.roomKind },
  });

  return (
    <CalculatorLayout
      step={4}
      title="Яке це приміщення?"
      description="Ванна чи кухня коштують дорожче за спальню того ж розміру."
      onBack={() => onBack?.(getValues())}
      onStepClick={onStepClick}
      onSubmit={handleSubmit(onNext, focusFirstError)}
      submitLabel="Отримати розрахунок"
      submitLabelShort="Розрахувати"
      submitting={submitting}
      notice={notice}
    >
      <Controller
        control={control}
        name="roomKind"
        render={({ field, fieldState }) => (
          <ChoiceCardGroup
            name={field.name}
            legend="Приміщення"
            value={field.value}
            onValueChange={field.onChange}
            error={fieldState.error?.message}
            columns={2}
          >
            {SINGLE_ROOM_KINDS.map((k) => (
              <ChoiceCard key={k} value={k} label={labelOf(ROOM_KINDS, k)} hint={HINTS[k]} icon={ICONS[k]} />
            ))}
          </ChoiceCardGroup>
        )}
      />
    </CalculatorLayout>
  );
}
