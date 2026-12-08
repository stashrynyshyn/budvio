"use client";

import * as React from "react";
import { ArrowLeft } from "lucide-react";
import { Button } from "@/components/ui/button";
import { PrimaryButton } from "@/components/common/PrimaryButton";
import { StepperProgress } from "@/components/common/StepperProgress";
import { Container } from "@/components/layout/Container";

export const STEP_TITLES = ["Що ремонтуємо", "Площа і стан", "Ремонт і матеріали", "Приміщення"];

interface CalculatorLayoutProps {
  step: number;
  title: string;
  description: string;
  onBack?: () => void;
  onStepClick?: (step: number) => void;
  /** Called by the form's submit; the layout renders the <form>. */
  onSubmit: (e: React.FormEvent<HTMLFormElement>) => void;
  submitLabel?: string;
  /** Shorter label for phones, so the action bar stays on one line. */
  submitLabelShort?: string;
  submitting?: boolean;
  /** A notice above the form, e.g. restored answers. */
  notice?: React.ReactNode;
  children: React.ReactNode;
}

/**
 * Shared frame for every calculator step: progress, heading, form body and navigation.
 * One primary action per step; on phones the action bar sticks to the bottom of the screen.
 */
export function CalculatorLayout({
  step,
  title,
  description,
  onBack,
  onStepClick,
  onSubmit,
  submitLabel = "Продовжити",
  submitLabelShort,
  submitting,
  notice,
  children,
}: CalculatorLayoutProps) {
  const headingRef = React.useRef<HTMLHeadingElement>(null);
  const first = React.useRef(true);

  // Move focus to the new heading when the step changes, so screen readers announce it.
  React.useEffect(() => {
    if (first.current) {
      first.current = false;
      return;
    }
    headingRef.current?.focus({ preventScroll: true });
    window.scrollTo({ top: 0, behavior: "auto" });
  }, [step]);

  return (
    <Container className="grid grid-cols-[minmax(0,1fr)] gap-6 pb-6 pt-6 sm:gap-8 sm:pt-10 lg:grid-cols-12 lg:gap-x-8 lg:pb-16 lg:pt-16">
      {/* The sequence of steps: a sticky index on desktop, a compact line on phones. */}
      <div className="lg:col-span-3">
        <div className="lg:sticky lg:top-28">
          <StepperProgress steps={STEP_TITLES} current={step} onStepClick={onStepClick} />
        </div>
      </div>

      <div className="flex flex-col gap-6 lg:col-span-8 lg:col-start-5 xl:col-span-7 xl:col-start-5">
        {notice}
        <form noValidate onSubmit={onSubmit} aria-labelledby="step-title" className="flex flex-col">
          <div className="flex flex-col gap-10 pb-10 sm:gap-12">
            <header className="flex flex-col gap-4">
              <h1 id="step-title" ref={headingRef} tabIndex={-1} className="text-h1 text-ink focus-visible:outline-none">
                {title}
              </h1>
              <p className="max-w-[52ch] text-lead text-muted">{description}</p>
            </header>
            <div className="flex flex-col gap-12">{children}</div>
          </div>

          <footer className="sticky bottom-0 z-20 -mx-4 flex items-center gap-3 border-t border-ink/15 bg-background/95 px-4 pb-[max(1rem,env(safe-area-inset-bottom))] pt-4 backdrop-blur min-[400px]:-mx-5 min-[400px]:px-5 sm:static sm:mx-0 sm:justify-between sm:border-ink/30 sm:bg-transparent sm:px-0 sm:pb-0 sm:pt-6 sm:backdrop-blur-none">
            {onBack ? (
              <Button variant="secondary" size="lg" onClick={onBack} className="shrink-0 px-4 sm:px-6">
                <ArrowLeft aria-hidden strokeWidth={1.5} />
                Назад
              </Button>
            ) : (
              <span className="hidden sm:block" />
            )}
            <PrimaryButton type="submit" disabled={submitting} className="min-w-0 flex-1 whitespace-normal px-4 text-center leading-tight sm:flex-none sm:px-8">
              {submitLabelShort ? (
                <>
                  <span className="sm:hidden">{submitLabelShort}</span>
                  <span className="hidden sm:inline">{submitLabel}</span>
                </>
              ) : (
                submitLabel
              )}
            </PrimaryButton>
          </footer>
        </form>
      </div>
    </Container>
  );
}

/** Focuses the first invalid field after a failed submit. */
export function focusFirstError() {
  setTimeout(() => {
    const el = document.querySelector<HTMLElement>(
      '[aria-invalid="true"] [role="radio"]:not([disabled]), [aria-invalid="true"], [data-form-error]',
    );
    el?.focus();
    el?.scrollIntoView({ block: "center", behavior: "smooth" });
  }, 0);
}
