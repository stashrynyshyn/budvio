"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { BrickWall, Hammer, PaintRoller, Sparkles } from "lucide-react";
import { ChoiceCard, ChoiceCardGroup } from "@/components/common/ChoiceCard";
import { NumberField } from "@/components/common/NumberField";
import { CONDITIONS } from "@/lib/options";
import { AREA_LIMITS, step2Schema, type Step2Values } from "@/lib/validation";
import type { StepProps } from "./types";
import { CalculatorLayout, focusFirstError } from "../CalculatorLayout";

const ICONS = { shell: BrickWall, "needs-full": Hammer, "needs-cosmetic": PaintRoller, good: Sparkles } as const;

export function StepArea({ draft, onNext, onBack, onStepClick, notice }: StepProps<Step2Values>) {
  const type = draft.propertyType ?? "apartment";
  const { min, max } = AREA_LIMITS[type];
  const isRoom = type === "room";
  const { control, handleSubmit, getValues } = useForm<Step2Values>({
    shouldFocusError: false,
    resolver: zodResolver(step2Schema(type)),
    defaultValues: { area: draft.area, condition: draft.condition },
  });

  return (
    <CalculatorLayout
      step={2}
      title={isRoom ? "Площа і стан кімнати" : "Площа і стан житла"}
      description="Достатньо приблизної площі — точність до квадратного метра не потрібна."
      onBack={() => onBack?.(getValues())}
      onStepClick={onStepClick}
      onSubmit={handleSubmit(onNext, focusFirstError)}
      notice={notice}
    >
      <Controller
        control={control}
        name="area"
        render={({ field, fieldState }) => (
          <NumberField
            id="area"
            ref={field.ref}
            label={isRoom ? "Площа кімнати" : "Загальна площа"}
            hint={isRoom ? "Наприклад, 6 для ванної або 14 для спальні." : "Як у документах на житло. Наприклад, 54 або 54,5."}
            suffix="м²"
            value={field.value}
            onChange={field.onChange}
            onBlur={field.onBlur}
            error={fieldState.error?.message}
            step={1}
            min={min}
            max={max}
            withSteppers
            className="sm:max-w-md"
          />
        )}
      />

      <Controller
        control={control}
        name="condition"
        render={({ field, fieldState }) => (
          <ChoiceCardGroup
            name={field.name}
            legend={isRoom ? "У якому стані кімната зараз?" : "У якому стані житло зараз?"}
            value={field.value}
            onValueChange={field.onChange}
            error={fieldState.error?.message}
            columns={2}
          >
            {CONDITIONS.map((o) => (
              <ChoiceCard key={o.value} value={o.value} label={o.label} hint={o.hint} icon={ICONS[o.value]} />
            ))}
          </ChoiceCardGroup>
        )}
      />
    </CalculatorLayout>
  );
}
