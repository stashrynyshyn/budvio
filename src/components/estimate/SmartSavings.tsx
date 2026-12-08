"use client";

import * as React from "react";
import { BadgeCheck, ChevronDown, Info, ShieldAlert } from "lucide-react";
import type { Estimate, TipResult, TipRisk } from "@/lib/types";
import { TIP_BY_ID, relevantDoNotSave } from "@/lib/savings";
import { roomName } from "@/lib/options";
import { formatUAH } from "@/lib/format";
import { cn } from "@/lib/utils";

const RISK: Record<TipRisk, { label: string; className: string }> = {
  low: { label: "Низький ризик", className: "bg-accent-soft text-accent-strong" },
  medium: { label: "Середній ризик", className: "bg-warning-soft text-warning" },
  high: { label: "Високий ризик", className: "bg-danger-soft text-danger" },
};
const FIRST_VISIBLE = 6;

/** Rounded to 100 ₴: tip savings are estimates, not exact quotes. */
const approx = (n: number) => (n < 50 ? "менше 100 ₴" : formatUAH(Math.round(n / 100) * 100));

/** Computed tips first (largest saving first), then tips without prices, then advice. */
function order(tips: TipResult[]): TipResult[] {
  const rank = (t: TipResult) => (t.status === "computed" ? 0 : t.status === "no-prices" ? 1 : 2);
  return tips
    .map((t, i) => ({ t, i }))
    .sort((a, b) => rank(a.t) - rank(b.t) || (b.t.saving ?? 0) - (a.t.saving ?? 0) || a.i - b.i)
    .map(({ t }) => t);
}

interface SmartSavingsProps {
  estimate: Estimate;
  onToggleTip: (id: string, selected: boolean) => void;
  onClearTips: () => void;
}

/** «Розумна економія»: tips that fit this estimate, with honest savings. */
export function SmartSavings({ estimate: e, onToggleTip, onClearTips }: SmartSavingsProps) {
  const [showAll, setShowAll] = React.useState(false);
  const tips = React.useMemo(() => order((e.savings ?? []).filter((t) => TIP_BY_ID[t.id])), [e.savings]);
  const selected = tips.filter((t) => t.selected);
  const selectedComputed = selected.filter((t) => t.status === "computed");
  const saved = selectedComputed.reduce((s, t) => s + (t.saving ?? 0), 0);
  const anyComputed = tips.some((t) => t.status === "computed");
  const visible = showAll ? tips : tips.slice(0, FIRST_VISIBLE);

  const itemKeys = React.useMemo(
    () => new Set(e.rooms.flatMap((r) => r.works.filter((w) => w.included).flatMap((w) => w.items.filter((it) => it.quantity > 0).map((it) => it.key)))),
    [e.rooms],
  );
  const mustKeep = relevantDoNotSave(e.rooms.map((r) => r.room), itemKeys);
  const roomsById = new Map(e.rooms.map((r) => [r.room.id, r.room]));

  if (!tips.length) return null;

  return (
    <section aria-labelledby="savings-title" className="flex flex-col gap-6">
      <div className="flex flex-col gap-2">
        <h2 id="savings-title" className="text-h2 text-ink">
          Розумна економія
        </h2>
        <p className="text-body text-ink/75">
          Ми підібрали лише ті поради, що підходять до ваших кімнат, робіт і параметрів. Оберіть те, що вам підходить, — і
          подивіться, як зміниться кошторис.
        </p>
      </div>

      {!anyComputed && (
        <div className="flex gap-3 border-l-2 border-warning py-1 pl-4">
          <Info aria-hidden className="mt-0.5 size-5 shrink-0 text-warning" />
          <p className="text-small text-ink/85">
            <span className="font-semibold text-ink">Суми економії не показуємо.</span> У каталозі поки немає перевірених цін, з
            якими можна чесно порівняти варіанти, а на демо-цінах економія була б вигаданою. Поради все одно можна обрати — як
            план для розмови з майстром.
          </p>
        </div>
      )}

      <div
        className="flex flex-col gap-3 border-y border-ink/25 py-5 sm:flex-row sm:items-center sm:justify-between sm:p-6"
        aria-live="polite"
      >
        <div className="flex min-w-0 flex-col gap-1">
          <p className="text-small text-ink/70">
            {selected.length ? `Обрано порад: ${selected.length} з ${tips.length}` : `Доступно порад: ${tips.length}`}
          </p>
          {selectedComputed.length > 0 ? (
            <p className="figure text-[1.75rem] leading-tight text-ink">
              Економія ≈ {approx(saved)}
              <span className="mt-1 block text-small font-normal text-ink/70">
                Бюджет із порадами: {formatUAH(e.budget)}, пораховано за перевіреними цінами
              </span>
            </p>
          ) : (
            <p className="text-body font-semibold text-ink">
              {selected.length ? "Обрані поради враховано як план — без суми" : "Оберіть поради, щоб врахувати їх у плані"}
            </p>
          )}
          {selected.length > selectedComputed.length && selectedComputed.length > 0 && (
            <p className="text-small text-ink/70">
              Для {selected.length - selectedComputed.length} з обраних порад суму не рахуємо — немає цін для порівняння.
            </p>
          )}
        </div>
        {selected.length > 0 && (
          <button
            type="button"
            onClick={onClearTips}
            className="inline-flex min-h-12 shrink-0 items-center justify-center rounded-[var(--radius-control)] border border-border-strong px-4 font-semibold text-ink hover:bg-surface-2"
          >
            Зняти всі поради
          </button>
        )}
      </div>

      <ul className="flex flex-col gap-4">
        {visible.map((t) => (
          <TipCard key={t.id} result={t} roomNames={tipRooms(t, roomsById)} onToggle={(v) => onToggleTip(t.id, v)} />
        ))}
      </ul>
      {tips.length > FIRST_VISIBLE && (
        <button
          type="button"
          aria-expanded={showAll}
          onClick={() => setShowAll((v) => !v)}
          className="inline-flex min-h-12 items-center justify-center gap-2 self-start rounded-[var(--radius-control)] border border-border-strong bg-surface px-5 font-semibold text-ink hover:bg-surface-2"
        >
          <ChevronDown aria-hidden className={cn("size-5 transition-transform", showAll && "rotate-180")} />
          {showAll ? "Показати менше" : `Показати ще ${tips.length - FIRST_VISIBLE}`}
        </button>
      )}

      {mustKeep.length > 0 && (
        <div aria-labelledby="no-save-title" role="region" className="flex flex-col gap-5 rounded-[var(--radius-card)] bg-surface-2 p-6 sm:p-7">
          <div>
            <h3 id="no-save-title" className="text-h3 font-semibold text-ink">
              На чому не можна економити
            </h3>
            <p className="mt-2 text-body text-ink/75">Економія тут обходиться дорожче: переробка, протікання чи небезпека.</p>
          </div>
          <ul className="grid gap-4 md:grid-cols-2">
            {mustKeep.map((d) => (
              <li key={d.id} className="flex gap-3">
                <ShieldAlert aria-hidden className="mt-0.5 size-5 shrink-0 text-accent-strong" />
                <p className="text-body text-ink">
                  <span className="font-semibold">{d.title}.</span> <span className="text-ink/80">{d.why}</span>
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

function tipRooms(t: TipResult, byId: Map<string, Estimate["rooms"][number]["room"]>): string | null {
  const tip = TIP_BY_ID[t.id];
  if (!tip.rooms && !tip.needItems && !tip.effect) return null;
  const names = [...new Set(t.roomIds.map((id) => byId.get(id)).filter(Boolean).map((r) => roomName(r!)))];
  return names.length ? names.join(", ") : null;
}

function TipCard({ result: t, roomNames, onToggle }: { result: TipResult; roomNames: string | null; onToggle: (v: boolean) => void }) {
  const tip = TIP_BY_ID[t.id];
  const id = React.useId();
  const risk = RISK[tip.risk];
  return (
    <li
      className={cn(
        "flex flex-col gap-4 rounded-[var(--radius-card)] border bg-surface p-5 transition-[border-color,box-shadow] duration-200 sm:p-6",
        t.selected ? "border-ink shadow-[inset_0_0_0_1px_var(--color-ink)]" : "border-ink/15",
      )}
    >
      <div className="flex flex-wrap items-start justify-between gap-x-4 gap-y-2">
        <div className="flex min-w-0 flex-col gap-1">
          <h3 id={`${id}-title`} className="text-lead font-bold text-ink">
            {tip.title}
          </h3>
          <p className="text-small text-ink/70">{roomNames ?? "Для всього ремонту"}</p>
        </div>
        <span className={cn("inline-flex shrink-0 items-center rounded-[2px] px-2.5 py-1 text-small font-semibold", risk.className)}>
          {risk.label}
        </span>
      </div>

      {t.compare?.length ? (
        <div className="flex flex-col gap-1 rounded-[var(--radius-control)] bg-surface-2 px-4 py-3 text-small text-ink">
          <p className="font-semibold">Інші характеристики матеріалів — це не рівноцінна заміна:</p>
          <ul className="flex flex-col gap-1">
            {t.compare.map((c) => (
              <li key={c.label}>
                <span className="font-semibold">{c.label}:</span> {c.from || "—"} → {c.to}
              </li>
            ))}
          </ul>
        </div>
      ) : null}

      <dl className="grid gap-3 md:grid-cols-3 md:gap-5">
        <div className="flex flex-col gap-1">
          <dt className="text-small font-semibold text-ink">Що змінити</dt>
          <dd className="text-body text-ink/85">{tip.change}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-small font-semibold text-ink">Чому це вигідно</dt>
          <dd className="text-body text-ink/85">{tip.why}</dd>
        </div>
        <div className="flex flex-col gap-1">
          <dt className="text-small font-semibold text-ink">Можливі недоліки</dt>
          <dd className="text-body text-ink/85">{tip.downsides}</dd>
        </div>
      </dl>

      <div className="flex flex-col gap-3 border-t border-border pt-4 sm:flex-row sm:items-center sm:justify-between">
        <label className="inline-flex min-h-12 cursor-pointer items-center gap-3 font-semibold text-ink">
          <input
            type="checkbox"
            checked={t.selected}
            onChange={(ev) => onToggle(ev.target.checked)}
            aria-describedby={`${id}-saving`}
            className="size-5 shrink-0 cursor-pointer accent-[var(--color-primary)]"
          />
          <span>
            Врахувати в плані<span className="sr-only">: {tip.title}</span>
          </span>
        </label>
        <p id={`${id}-saving`} className="text-small text-ink/75 sm:text-right">
          {t.status === "computed" ? (
            <span className="inline-flex items-center gap-1.5 font-semibold text-accent-strong">
              <BadgeCheck aria-hidden className="size-4" />
              {t.selected ? `Враховано: −${approx(t.saving ?? 0)}` : `Можлива економія ≈ ${approx(t.saving ?? 0)}`}
            </span>
          ) : t.status === "no-prices" ? (
            "Суму не рахуємо: немає перевірених цін для порівняння"
          ) : (
            "Порада без суми: ефект залежить від домовленостей"
          )}
        </p>
      </div>
    </li>
  );
}
