import { Container } from "@/components/layout/Container";
import { GROUP_LABELS, GROUP_WORKS, NOT_INCLUDED } from "@/lib/options";
import { groupColors } from "@/lib/design-tokens";
import { formatPercent } from "@/lib/format";
import { sampleEstimate } from "@/lib/sample";
import type { BudgetGroup } from "@/lib/types";

const ORDER: BudgetGroup[] = ["materials", "labour", "demolition", "electrical", "plumbing", "additional"];

export function WhatsIncluded() {
  const e = sampleEstimate();
  const share = (g: BudgetGroup) => e.groups.find((x) => x.group === g)?.share;

  return (
    <section id="includes" aria-labelledby="includes-title" className="scroll-mt-24 border-t border-ink/15 py-20 lg:py-32">
      <Container className="flex flex-col gap-16 lg:gap-24">
        <div className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-12 lg:gap-x-8">
          <div className="flex flex-col gap-5 lg:col-span-4">
            <h2 id="includes-title" className="text-h2 text-ink">
              Шість статей витрат
            </h2>
            <p className="max-w-[36ch] text-body text-muted">
              Сума залежить від площі, стану житла, типу ремонту, рівня матеріалів і того, які це приміщення. Частки — з прикладу кошторису на цій сторінці.
            </p>
          </div>

          <div className="lg:col-span-8">
            <div aria-hidden className="hidden grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_8.5rem] gap-x-8 pb-3 text-small text-muted md:grid">
              <span>Стаття</span>
              <span>Що входить</span>
              <span className="whitespace-nowrap text-right">Частка в прикладі</span>
            </div>
            <ul aria-label="Статті витрат і їхня частка в прикладі кошторису">
              {ORDER.map((g) => {
                const s = share(g);
                return (
                  <li
                    key={g}
                    className="grid grid-cols-[minmax(0,1fr)_auto] gap-x-6 gap-y-2 border-t border-ink/20 py-6 md:grid-cols-[minmax(0,1fr)_minmax(0,1.15fr)_8.5rem] md:gap-x-8"
                  >
                    <h3 className="flex items-baseline gap-3 font-display text-[1.625rem] font-[360] leading-tight tracking-[-0.015em] text-ink md:text-[1.875rem]">
                      <span aria-hidden className="size-2.5 shrink-0 -translate-y-1" style={{ background: groupColors[g] }} />
                      {GROUP_LABELS[g].label}
                    </h3>
                    <p className="col-span-2 row-start-2 pl-[1.375rem] text-body text-muted md:col-span-1 md:col-start-2 md:row-start-1 md:pl-0 md:pt-1.5">
                      {GROUP_WORKS[g]}
                    </p>
                    <p className="col-start-2 row-start-1 text-right md:col-start-3">
                      {s !== undefined ? (
                        <span className="figure text-[2rem] leading-none text-ink md:text-[2.5rem]">
                          <span className="sr-only">Частка в прикладі: </span>
                          {formatPercent(s)}
                        </span>
                      ) : (
                        <span className="flex flex-col items-end gap-1">
                          <span aria-hidden className="figure text-[2rem] leading-none text-ink/35 md:text-[2.5rem]">
                            —
                          </span>
                          <span className="text-small text-muted">не потрібен у прикладі</span>
                        </span>
                      )}
                    </p>
                  </li>
                );
              })}
            </ul>
          </div>
        </div>

        {/* Out of scope: dashed outline, the drawing convention for what is not in this contract. */}
        <aside
          aria-labelledby="not-included-title"
          className="out-of-scope grid grid-cols-[minmax(0,1fr)] gap-8 p-6 sm:p-10 lg:grid-cols-12 lg:gap-x-8"
        >
          <div className="lg:col-span-4">
            <h3 id="not-included-title" className="font-display text-[1.75rem] font-[360] leading-tight tracking-[-0.015em] text-ink">
              Поза кошторисом
            </h3>
            <p className="mt-3 max-w-[34ch] text-body text-muted">
              Це залежить від ваших рішень, а не від площі, тому плануйте окремо.
            </p>
          </div>
          <ul className="grid gap-x-8 sm:grid-cols-2 lg:col-span-8">
            {NOT_INCLUDED.map((t) => (
              <li key={t} className="border-t border-dashed border-ink/25 py-3.5 text-body text-ink">
                {t}
              </li>
            ))}
          </ul>
        </aside>
      </Container>
    </section>
  );
}
