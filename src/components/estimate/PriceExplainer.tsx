"use client";

import { ExternalLink } from "lucide-react";
import type { EstimateItem, ItemPriceOrigin, RegionId } from "@/lib/types";
import { CITY_LABELS, ITEM_BY_KEY, regionCity, type CatalogCity } from "@/lib/price-catalog";
import { REGIONS, labelOf } from "@/lib/options";
import { TIP_BY_ID } from "@/lib/savings";
import { formatDate, formatUAH } from "@/lib/format";
import { cn } from "@/lib/utils";

const money = (n: number) => formatUAH(Math.round(n * 100) / 100);

/** «Звідки ця ціна?»: how each unit price of an item was chosen, with its sources. */
export function PriceExplainer({
  item,
  region,
  livePrices,
  id,
}: {
  item: EstimateItem;
  region: RegionId;
  livePrices?: { live: boolean; cities: string[] };
  id: string;
}) {
  const hasMaterial = ITEM_BY_KEY[item.key]?.material ?? true;
  const parts: { title: string; value: number; calculated: number; origin: ItemPriceOrigin }[] = [
    ...(hasMaterial
      ? [{ title: "Матеріали", value: item.materialPrice, calculated: item.calculated.materialPrice, origin: item.origin.material }]
      : []),
    { title: "Робота", value: item.labourPrice, calculated: item.calculated.labourPrice, origin: item.origin.labour },
  ];
  const regionLabel = region === "unspecified" ? null : labelOf(REGIONS, region);

  return (
    <div id={id} className="flex flex-col gap-4 rounded-[var(--radius-control)] bg-surface-2 p-4 text-small text-ink">
      {parts.map((p) => (
        <div key={p.title} className="flex flex-col gap-2">
          <p className="font-semibold">
            {p.title}: {money(p.value)} за {item.unit}
          </p>
          <PartExplanation part={p} unit={item.unit} region={region} regionLabel={regionLabel} livePrices={livePrices} />
        </div>
      ))}
      {item.appliedTips?.length ? (
        <p className="text-ink/85">
          <span className="font-semibold text-accent-strong">Враховано пораду:</span>{" "}
          {item.appliedTips.map((t) => TIP_BY_ID[t]?.title ?? t).join("; ")}. Кількість, ціну або клас матеріалів змінено за цією порадою.
        </p>
      ) : null}
      <p className="border-t border-border pt-3 text-ink/75">
        Як ми обираємо ціну: ваша правка →{" "}
        {livePrices?.cities.length
          ? `перевірені ціни з каталогу (поки лише: ${livePrices.cities.join(", ")})`
          : "перевірені ціни вашого міста → середня по Україні"}{" "}
        → демо-ціна. Якщо перевірених джерел кілька, беремо медіану — так одна завищена чи занижена ціна не зсуває кошторис.
      </p>
    </div>
  );
}

function PartExplanation({
  part,
  unit,
  region,
  regionLabel,
  livePrices,
}: {
  part: { value: number; calculated: number; origin: ItemPriceOrigin };
  unit: string;
  region: RegionId;
  regionLabel: string | null;
  livePrices?: { live: boolean; cities: string[] };
}) {
  const o = part.origin;
  if (o.kind === "user") {
    return (
      <p className="text-ink/85">
        Цю ціну вказали ви. Розрахункова — {money(part.calculated)}; щоб повернути її, очистіть поле.
      </p>
    );
  }
  if (o.kind === "demo") {
    const notLive = livePrices && livePrices.cities.length > 0 && !livePrices.live;
    const gaps = [
      o.missingMaterials?.length ? `немає перевірених товарів: ${o.missingMaterials.join(", ").toLowerCase()}` : "",
      o.mixedSpecs?.length
        ? `товари з різними характеристиками, які не можна вважати рівноцінними: ${o.mixedSpecs.join(", ").toLowerCase()}`
        : "",
    ].filter(Boolean);
    const why = notLive
      ? `Реальні ціни поки підключено лише для: ${livePrices.cities.join(", ")}. ${regionLabel ? `Для регіону «${regionLabel}»` : "Без вказаного регіону"} усі ціни демонстраційні.`
      : gaps.length
        ? `Даних для розрахунку матеріалів бракує — ${gaps.join("; ")}.`
        : `Перевіреної ціни для цієї позиції${regionLabel ? ` (${regionLabel})` : ""} в каталозі поки немає.`;
    return (
      <p className="text-ink/85">
        <span className="font-semibold text-warning">Демонстраційна ціна — не ринкова.</span> {why} Тому її виведено з тестової
        моделі Budvio. Знаєте реальну — впишіть свою.
      </p>
    );
  }
  if (o.materials?.length) return <MaterialsExplanation origin={o} unit={unit} />;
  const wanted = regionCity(region);
  const city = o.city as CatalogCity | undefined;
  const fallback = city === "ukraine" && wanted && wanted !== "ukraine";
  const sources = o.sources ?? [];
  const more = (o.count ?? sources.length) - sources.length;
  return (
    <div className="flex flex-col gap-2 text-ink/85">
      <p>
        {o.aggregate === "median" && o.count
          ? `Медіана ${o.count} перевірених цін${o.min !== undefined && o.max !== undefined ? ` (від ${money(o.min)} до ${money(o.max)})` : ""}`
          : "Перевірена ціна з одного джерела"}
        {city ? `, ${city === "ukraine" ? "середня по Україні" : CITY_LABELS[city]}` : ""}
        {o.updatedAt ? `, перевірено ${formatDate(o.updatedAt)}` : ""}
        {/* formatDate already ends with «р.» */}
        {o.updatedAt && formatDate(o.updatedAt).endsWith(".") ? "" : "."}
        {fallback && ` Для регіону «${regionLabel}» перевірених цін ще немає, тому взято середню по Україні.`}
        {o.stale && <span className="font-semibold text-warning"> Ціни давно не перевіряли — можуть бути застарілими.</span>}
      </p>
      {sources.length > 0 ? (
        <ul className="flex flex-col gap-2">
          {sources.map((s, i) => (
            <li key={`${s.url ?? s.name}-${i}`} className="flex flex-col gap-0.5 rounded-[var(--radius-card)] bg-surface px-3 py-2">
              {s.url ? (
                <a
                  href={s.url}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex min-h-6 items-center gap-1 self-start font-semibold text-accent-strong underline underline-offset-4"
                >
                  {s.name}
                  <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                  <span className="sr-only">(відкриється в новій вкладці)</span>
                </a>
              ) : (
                <span className="font-semibold text-ink">{s.name}</span>
              )}
              <span>
                {s.title} — <span className="tabular font-semibold text-ink">{money(s.amount)}</span> за {unit}
              </span>
              <span className={cn("text-ink/70", s.stale && "font-semibold text-warning")}>
                Перевірено {formatDate(s.checkedAt)}
                {s.stale && ", давно"}
              </span>
            </li>
          ))}
          {more > 0 && <li className="text-ink/70">І ще {more} джерел.</li>}
        </ul>
      ) : o.sourceName ? (
        <p>
          Джерело:{" "}
          {o.sourceUrl ? (
            <a href={o.sourceUrl} target="_blank" rel="noopener noreferrer" className="font-semibold text-accent-strong underline underline-offset-4">
              {o.sourceName}
            </a>
          ) : (
            o.sourceName
          )}
        </p>
      ) : null}
    </div>
  );
}

/** Materials priced from concrete products: what was bought, how much, and from where. */
function MaterialsExplanation({ origin: o, unit }: { origin: ItemPriceOrigin; unit: string }) {
  const n = (x: number) => new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 1 }).format(x);
  return (
    <div className="flex flex-col gap-3 text-ink/85">
      <p>
        Розраховано з конкретних товарів у магазинах ({o.city ? CITY_LABELS[o.city as CatalogCity] : "каталог"}): норма витрати з
        картки товару × шари × запас, цілими упаковками на весь кошторис.
        {o.stale && <span className="font-semibold text-warning"> Частину цін давно не перевіряли — можуть бути застарілими.</span>}
      </p>
      <ul className="flex flex-col gap-3">
        {o.materials!.map((m) => (
          <li key={m.category} className="flex flex-col gap-2 rounded-[var(--radius-card)] bg-surface px-3 py-2">
            <p className="flex flex-wrap items-baseline justify-between gap-x-3">
              <span className="font-semibold text-ink">{m.label}</span>
              <span className="tabular font-semibold text-ink">
                {money(m.perUnit)} за {unit}
              </span>
            </p>
            <p className="text-ink/75">
              {m.basis === "mm" ? `Шар ${n(m.layers)} мм` : `${n(m.layers)} ${m.layers === 1 ? "шар" : "шари"}`}, запас {n(m.wastePercent)}%.{" "}
              {m.aggregate === "median"
                ? `Медіана ${m.count} рівноцінних товарів (однакові ключові характеристики): ${money(m.groupCost)} на весь кошторис.`
                : `На весь кошторис: ${money(m.groupCost)}.`}
            </p>
            <ul className="flex flex-col gap-2">
              {m.products.map((p, i) => (
                <li key={`${p.url}-${i}`} className="flex flex-col gap-0.5 border-t border-border pt-2 first:border-t-0 first:pt-0">
                  <a
                    href={p.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex min-h-6 items-center gap-1 self-start font-semibold text-accent-strong underline underline-offset-4"
                  >
                    {p.brand} {p.model}
                    <ExternalLink aria-hidden className="size-3.5 shrink-0" />
                    <span className="sr-only">(відкриється в новій вкладці)</span>
                  </a>
                  <span>{p.specs}</span>
                  <span>
                    Упаковка {p.pack} — <span className="tabular font-semibold text-ink">{money(p.price)}</span>; витрата {p.consumption};
                    потрібно {p.packs} уп. ({money(p.cost)})
                  </span>
                  <span className={cn("text-ink/70", p.stale && "font-semibold text-warning")}>
                    {p.store}, перевірено {formatDate(p.checkedAt)}
                    {p.stale && ", давно"}
                  </span>
                </li>
              ))}
              {m.count > m.products.length && <li className="text-ink/70">І ще {m.count - m.products.length} товарів.</li>}
            </ul>
          </li>
        ))}
      </ul>
    </div>
  );
}
