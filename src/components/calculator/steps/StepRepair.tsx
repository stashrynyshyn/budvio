"use client";

import * as React from "react";
import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Gem, Layers, PaintBucket, Scale, Wallet, Wrench } from "lucide-react";
import { ChoiceCard, ChoiceCardGroup } from "@/components/common/ChoiceCard";
import { MATERIAL_LEVELS, REPAIR_TYPES } from "@/lib/options";
import { isRepairAllowed, step3Schema, type Step3Values } from "@/lib/validation";
import type { StepProps } from "./types";
import { CalculatorLayout, focusFirstError } from "../CalculatorLayout";

const REPAIR_ICONS = { cosmetic: PaintBucket, capital: Wrench, full: Layers } as const;
const MATERIAL_ICONS = { economy: Wallet, standard: Scale, premium: Gem } as const;

export function StepRepair({ draft, onNext, onBack, onStepClick, notice }: StepProps<Step3Values>) {
  const condition = draft.condition;
  // A cosmetic repair saved earlier may no longer fit if the condition changed to "bare walls".
  const savedRepair = draft.repairType && isRepairAllowed(draft.repairType, condition) ? draft.repairType : undefined;
  const { control, handleSubmit, getValues } = useForm<Step3Values>({
    shouldFocusError: false,
    resolver: zodResolver(step3Schema(condition)),
    defaultValues: { repairType: savedRepair, materialLevel: draft.materialLevel },
  });

  return (
    <CalculatorLayout
      step={3}
      title="Який ремонт і матеріали?"
      description="Ці два вибори найбільше впливають на суму."
      onBack={() => onBack?.(getValues())}
      onStepClick={onStepClick}
      onSubmit={handleSubmit(onNext, focusFirstError)}
      notice={notice}
    >
      <Controller
        control={control}
        name="repairType"
        render={({ field, fieldState }) => (
          <ChoiceCardGroup
            name={field.name}
            legend="Тип ремонту"
            value={field.value}
            onValueChange={field.onChange}
            error={fieldState.error?.message}
            columns={3}
          >
            {REPAIR_TYPES.map((o) => (
              <ChoiceCard
                key={o.value}
                value={o.value}
                label={o.label}
                hint={o.hint}
                icon={REPAIR_ICONS[o.value]}
                layout="tile"
                disabled={!isRepairAllowed(o.value, condition)}
                disabledReason="Недоступно: у житлі без ремонту нема чого освіжати. Потрібен капітальний або з нуля."
              />
            ))}
          </ChoiceCardGroup>
        )}
      />
      <Controller
        control={control}
        name="materialLevel"
        render={({ field, fieldState }) => (
          <ChoiceCardGroup
            name={field.name}
            legend="Матеріали"
            value={field.value}
            onValueChange={field.onChange}
            error={fieldState.error?.message}
            columns={3}
          >
            {MATERIAL_LEVELS.map((o) => (
              <ChoiceCard key={o.value} value={o.value} label={o.label} hint={o.hint} icon={MATERIAL_ICONS[o.value]} layout="tile" />
            ))}
          </ChoiceCardGroup>
        )}
      />
    </CalculatorLayout>
  );
}
