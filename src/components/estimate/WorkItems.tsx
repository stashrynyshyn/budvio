"use client";

import * as React from "react";
import { CircleHelp, RotateCcw } from "lucide-react";
import { TIP_BY_ID } from "@/lib/savings";
import type { EstimateItem, ItemPriceOrigin, RegionId, WorkCost } from "@/lib/types";
import { PriceExplainer } from "./PriceExplainer";
import { ITEM_BY_KEY } from "@/lib/price-catalog";
import { formatDate } from "@/lib/format";
import { ITEM_LIMITS } from "@/lib/items";
import { formatUAH } from "@/lib/format";
import { parseNumber } from "@/components/common/NumberField";
import { cn } from "@/lib/utils";

export type ItemField = "quantity" | "materialPrice" | "labourPrice";

interface WorkItemsProps {
  work: WorkCost;
  /** Used in accessible names, e.g. «Ванна кімната». */
  roomName: string;
  additionalPercent: number;
  /** For «Звідки ця ціна?»: explains a fallback from the city to the national average. */
  region?: RegionId;
  /** Whether the region has real prices; explains why a price is demo. */
  livePrices?: { live: boolean; cities: string[] };
  onEdit?: (item: EstimateItem, field: ItemField, value: number | undefined) => void;
  onReset?: () => void;
}

const uah = (n: number) => formatUAH(Math.round(n));
const qty = (n: number) => new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 1 }).format(n);

/**
 * Detailed estimate of one work: items with quantity, unit prices for materials
 * and labour, and totals. Values are editable; the estimate recalculates when a
 * field is confirmed (leaving the field or pressing Enter).
 */
export function WorkItems({ work, roomName, additionalPercent, region = "unspecified", livePrices, onEdit, onReset }: WorkItemsProps) {
  const editable = Boolean(onEdit) && work.included;
  const materials = work.items.reduce((s, i) => s + i.materialTotal, 0);
  const labour = work.items.reduce((s, i) => s + i.labourTotal, 0);
  const edited = work.items.some((i) => i.edited);
  const parts = work.items.flatMap((i) => [i.origin.labour, ...(ITEM_BY_KEY[i.key]?.material ? [i.origin.material] : [])]);
  const anyDemo = parts.some((o) => o.kind === "demo");
  const anyCatalog = parts.some((o) => o.kind === "catalog");

  return (
    <div className="flex flex-col gap-4 rounded-[var(--radius-control)] border border-border bg-surface p-3 sm:p-5">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-start sm:justify-between">
        <p className="flex items-start gap-2 text-small text-ink/80">
          {anyDemo ? (
            <span className="shrink-0 rounded-[2px] bg-warning-soft px-2 py-0.5 font-medium text-warning">Демо-ціни</span>
          ) : (
            <span className="shrink-0 rounded-[2px] bg-accent-soft px-2 py-0.5 font-medium text-accent-strong">Каталог</span>
          )}
          <span>
            {anyDemo && anyCatalog
              ? "Частина цін — перевірені (джерело біля позиції), решта — демонстраційні."
              : anyDemo
                ? "Перевірених цін для цих позицій поки немає — показано демонстраційні."
                : "Ціни з каталогу перевірених цін."}
            {editable && " Знаєте реальні — впишіть свої, і суми перерахуються."}
          </span>
        </p>
        {onReset && edited && (
          <button
            type="button"
            onClick={onReset}
            className="inline-flex min-h-12 shrink-0 items-center gap-2 self-start rounded-[var(--radius-control)] px-2 font-semibold text-ink underline underline-offset-4 hover:bg-accent-soft/60"
          >
            <RotateCcw aria-hidden className="size-4" />
            Повернути розрахункові
          </button>
        )}
      </div>
      {!work.included && (
        <p className="rounded-[var(--radius-control)] bg-surface-2 px-3 py-2 text-small text-ink/80">Цю роботу вимкнено — суми не входять у бюджет.</p>
      )}

      {/* Column headings, shown only where the rows sit in columns. */}
      <div aria-hidden className="hidden grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_minmax(0,1fr)] gap-3 border-b border-border pb-2 text-small font-semibold text-ink/70 xl:grid">
        <span>Робота</span>
        <span>Кількість</span>
        <span>Матеріали, ₴ за од.</span>
        <span>Робота, ₴ за од.</span>
        <span className="text-right">Разом</span>
      </div>

      <ul className="flex flex-col gap-3 xl:gap-0">
        {work.items.map((item) => (
          <ItemRow key={item.key} item={item} roomName={roomName} region={region} livePrices={livePrices} editable={editable} onEdit={onEdit} />
        ))}
      </ul>

      <dl className="tabular flex flex-col gap-1.5 border-t border-border pt-3 text-body">
        <div className="flex justify-between gap-4">
          <dt className="text-ink/80">Матеріали</dt>
          <dd className="text-ink">{uah(materials)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-ink/80">Робота майстрів</dt>
          <dd className="text-ink">{uah(labour)}</dd>
        </div>
        <div className="flex justify-between gap-4">
          <dt className="text-ink/80">Додаткові витрати {Math.round(additionalPercent * 100)}%</dt>
          <dd className="text-ink">{uah(work.additional)}</dd>
        </div>
        <div className="flex justify-between gap-4 border-t border-border pt-1.5 font-bold">
          <dt className="text-ink">Разом за роботу</dt>
          <dd className="text-ink">{uah(work.exactTotal)}</dd>
        </div>
      </dl>
      <p className="text-small text-ink/70">У підсумках кімнати та бюджету суми округлено до 1 000 ₴.</p>
    </div>
  );
}

function ItemRow({
  item,
  roomName,
  region,
  livePrices,
  editable,
  onEdit,
}: {
  item: EstimateItem;
  roomName: string;
  region: RegionId;
  livePrices?: WorkItemsProps["livePrices"];
  editable: boolean;
  onEdit?: WorkItemsProps["onEdit"];
}) {
  // While typing, the row total previews the local values; the estimate updates on confirm.
  const [draft, setDraft] = React.useState<Partial<Record<ItemField, number>>>({});
  const [explain, setExplain] = React.useState(false);
  const explainId = `${React.useId()}-why`;
  const q = draft.quantity ?? item.quantity;
  const mp = draft.materialPrice ?? item.materialPrice;
  const lp = draft.labourPrice ?? item.labourPrice;
  const preview = [q, mp, lp].every((n) => Number.isFinite(n)) ? q * (mp + lp) : item.total;

  const fieldProps = (field: ItemField, label: string, max: number, suffix: string) => ({
    label: `${label}: ${item.label}, ${roomName}`,
    visibleLabel: label,
    value: item[field],
    calculated: item.calculated[field],
    suffix,
    max,
    disabled: !editable,
    onPreview: (v: number | undefined) => setDraft((d) => ({ ...d, [field]: v })),
    onCommit: (v: number | undefined) => {
      setDraft((d) => {
        const { [field]: _omit, ...rest } = d;
        void _omit;
        return rest;
      });
      onEdit?.(item, field, v);
    },
  });

  return (
    <li
      className={cn(
        "grid grid-cols-1 gap-3 rounded-[var(--radius-control)] border border-border p-3",
        "xl:grid-cols-[minmax(0,1.6fr)_repeat(3,minmax(0,1fr))_minmax(0,1fr)] xl:items-center xl:rounded-none xl:border-0 xl:border-b xl:px-0 xl:py-3",
      )}
    >
      <div className="min-w-0">
        <p className="font-semibold text-ink">{item.label}</p>
        <PriceOriginNote item={item} />
        <button
          type="button"
          aria-expanded={explain}
          aria-controls={explainId}
          onClick={() => setExplain((v) => !v)}
          className="mt-1 inline-flex min-h-11 items-center gap-1.5 whitespace-nowrap rounded-[var(--radius-control)] pr-2 text-small font-semibold text-accent-strong underline-offset-4 hover:underline"
        >
          <CircleHelp aria-hidden className="size-4 shrink-0" />
          {explain ? "Сховати" : "Звідки ця ціна?"}
          <span className="sr-only">: {item.label}, {roomName}</span>
        </button>
      </div>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 xl:contents">
        <ItemInput {...fieldProps("quantity", "Кількість", ITEM_LIMITS.quantity, item.unit)} decimals className="col-span-2 sm:col-span-1" />
        <ItemInput {...fieldProps("materialPrice", "Матеріали за од.", ITEM_LIMITS.price, "₴")} />
        <ItemInput {...fieldProps("labourPrice", "Робота за од.", ITEM_LIMITS.price, "₴")} />
      </div>
      <p className="tabular flex items-baseline justify-between gap-2 font-semibold text-ink xl:block xl:text-right">
        <span className="text-small font-normal text-ink/70 xl:hidden">Разом</span>
        {uah(preview)}
      </p>
      {explain && (
        <div className="xl:col-span-5 xl:pb-1">
          <PriceExplainer item={item} region={region} livePrices={livePrices} id={explainId} />
        </div>
      )}
    </li>
  );
}

interface ItemInputProps {
  label: string;
  visibleLabel: string;
  value: number;
  calculated: number;
  suffix: string;
  max: number;
  decimals?: boolean;
  disabled?: boolean;
  className?: string;
  onPreview: (v: number | undefined) => void;
  onCommit: (v: number | undefined) => void;
}

/** Compact number field. Confirms on blur or Enter; Escape restores the saved value. */
function ItemInput({ label, visibleLabel, value, calculated, suffix, max, decimals, disabled, className, onPreview, onCommit }: ItemInputProps) {
  const id = React.useId();
  const show = (n: number) => (decimals ? qty(n) : String(Math.round(n)));
  const [text, setText] = React.useState(show(value));
  const [error, setError] = React.useState<string | null>(null);
  React.useEffect(() => setText(show(value)), [value]); // eslint-disable-line react-hooks/exhaustive-deps

  const parse = (raw: string) => {
    const n = parseNumber(raw);
    if (n === undefined) return { ok: true as const, value: undefined };
    if (!Number.isFinite(n) || n < 0 || n > max) return { ok: false as const };
    return { ok: true as const, value: decimals ? Math.round(n * 10) / 10 : Math.round(n) };
  };
  const commit = () => {
    // Leaving the field untouched never counts as an edit (prices may have kopiykas the field rounds).
    if (text === show(value)) {
      onPreview(undefined);
      return;
    }
    const r = parse(text);
    if (!r.ok) return;
    // An empty field means "use the calculated value".
    const next = r.value === undefined ? calculated : r.value;
    setText(show(next));
    if (next !== value) onCommit(next === calculated ? undefined : next);
    else onPreview(undefined);
  };

  return (
    <div className={cn("flex min-w-0 flex-col gap-1", className)}>
      <label htmlFor={id} className="text-small font-medium text-ink/75 xl:sr-only">
        {visibleLabel}
        <span className="sr-only">{label.slice(visibleLabel.length)}</span>
      </label>
      <div className="relative">
        <input
          id={id}
          type="text"
          inputMode={decimals ? "decimal" : "numeric"}
          autoComplete="off"
          value={text}
          disabled={disabled}
          aria-invalid={error ? true : undefined}
          aria-describedby={error ? `${id}-err` : undefined}
          onChange={(e) => {
            setText(e.target.value);
            const r = parse(e.target.value);
            setError(r.ok ? null : `Від 0 до ${new Intl.NumberFormat("uk-UA").format(max)}`);
            if (r.ok) onPreview(r.value ?? calculated);
          }}
          onBlur={commit}
          onKeyDown={(e) => {
            if (e.key === "Enter") {
              e.preventDefault();
              commit();
            } else if (e.key === "Escape") {
              setText(show(value));
              setError(null);
              onPreview(undefined);
            }
          }}
          className={cn(
            "tabular h-12 w-full min-w-0 rounded-[var(--radius-control)] border bg-surface pl-2.5 text-ink transition-[border-color,box-shadow] focus:border-ink focus:shadow-[inset_0_0_0_1px_var(--color-ink)] disabled:bg-surface-2 disabled:text-ink/60",
            suffix.length > 2 ? "pr-14" : "pr-8",
            error ? "border-danger" : value !== calculated ? "border-warning" : "border-ink/35",
          )}
        />
        <span aria-hidden className="pointer-events-none absolute inset-y-0 right-2.5 flex items-center text-small text-ink/60">
          {suffix}
        </span>
      </div>
      {error && (
        <p id={`${id}-err`} role="alert" className="text-small font-medium text-danger">
          {error}
        </p>
      )}
    </div>
  );
}

const originText = (o: ItemPriceOrigin) =>
  o.kind === "user"
    ? "ваша ціна"
    : o.kind === "demo"
      ? o.missingMaterials?.length || o.mixedSpecs?.length
        ? "демо-ціна, бракує даних про матеріали"
        : "демо-ціна"
      : o.materials?.length
        ? `товари з магазинів, ${o.updatedAt ? formatDate(o.updatedAt) : ""}`
        : `${o.aggregate === "median" && o.count ? `медіана ${o.count} джерел` : o.sourceName}${o.updatedAt ? `, ${formatDate(o.updatedAt)}` : ""}${o.city === "ukraine" ? " (середня по Україні)" : ""}`;

/** Demo prices stand out on every row, so a real-looking number is never mistaken for a quote. */
const OriginText = ({ o }: { o: ItemPriceOrigin }) =>
  o.kind === "demo" ? <span className="font-semibold text-warning">{originText(o)}</span> : <>{originText(o)}</>;

/** Where this row's prices came from, in plain words. */
function PriceOriginNote({ item }: { item: EstimateItem }) {
  const hasMaterial = ITEM_BY_KEY[item.key]?.material ?? true;
  const m = item.origin.material;
  const l = item.origin.labour;
  const stale = (hasMaterial && m.stale) || l.stale;
  const same = !hasMaterial || (m.kind === l.kind && m.sourceName === l.sourceName && m.updatedAt === l.updatedAt);
  return (
    <p className="text-small text-ink/70">
      {item.edited && <span className="font-semibold text-warning">Змінено вами. </span>}
      {item.appliedTips?.length ? (
        <span className="font-semibold text-accent-strong">
          Враховано пораду: {item.appliedTips.map((id) => TIP_BY_ID[id]?.title ?? id).join("; ")}.{" "}
        </span>
      ) : null}
      {same ? (
        <span>
          Ціна: <OriginText o={l} />
        </span>
      ) : (
        <span>
          Матеріали: <OriginText o={m} />; робота: <OriginText o={l} />
        </span>
      )}
      {stale && <span className="font-semibold text-warning">, може бути застарілою</span>}
    </p>
  );
}
