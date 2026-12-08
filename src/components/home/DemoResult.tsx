import Link from "next/link";
import { Container } from "@/components/layout/Container";
import { EstimateSummary } from "@/components/estimate/EstimateSummary";
import { BudgetBreakdown } from "@/components/estimate/BudgetBreakdown";
import { SAMPLE_ESTIMATE_ID, sampleEstimate } from "@/lib/sample";

export function DemoResult() {
  const e = sampleEstimate();
  return (
    <section id="sample" aria-labelledby="demo-title" className="scroll-mt-16 bg-surface-2 py-20 lg:py-28">
      <Container className="flex flex-col gap-12 lg:gap-16">
        <div className="grid grid-cols-[minmax(0,1fr)] items-end gap-6 lg:grid-cols-12 lg:gap-x-8">
          <h2 id="demo-title" className="text-h2 text-ink lg:col-span-7">
            Кошторис, який
            <br className="hidden sm:block" /> можна прочитати
          </h2>
          <div className="flex flex-col items-start gap-4 lg:col-span-4 lg:col-start-9">
            <p className="text-body text-muted">
              Той самий приклад, що на схемі вгорі. Повна версія показує кожну кімнату, роботи, кількості й ціни — і
              пояснює, звідки кожна ціна.
            </p>
            <Link
              href={`/estimate/${SAMPLE_ESTIMATE_ID}`}
              className="inline-flex min-h-12 items-center font-medium text-ink underline decoration-ink/30 underline-offset-[7px] transition-colors hover:decoration-ink"
            >
              Відкрити повний кошторис
            </Link>
          </div>
        </div>

        {/* The sheet: summary and ledger divided by a single rule, like two panels of one drawing. */}
        <div className="grid grid-cols-[minmax(0,1fr)] border-t-2 border-ink pt-10 lg:grid-cols-2 lg:pt-12">
          <EstimateSummary estimate={e} variant="preview" className="lg:pr-12" />
          <BudgetBreakdown
            estimate={e}
            showHints={false}
            headingLevel="h3"
            className="mt-14 border-t border-ink/20 pt-10 lg:mt-0 lg:border-l lg:border-t-0 lg:pl-12 lg:pt-0"
          />
        </div>
      </Container>
    </section>
  );
}
