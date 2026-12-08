import type { ReactNode } from "react";
import type { Draft } from "@/lib/store";

export interface StepProps<V = Record<string, unknown>> {
  draft: Draft;
  /** Saves the step's values and moves forward. */
  onNext: (values: V) => void;
  /** Saves the step's values (without validation) and moves back. */
  onBack?: (values: Partial<V>) => void;
  onStepClick?: (step: number) => void;
  /** Optional banner shown above the form (restored answers, editing a saved estimate). */
  notice?: ReactNode;
}
