import Link from "next/link";
import { Container } from "@/components/layout/Container";

/** Opens the dark back cover that the footer continues. */
export function FinalCta() {
  return (
    <section aria-labelledby="cta-title" className="bg-primary pt-24 text-on-primary lg:pt-36">
      <Container className="grid grid-cols-[minmax(0,1fr)] gap-10 lg:grid-cols-12 lg:items-end lg:gap-x-8">
        <h2 id="cta-title" className="text-[clamp(2.75rem,1.4rem+5vw,6rem)] font-[300] leading-[0.98] tracking-[-0.03em] lg:col-span-8">
          Спершу цифри.
          <br />
          Потім плитка.
        </h2>
        <div className="flex flex-col items-start gap-6 lg:col-span-4">
          <p className="max-w-[34ch] text-lead text-on-primary/75">
            Кілька хвилин — і ви знатимете, на яку суму розраховувати і скільки відкласти про запас.
          </p>
          <Link
            href="/calculator"
            className="inline-flex h-14 w-full items-center justify-center rounded-[var(--radius-control)] bg-on-primary px-8 text-[1.0625rem] font-medium text-ink transition-colors duration-200 hover:bg-accent-soft active:translate-y-px sm:w-auto"
          >
            Розрахувати бюджет
          </Link>
        </div>
      </Container>
    </section>
  );
}
