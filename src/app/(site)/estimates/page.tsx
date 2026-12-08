import type { Metadata } from "next";
import { Container } from "@/components/layout/Container";
import { SavedEstimates } from "@/components/estimate/SavedEstimates";

export const metadata: Metadata = {
  title: "Мої розрахунки",
  robots: { index: false },
};

export default function EstimatesPage() {
  return (
    <Container className="grid grid-cols-[minmax(0,1fr)] gap-10 py-12 sm:py-16 lg:grid-cols-12 lg:gap-x-8 lg:py-24">
      <div className="flex flex-col gap-4 lg:col-span-4">
        <h1 className="text-h1 text-ink">Мої розрахунки</h1>
        <p className="max-w-[36ch] text-body text-muted">Збережені в цьому браузері. Нові розрахунки не замінюють старі — їх можна відкрити й порівняти.</p>
      </div>
      <div className="lg:col-span-8">
        <SavedEstimates />
      </div>
    </Container>
  );
}
