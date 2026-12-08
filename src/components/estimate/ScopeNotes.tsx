import { Check, X } from "lucide-react";
import type { Estimate } from "@/lib/types";
import { GROUP_LABELS, GROUP_WORKS, NOT_INCLUDED } from "@/lib/options";

/** Block 4: what the estimate includes — derived from the groups actually present. */
export function IncludedWorks({ estimate: e }: { estimate: Estimate }) {
  return (
    <section aria-labelledby="included-title" className="flex flex-col gap-5">
      <h2 id="included-title" className="text-h2 text-ink">
        Що враховано
      </h2>
      <ul className="flex flex-col gap-4">
        {e.groups.map((g) => (
          <li key={g.group} className="flex gap-3">
            <Check aria-hidden className="mt-1 size-5 shrink-0 text-accent-strong" strokeWidth={2.5} />
            <p className="text-body text-ink">
              <span className="font-semibold">{GROUP_LABELS[g.group].label}.</span>{" "}
              <span className="text-ink/80">{GROUP_WORKS[g.group]}.</span>
            </p>
          </li>
        ))}
        {e.input.condition === "shell" && (
          <li className="flex gap-3">
            <X aria-hidden className="mt-1 size-5 shrink-0 text-muted" strokeWidth={2.5} />
            <p className="text-body text-ink/80">Демонтажу немає: у житлі без ремонту нічого знімати.</p>
          </li>
        )}
      </ul>
    </section>
  );
}

/** Block 5: what the model does not price at all. */
export function ExcludedCosts() {
  return (
    <section aria-labelledby="excluded-title" className="out-of-scope flex flex-col gap-5 p-6 sm:p-8">
      <div>
        <h2 id="excluded-title" className="text-h2 text-ink">
          Що не враховано
        </h2>
        <p className="mt-2 text-body text-ink/75">Ці витрати залежать від ваших рішень — заплануйте їх окремо.</p>
      </div>
      <ul className="grid gap-3 sm:grid-cols-2">
        {NOT_INCLUDED.map((t) => (
          <li key={t} className="flex gap-3 text-body text-ink">
            <X aria-hidden className="mt-1 size-4 shrink-0 text-muted" strokeWidth={2.5} />
            {t}
          </li>
        ))}
      </ul>
    </section>
  );
}

/** How the numbers were produced, in plain words. */
export function Assumptions({ estimate: e }: { estimate: Estimate }) {
  return (
    <section aria-labelledby="assumptions-title" className="flex flex-col gap-4">
      <h2 id="assumptions-title" className="font-sans text-h3 font-medium text-ink">
        Як ми рахували
      </h2>
      <ul className="flex list-disc flex-col gap-2 pl-5 text-body text-ink/85 marker:text-accent-strong">
        {e.assumptions.map((a) => (
          <li key={a}>{a}</li>
        ))}
      </ul>
    </section>
  );
}
