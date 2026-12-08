import Link from "next/link";
import { PrimaryButton } from "@/components/common/PrimaryButton";
import { Container } from "@/components/layout/Container";
import { PlanDrawing } from "@/components/estimate/PlanDrawing";
import { BudgetReserveBar } from "@/components/estimate/RangeBar";
import { SAMPLE_ESTIMATE_ID, sampleEstimate } from "@/lib/sample";
import { formatArea, formatUAH, formatUAHShort } from "@/lib/format";
import { roomName } from "@/lib/options";

export function Hero() {
  const e = sampleEstimate();
  const planLabel = `Схема двокімнатної квартири 54 м² з вартістю ремонту кожного приміщення: ${e.rooms
    .map((r) => `${roomName(r.room).toLowerCase()} ${formatArea(r.room.area)} — ${formatUAHShort(r.amount)}`)
    .join("; ")}.`;
  return (
    <section aria-labelledby="hero-title" className="relative overflow-hidden pb-16 pt-10 sm:pt-14 lg:pb-24 lg:pt-20">
      <Container className="grid grid-cols-[minmax(0,1fr)] gap-y-10 lg:grid-cols-12 lg:gap-x-8 lg:gap-y-0">
        <h1
          id="hero-title"
          className="text-[clamp(2.75rem,0.4rem+12vw,3.75rem)] leading-[0.96] font-[300] tracking-[-0.035em] text-ink motion-safe:animate-rise sm:text-display lg:col-span-7 lg:col-start-1 lg:row-start-1"
        >
          Ремонт
          <br />
          починається
          <br />з бюджету
        </h1>

        <div className="flex flex-col gap-8 motion-safe:animate-rise motion-safe:[animation-delay:120ms] lg:col-span-5 lg:col-start-1 lg:row-start-2 lg:pt-12">
          <p className="max-w-[42ch] text-lead text-ink/80">
            Budvio рахує, скільки коштуватиме ремонт вашої квартири чи будинку: діапазон суми, що піде на матеріали
            й роботу майстрів і скільки відкласти на непередбачене. Чотири запитання, без реєстрації.
          </p>
          <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:gap-6">
            <PrimaryButton href="/calculator" className="w-full sm:w-auto">
              Розрахувати бюджет
            </PrimaryButton>
            <Link
              href={`/estimate/${SAMPLE_ESTIMATE_ID}`}
              className="inline-flex min-h-12 items-center justify-center text-body font-medium text-ink underline decoration-ink/30 decoration-1 underline-offset-[7px] transition-colors hover:decoration-ink"
            >
              Відкрити приклад кошторису
            </Link>
          </div>
        </div>

        {/* The plan is the budget: every room drawn to its area, annotated with its cost. */}
        <div className="flex flex-col gap-5 lg:col-span-5 lg:col-start-8 lg:row-span-2 lg:row-start-1 lg:self-end lg:pl-4">
          <PlanDrawing
            rooms={e.rooms.map((r) => ({ room: r.room, amount: r.amount }))}
            animate
            label={planLabel}
            className="-mx-1 sm:mx-0"
          />
          <div className="flex flex-col gap-3 border-t border-ink/20 pt-4 motion-safe:animate-fade motion-safe:[animation-delay:1500ms]">
            <p className="text-small text-muted">
              Двокімнатна квартира 54 м², ремонт із нуля. Схема за площею кімнат, суми в тисячах гривень. Ціни
              в прикладі демонстраційні.
            </p>
            <BudgetReserveBar estimate={e} className="h-2" />
            <dl className="flex flex-wrap items-baseline justify-between gap-x-6 gap-y-1">
              <div className="flex items-baseline gap-2">
                <dt className="text-small text-muted">Бюджет</dt>
                <dd className="figure text-[1.625rem] leading-none text-ink">{formatUAH(e.budget)}</dd>
              </div>
              <div className="flex items-baseline gap-2">
                <dt className="text-small text-umber">резерв</dt>
                <dd className="tabular text-body font-medium text-umber">+{" "}{formatUAHShort(e.reserve)}</dd>
              </div>
            </dl>
          </div>
        </div>
      </Container>
    </section>
  );
}
