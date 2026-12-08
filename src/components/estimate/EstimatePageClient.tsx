"use client";

import Link from "next/link";
import { SearchX } from "lucide-react";
import { useCalculatorStore, useHydrated } from "@/lib/store";
import { EmptyState } from "@/components/common/EmptyState";
import { PrimaryButton } from "@/components/common/PrimaryButton";
import { Button } from "@/components/ui/button";
import { EstimateView } from "./EstimateView";

/** Loads a saved estimate from the browser's storage. */
export function EstimatePageClient({ id }: { id: string }) {
  const hydrated = useHydrated();
  const estimate = useCalculatorStore((s) => s.estimates[id]);

  if (!hydrated) {
    return (
      <div className="mx-auto max-w-[1200px] px-4 py-12" aria-busy="true">
        <p role="status" className="sr-only">
          Завантаження розрахунку…
        </p>
        <div className="h-80 rounded-[var(--radius-panel)] bg-surface-2" />
      </div>
    );
  }

  if (!estimate) {
    return (
      <div className="px-4 py-16">
        <EmptyState
          icon={SearchX}
          title="Розрахунок не знайдено"
          description="Розрахунки зберігаються лише в браузері, де їх створено. Можливо, посилання відкрили на іншому пристрої, розрахунок видалили або дані браузера очищено."
          action={
            <>
              <PrimaryButton href="/calculator">Новий розрахунок</PrimaryButton>
              <Button asChild variant="secondary" size="lg">
                <Link href="/estimates">Мої розрахунки</Link>
              </Button>
            </>
          }
        />
      </div>
    );
  }

  return <EstimateView estimate={estimate} />;
}
