import { describe, expect, it } from "vitest";
import { DEMO_CATALOG } from "../mock-catalog";
import { calculateEstimate, setItemOverride, toggleExclusion } from "../calculate";
import { ITEM_DEFINITIONS, createPriceBook, type CatalogEntry } from "../price-catalog";
import { DO_NOT_SAVE, SAVINGS_TIPS, TIP_BY_ID, relevantDoNotSave } from "../savings";
import { inputSchema } from "../validation";
import { sanitizeEstimates } from "../persistence";
import { typicalLayout } from "../layouts";
import type { CalculatorInput, Estimate, MaterialLevel } from "../types";

const NOW = new Date("2026-10-21T12:00:00Z");
const rooms = typicalLayout(54, 2, "apartment").map((r, i) => ({ ...r, id: `r${i}` }));
const base: CalculatorInput = {
  propertyType: "apartment",
  region: "kyiv",
  area: 54,
  condition: "needs-full",
  repairType: "capital",
  materialLevel: "premium",
  layoutMode: "typical",
  roomCount: 2,
  rooms,
};

// Fixture values are arbitrary test numbers, not prices.
const LEVEL_PRICE: Record<MaterialLevel, number> = { economy: 100, standard: 200, premium: 300 };
const src = { name: "Тестове джерело" };
function fullEntries(): CatalogEntry[] {
  const out: CatalogEntry[] = [];
  for (const d of ITEM_DEFINITIONS) {
    out.push({ item: d.key, city: "kyiv", unit: d.unit, materialPrice: null, labourPrice: 150, source: src, updatedAt: "2026-10-01", verified: true });
    if (d.material) {
      for (const level of ["economy", "standard", "premium"] as const) {
        out.push({ item: d.key, city: "kyiv", level, unit: d.unit, materialPrice: LEVEL_PRICE[level], labourPrice: null, source: src, updatedAt: "2026-10-01", verified: true });
      }
    }
  }
  return out;
}
const book = (entries: CatalogEntry[]) => createPriceBook({ version: 1, currency: "UAH", maxAgeDays: 180, entries });
const FULL = book(fullEntries());
const EMPTY = book([]);
const calc = (i: CalculatorInput = base, b = FULL) => calculateEstimate(i, "t", DEMO_CATALOG, NOW, b);
const tip = (e: Estimate, id: string) => e.savings?.find((t) => t.id === id);
const allItems = (e: Estimate) => e.rooms.flatMap((r) => r.works.flatMap((w) => w.items.map((it) => ({ room: r.room, it }))));

describe("tip base", () => {
  it("has 20 complete tips with unique ids", () => {
    expect(SAVINGS_TIPS).toHaveLength(20);
    expect(new Set(SAVINGS_TIPS.map((t) => t.id)).size).toBe(20);
    for (const t of SAVINGS_TIPS) {
      for (const field of [t.title, t.change, t.why, t.downsides]) expect(field.trim().length).toBeGreaterThan(10);
      expect(["low", "medium", "high"]).toContain(t.risk);
    }
  });
  it("only references known items", () => {
    const known = new Set(ITEM_DEFINITIONS.map((d) => d.key));
    for (const t of SAVINGS_TIPS) {
      for (const k of t.needItems ?? []) expect(known.has(k)).toBe(true);
      const e = t.effect;
      if (!e) continue;
      const keys =
        e.type === "remove" || e.type === "levelDown" ? e.items : e.type === "scale" ? e.items.map((x) => x.key) : e.type === "replacePart" ? [e.from, e.to] : [];
      for (const k of keys) expect(known.has(k)).toBe(true);
    }
  });
  it("has a do-not-save list", () => {
    expect(DO_NOT_SAVE.length).toBeGreaterThanOrEqual(5);
  });
});

describe("relevance", () => {
  it("shows only tips that fit the rooms and parameters", () => {
    const e = calc();
    const ids = new Set(e.savings!.map((t) => t.id));
    expect(ids.has("bath-tile-wet-zone")).toBe(true);
    expect(ids.has("balcony-later")).toBe(true);
    // No toilet in a 2-room typical layout.
    expect(ids.has("toilet-tile-partial")).toBe(false);
    // Room ids point only at matching rooms.
    const bath = tip(e, "bath-tile-wet-zone")!;
    expect(bath.roomIds.map((id) => rooms.find((r) => r.id === id)!.kind)).toEqual(["bathroom"]);
  });
  it("premium-only tips disappear on the standard level", () => {
    const e = calc({ ...base, materialLevel: "standard" });
    expect(tip(e, "tile-standard-level")).toBeUndefined();
    expect(tip(e, "fixtures-mid-range")).toBeUndefined();
    expect(tip(e, "wall-paint-level")).toBeDefined();
  });
  it("economy level gets no 'cheaper level' tips", () => {
    const e = calc({ ...base, materialLevel: "economy" });
    for (const id of ["tile-standard-level", "wall-paint-level", "ceiling-paint-economy", "skirting-simple", "floor-covering-level"]) {
      expect(tip(e, id)).toBeUndefined();
    }
  });
  it("screed and plaster tips do not apply to a bare shell", () => {
    const e = calc({ ...base, condition: "shell", repairType: "full" });
    expect(tip(e, "screed-only-where-needed")).toBeUndefined();
    expect(tip(e, "keep-good-plaster")).toBeUndefined();
  });
  it("cosmetic repair gets no capital-only advice", () => {
    const e = calc({ ...base, repairType: "cosmetic", condition: "needs-cosmetic" });
    expect(tip(e, "buy-rough-materials")).toBeUndefined();
    expect(tip(e, "phased-repair")).toBeUndefined();
    expect(tip(e, "compare-estimates")).toBeDefined();
  });
  it("a switched-off work makes its tip irrelevant", () => {
    const bath = rooms.find((r) => r.kind === "bathroom")!;
    const e = calc({ ...base, exclusions: toggleExclusion(undefined, bath.id, "walls", false) });
    expect(tip(e, "bath-tile-wet-zone")).toBeUndefined();
  });
  it("without rooms only general advice is shown", () => {
    const e = calc({ ...base, layoutMode: "skip", rooms: [] });
    expect(e.savings!.length).toBeGreaterThan(0);
    for (const t of e.savings!) expect(t.status).toBe("advice");
  });
  it("do-not-save list follows the rooms", () => {
    const keys = new Set(["electrical:cable"]);
    const dry = [{ id: "a", kind: "bedroom" as const, area: 10 }];
    const ids = relevantDoNotSave(dry, keys).map((d) => d.id);
    expect(ids).toContain("electric");
    expect(ids).not.toContain("waterproofing");
    expect(relevantDoNotSave(rooms, keys).map((d) => d.id)).toContain("waterproofing");
  });
});

describe("without comparable prices", () => {
  it("never invents a saving and does not change the budget", () => {
    const plain = calc(base, EMPTY);
    for (const t of plain.savings!) {
      expect(t.saving).toBeUndefined();
      expect(["no-prices", "advice"]).toContain(t.status);
    }
    const all = plain.savings!.map((t) => t.id);
    const chosen = calc({ ...base, savings: all }, EMPTY);
    expect(chosen.budget).toBe(plain.budget);
    expect(chosen.savings!.every((t) => t.selected)).toBe(true);
    expect(allItems(chosen).some(({ it }) => it.appliedTips?.length)).toBe(false);
  });
  it("a level change needs a catalog row for the current level", () => {
    // Only level-less rows: no like-for-like comparison of levels is possible.
    const merged: CatalogEntry[] = ITEM_DEFINITIONS.map((d) => ({
      item: d.key, city: "kyiv", unit: d.unit, materialPrice: d.material ? 200 : null, labourPrice: 150, source: src, updatedAt: "2026-10-01", verified: true,
    }));
    const e = calc(base, book(merged));
    expect(tip(e, "wall-paint-level")!.status).toBe("no-prices");
    expect(tip(e, "wall-paint-level")!.saving).toBeUndefined();
    // Quantity tips are comparable with verified prices.
    expect(tip(e, "plan-sockets")!.status).toBe("computed");
  });
});

describe("with verified prices", () => {
  it("computes savings for unselected tips without changing the estimate", () => {
    const e = calc();
    const t = tip(e, "wall-paint-level")!;
    expect(t.status).toBe("computed");
    expect(t.selected).toBe(false);
    expect(t.saving).toBeGreaterThan(0);
    expect(allItems(e).some(({ it }) => it.appliedTips?.length)).toBe(false);
  });
  it("selecting a tip lowers the budget by its saving", () => {
    const plain = calc();
    const t = tip(plain, "wall-paint-level")!;
    const chosen = calc({ ...base, savings: ["wall-paint-level"] });
    expect(tip(chosen, "wall-paint-level")!.selected).toBe(true);
    const exact = (e: Estimate) => e.rooms.reduce((s, r) => s + r.works.reduce((w, x) => w + (x.included ? x.exactTotal : 0), 0), 0);
    expect(exact(plain) - exact(chosen)).toBeCloseTo(t.saving!, 6);
    expect(chosen.budget).toBeLessThan(plain.budget);
    const changed = allItems(chosen).filter(({ it }) => it.appliedTips?.includes("wall-paint-level"));
    expect(changed.length).toBeGreaterThan(0);
    for (const { room, it } of changed) {
      expect(["living", "bedroom", "kids", "other"]).toContain(room.kind);
      expect(it.materialPrice).toBe(LEVEL_PRICE.economy);
      expect(it.origin.material.level).toBe("economy");
    }
  });
  it("replaces part of the bathroom tile with paint, keeping the area", () => {
    const plain = calc();
    const chosen = calc({ ...base, savings: ["bath-tile-wet-zone"] });
    const bathItems = (e: Estimate) => e.rooms.find((r) => r.room.kind === "bathroom")!.works.find((w) => w.area === "walls")!.items;
    const before = bathItems(plain);
    const after = bathItems(chosen);
    const area = (xs: typeof before, k: string) => xs.filter((x) => x.key === k).reduce((s, x) => s + x.quantity, 0);
    expect(area(after, "walls:tiles") + area(after, "walls:paint")).toBeCloseTo(area(before, "walls:tiles") + area(before, "walls:paint"), 1);
    expect(area(after, "walls:paint")).toBeGreaterThan(0);
    expect(chosen.budget).toBeLessThanOrEqual(plain.budget);
  });
  it("totals stay consistent with many tips selected", () => {
    const all = SAVINGS_TIPS.map((t) => t.id);
    const e = calc({ ...base, savings: all });
    expect(e.rooms.reduce((s, r) => s + r.amount, 0)).toBe(e.budget);
    expect(e.groups.reduce((s, g) => s + g.amount, 0)).toBe(e.budget);
    for (const t of e.savings!) if (t.saving !== undefined) expect(t.saving).toBeGreaterThanOrEqual(0);
    expect(e.budget).toBeLessThan(calc().budget);
  });
  it("the user's own edit wins over a tip", () => {
    const plain = calc();
    const living = plain.rooms.find((r) => r.room.kind === "living")!;
    const paint = living.works.find((w) => w.area === "walls")!.items.find((x) => x.key === "walls:paint")!;
    const overrides = setItemOverride(undefined, living.room.id, paint, "materialPrice", 250);
    const e = calc({ ...base, itemOverrides: overrides, savings: ["wall-paint-level"] });
    const it = e.rooms.find((r) => r.room.id === living.room.id)!.works.find((w) => w.area === "walls")!.items.find((x) => x.key === "walls:paint")!;
    expect(it.materialPrice).toBe(250);
    expect(it.appliedTips).toBeUndefined();
  });
  it("ignores unknown tip ids", () => {
    const e = calc({ ...base, savings: ["no-such-tip"] });
    expect(e.budget).toBe(calc().budget);
    expect(TIP_BY_ID["no-such-tip"]).toBeUndefined();
  });
});

describe("storage", () => {
  it("validates and keeps selected tips", () => {
    expect(inputSchema.safeParse({ ...base, savings: ["wall-paint-level"] }).success).toBe(true);
    expect(inputSchema.safeParse({ ...base, savings: [""] }).success).toBe(false);
    const e = calculateEstimate({ ...base, savings: ["plan-sockets"] }, "k", undefined, NOW);
    const out = sanitizeEstimates({ k: { ...e, engineVersion: 1 } });
    expect(out.k.input.savings).toEqual(["plan-sockets"]);
    expect(out.k.savings?.find((t) => t.id === "plan-sockets")?.selected).toBe(true);
  });
});
