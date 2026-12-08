"use client";

import * as React from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { History, PencilLine, RotateCcw } from "lucide-react";
import { calculateEstimate } from "@/lib/calculate";
import { draftToInput, newEstimateId, useCalculatorStore, useHydrated, type Draft } from "@/lib/store";
import { estimateTitle, formatDate } from "@/lib/format";
import { ErrorState } from "@/components/common/ErrorState";
import { Button } from "@/components/ui/button";
import { StepProperty } from "./steps/StepProperty";
import { StepArea } from "./steps/StepArea";
import { StepRepair } from "./steps/StepRepair";
import { StepRooms } from "./steps/StepRooms";
import { StepSingleRoom } from "./steps/StepSingleRoom";

/** Which step the user may see: never past the first unanswered one. */
function firstIncompleteStep(d: Draft): number {
  if (!d.propertyType || !d.region) return 1;
  if (typeof d.area !== "number" || !d.condition) return 2;
  if (!d.repairType || !d.materialLevel) return 3;
  return 4;
}

/** Orchestrates the steps: keeps answers in the store and builds the estimate at the end. */
export function CalculatorWizard() {
  const hydrated = useHydrated();
  const router = useRouter();
  const draft = useCalculatorStore((s) => s.draft);
  const step = useCalculatorStore((s) => s.step);
  const estimates = useCalculatorStore((s) => s.estimates);
  const updateDraft = useCalculatorStore((s) => s.updateDraft);
  const goToStep = useCalculatorStore((s) => s.goToStep);
  const saveEstimate = useCalculatorStore((s) => s.saveEstimate);
  const resetDraft = useCalculatorStore((s) => s.resetDraft);
  const [finishing, setFinishing] = React.useState(false);
  const [error, setError] = React.useState<string | null>(null);
  // Was there unfinished work when the page opened? Decided once, after hydration.
  const [restored, setRestored] = React.useState<boolean | null>(null);
  React.useEffect(() => {
    if (hydrated && restored === null) {
      const s = useCalculatorStore.getState();
      setRestored(Boolean(s.draft.propertyType) && !s.draft.basedOn);
    }
  }, [hydrated, restored]);

  if (!hydrated || finishing) return <WizardSkeleton label={finishing ? "Рахуємо вартість…" : "Завантаження калькулятора…"} />;

  const current = Math.min(step, firstIncompleteStep(draft));
  const next = (values: Draft) => {
    updateDraft(values);
    goToStep(current + 1);
    setRestored(false);
  };
  const back = (values: Draft) => {
    updateDraft(values);
    goToStep(current - 1);
  };
  const jump = (n: number) => goToStep(n);
  const startOver = () => {
    resetDraft();
    setRestored(false);
  };

  const finish = (values: Draft) => {
    setError(null);
    const input = draftToInput({ ...draft, ...values });
    try {
      if (!input) throw new Error("incomplete");
      const estimate = calculateEstimate(input, newEstimateId());
      // The skeleton covers the screen while navigating, so clearing the draft now is invisible.
      // Clearing it synchronously (not on a timer) means a quick "Змінити параметри" on the
      // result page can never be overwritten by a late reset.
      setFinishing(true);
      saveEstimate(estimate);
      resetDraft();
      router.push(`/estimate/${estimate.id}`);
    } catch {
      updateDraft(values);
      setError("Не вдалося розрахувати вартість. Перевірте відповіді на попередніх кроках і спробуйте ще раз.");
    }
  };

  if (error) {
    return (
      <div className="px-4 py-16">
        <ErrorState
          description={error}
          action={
            <>
              <Button size="lg" onClick={() => setError(null)}>
                Повернутися до відповідей
              </Button>
              <Button variant="secondary" size="lg" onClick={startOver}>
                Почати спочатку
              </Button>
            </>
          }
        />
      </div>
    );
  }

  const basedOn = draft.basedOn ? estimates[draft.basedOn] : undefined;
  const notice = basedOn ? (
    <Notice icon={<PencilLine aria-hidden className="size-5" />}>
      <p>
        Ви змінюєте розрахунок «{estimateTitle(basedOn.input)}» від {formatDate(basedOn.createdAt)}. Буде створено новий —
        попередній залишиться збереженим.
      </p>
      <Link href={`/estimate/${basedOn.id}`} onClick={() => resetDraft()} className="font-semibold underline underline-offset-4">
        Скасувати зміни
      </Link>
    </Notice>
  ) : restored ? (
    <Notice icon={<History aria-hidden className="size-5" />}>
      <p>Ми зберегли ваші попередні відповіді — можна продовжити з того ж місця.</p>
      <button type="button" onClick={startOver} className="inline-flex min-h-12 items-center gap-2 font-semibold underline underline-offset-4">
        <RotateCcw aria-hidden className="size-4" />
        Почати спочатку
      </button>
    </Notice>
  ) : null;

  const common = { draft, notice, onStepClick: jump };
  switch (current) {
    case 1:
      return <StepProperty {...common} onNext={next} />;
    case 2:
      return <StepArea {...common} onNext={next} onBack={back} />;
    case 3:
      return <StepRepair {...common} onNext={next} onBack={back} />;
    default:
      return draft.propertyType === "room" ? (
        <StepSingleRoom {...common} onNext={finish} onBack={back} submitting={finishing} />
      ) : (
        <StepRooms {...common} onNext={finish} onBack={back} submitting={finishing} />
      );
  }
}

function Notice({ icon, children }: { icon: React.ReactNode; children: React.ReactNode }) {
  return (
    <div role="status" className="flex gap-3 border-l-2 border-accent-strong py-1 pl-4 text-body text-ink">
      <span className="mt-0.5 shrink-0 text-accent-strong">{icon}</span>
      <div className="flex flex-col gap-1 sm:flex-row sm:items-center sm:justify-between sm:gap-4">{children}</div>
    </div>
  );
}

function WizardSkeleton({ label }: { label: string }) {
  return (
    <div className="mx-auto flex w-full max-w-[1360px] flex-col gap-8 px-4 py-8 sm:px-8 sm:py-16 lg:px-12" aria-busy="true">
      <p role="status" className="sr-only">
        {label}
      </p>
      <div className="h-[3px] w-full bg-ink/10" />
      <div className="h-16 w-2/3 max-w-xl bg-ink/[0.06]" />
      <div className="h-[420px] w-full max-w-3xl border border-ink/10" />
    </div>
  );
}
