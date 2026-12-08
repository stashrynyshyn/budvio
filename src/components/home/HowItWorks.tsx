import { Container } from "@/components/layout/Container";
import { RangeBar } from "@/components/estimate/RangeBar";
import { calculateEstimate, toggleExclusion } from "@/lib/calculate";
import { CONDITIONS, PROPERTY_TYPES, REPAIR_TYPES, labelOf } from "@/lib/options";
import { formatArea, formatUAHShort } from "@/lib/format";
import { SAMPLE_INPUT, sampleEstimate } from "@/lib/sample";
import type { WorkArea } from "@/lib/types";

const AREAS: WorkArea[] = ["floor", "walls", "ceiling", "electrical", "plumbing"];

/** The sample without its balcony: a real recalculation, to show what "уточнити" does. */
function withoutBalcony() {
  const balcony = SAMPLE_INPUT.rooms.find((r) => r.kind === "balcony");
  if (!balcony) return null;
  let exclusions = SAMPLE_INPUT.exclusions;
  for (const a of AREAS) exclusions = toggleExclusion(exclusions, balcony.id, a, false);
  return calculateEstimate({ ...SAMPLE_INPUT, exclusions }, "demo-no-balcony", undefined, new Date("2026-10-21T09:00:00Z"));
}

export function HowItWorks() {
  const e = sampleEstimate();
  const alt = withoutBalcony();
  const answers = [
    { q: "Що ремонтуємо", a: labelOf(PROPERTY_TYPES, e.input.propertyType) },
    { q: "Площа", a: formatArea(e.input.area) },
    { q: "Стан житла", a: labelOf(CONDITIONS, e.input.condition) },
    { q: "Ремонт", a: labelOf(REPAIR_TYPES, e.input.repairType) },
  ];

  const steps = [
    {
      title: "Відповідайте на чотири запитання",
      text: "Що ремонтуємо, яка площа, у якому стані житло і який ремонт хочете. Точні розміри кімнат знати не обов'язково.",
      detail: (
        <dl className="flex flex-col text-small">
          {answers.map((x) => (
            <div key={x.q} className="flex items-baseline gap-2 py-1">
              <dt className="shrink-0 text-muted">{x.q}</dt>
              <span aria-hidden className="mb-1 min-w-4 flex-1 border-b border-dotted border-ink/30" />
              <dd className="shrink-0 text-ink">{x.a}</dd>
            </div>
          ))}
        </dl>
      ),
    },
    {
      title: "Отримайте бюджет",
      text: "Діапазон від мінімуму до максимуму, найімовірніша сума, ціна за квадратний метр і резерв на непередбачене.",
      detail: (
        <div className="flex flex-col gap-2">
          <p className="figure whitespace-nowrap text-[1.75rem] leading-none text-ink">
            {Math.round(e.low / 1000)}–{Math.round(e.high / 1000)}
            <span className="ml-1.5 font-sans text-small text-muted">тис. ₴</span>
          </p>
          <RangeBar estimate={e} compact />
        </div>
      ),
    },
    {
      title: "Уточніть, якщо треба",
      text: "Вимкніть роботи, змініть кількість чи ціну — кошторис перерахується одразу. Кожен розрахунок зберігається, і їх можна порівняти.",
      detail: alt ? (
        <dl className="flex flex-col text-small">
          <div className="flex items-baseline justify-between gap-3 py-1">
            <dt className="text-muted">Уся квартира</dt>
            <dd className="tabular text-ink">{formatUAHShort(e.budget)}</dd>
          </div>
          <div className="flex items-baseline justify-between gap-3 border-t border-ink/15 py-1">
            <dt className="text-muted">Без ремонту балкона</dt>
            <dd className="tabular font-medium text-ink">{formatUAHShort(alt.budget)}</dd>
          </div>
        </dl>
      ) : null,
    },
  ];

  return (
    <section id="how" aria-labelledby="how-title" className="scroll-mt-24 border-t border-ink/15 py-20 lg:py-32">
      <Container className="grid grid-cols-[minmax(0,1fr)] gap-12 lg:grid-cols-12 lg:gap-x-8">
        <div className="lg:col-span-4">
          <div className="flex flex-col gap-5 lg:sticky lg:top-32">
            <h2 id="how-title" className="text-h2 text-ink">
              Як рахує Budvio
            </h2>
            <p className="max-w-[34ch] text-body text-muted">
              Кілька хвилин від першого запитання до кошторису, який можна відкрити, змінити й порівняти.
            </p>
          </div>
        </div>

        <ol className="flex flex-col lg:col-span-8">
          {steps.map((s, i) => (
            <li
              key={s.title}
              className="grid grid-cols-[3.25rem_minmax(0,1fr)] gap-x-5 gap-y-6 border-t border-ink/20 py-9 first:border-t-0 first:pt-0 sm:grid-cols-[5.5rem_minmax(0,1fr)] md:grid-cols-[6.5rem_minmax(0,1fr)_minmax(0,15rem)] md:gap-x-10 lg:py-12"
            >
              <span aria-hidden className="figure -mt-2 text-[3.5rem] font-[250] leading-none text-accent-strong sm:text-[5rem]">
                {i + 1}
              </span>
              <div className="flex flex-col gap-3">
                <h3 className="text-h3 font-medium text-ink">
                  <span className="sr-only">Крок {i + 1}. </span>
                  {s.title}
                </h3>
                <p className="max-w-[46ch] text-body text-muted">{s.text}</p>
              </div>
              {s.detail && <div className="col-start-2 md:col-start-3 md:pt-1.5">{s.detail}</div>}
            </li>
          ))}
        </ol>
      </Container>
    </section>
  );
}
