"use client";

import { Controller, useForm } from "react-hook-form";
import { zodResolver } from "@hookform/resolvers/zod";
import { Building2, ChevronDown, DoorOpen, Home } from "lucide-react";
import { ChoiceCard, ChoiceCardGroup } from "@/components/common/ChoiceCard";
import { Label } from "@/components/ui/label";
import { PROPERTY_TYPES, REGIONS } from "@/lib/options";
import { step1Schema, type Step1Values } from "@/lib/validation";
import type { StepProps } from "./types";
import { CalculatorLayout, focusFirstError } from "../CalculatorLayout";

const ICONS = { apartment: Building2, house: Home, room: DoorOpen } as const;

export function StepProperty({ draft, onNext, onStepClick, notice }: StepProps<Step1Values>) {
  const { control, register, handleSubmit } = useForm<Step1Values>({
    shouldFocusError: false,
    resolver: zodResolver(step1Schema),
    defaultValues: { propertyType: draft.propertyType, region: draft.region ?? "unspecified" },
  });

  return (
    <CalculatorLayout
      step={1}
      title="Що ремонтуємо?"
      description="Оберіть один варіант. Далі запитаємо про площу та стан."
      onStepClick={onStepClick}
      onSubmit={handleSubmit(onNext, focusFirstError)}
      notice={notice}
    >
      <Controller
        control={control}
        name="propertyType"
        render={({ field, fieldState }) => (
          <ChoiceCardGroup
            name={field.name}
            legend="Тип об'єкта"
            value={field.value}
            onValueChange={field.onChange}
            error={fieldState.error?.message}
            columns={3}
          >
            {PROPERTY_TYPES.map((o) => (
              <ChoiceCard key={o.value} value={o.value} label={o.label} hint={o.hint} icon={ICONS[o.value]} layout="tile" />
            ))}
          </ChoiceCardGroup>
        )}
      />

      <div className="flex flex-col gap-2">
        <Label htmlFor="region" className="text-lead font-medium">
          Регіон <span className="font-sans text-body font-normal text-ink/70">— необовʼязково</span>
        </Label>
        <p id="region-hint" className="text-body text-ink/75">
          Ціни на роботи в різних містах відрізняються. Можна не вказувати.
        </p>
        <div className="relative sm:max-w-md">
          <select
            id="region"
            {...register("region")}
            aria-describedby="region-hint"
            className="h-14 w-full appearance-none rounded-[var(--radius-control)] border border-ink/35 bg-surface px-4 pr-12 text-ink transition-colors hover:border-ink/60 focus:border-ink focus:shadow-[inset_0_0_0_1px_var(--color-ink)]"
          >
            {REGIONS.map((r) => (
              <option key={r.value} value={r.value}>
                {r.label}
              </option>
            ))}
          </select>
          <ChevronDown aria-hidden className="pointer-events-none absolute right-4 top-1/2 size-6 -translate-y-1/2 text-ink" />
        </div>
      </div>
    </CalculatorLayout>
  );
}
