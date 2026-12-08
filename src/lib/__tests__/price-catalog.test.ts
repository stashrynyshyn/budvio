import { describe, expect, it } from "vitest";
import exampleJson from "../../../prices/examples/kyiv.example.json";
import sourcesExample from "../../../prices/examples/sources.example.json";
import { DEMO_CATALOG } from "../mock-catalog";
import { calculateEstimate, setItemOverride } from "../calculate";
import {
  CITY_FILES,
  DEFAULT_PRICE_BOOK,
  ITEM_DEFINITIONS,
  LIVE_POLICY,
  OPEN_POLICY,
  isLiveRegion,
  createPriceBook,
  findPrice,
  median,
  recordId,
  sourcesFileSchema,
  type CatalogEntry,
  type PriceRecordData,
} from "../price-catalog";
import { migrateItemKeys, sanitizePersisted } from "../persistence";
import { csvToRecords, mergeRecords } from "../../../scripts/price-csv";
import { fileAdapter } from "../../../scripts/price-adapters/file";
import { mkdtempSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import path from "node:path";
import { typicalLayout } from "../layouts";
import type { CalculatorInput, Estimate } from "../types";

const NOW = new Date("2026-10-21T12:00:00Z");
const rooms = typicalLayout(54, 2, "apartment").map((r, i) => ({ ...r, id: `r${i}` }));
const input: CalculatorInput = {
  propertyType: "apartment",
  region: "kyiv",
  area: 54,
  condition: "needs-full",
  repairType: "capital",
  materialLevel: "standard",
  layoutMode: "typical",
  roomCount: 2,
  rooms,
};
// Fixture values are arbitrary test numbers, not prices.
const entry = (p: Partial<CatalogEntry>): CatalogEntry => ({
  item: "floor:screed",
  city: "kyiv",
  unit: "м²",
  materialPrice: 100,
  labourPrice: 200,
  source: { name: "Тестове джерело" },
  updatedAt: "2026-10-01",
  verified: true,
  ...p,
});
const book = (entries: CatalogEntry[], maxAgeDays = 180) =>
  createPriceBook({ version: 1, currency: "UAH", maxAgeDays, entries });
const calc = (b = book([]), i: CalculatorInput = input) => calculateEstimate(i, "t", DEMO_CATALOG, NOW, b);
const items = (e: Estimate) => e.rooms.flatMap((r) => r.works.flatMap((w) => w.items.map((it) => ({ room: r.room, it }))));
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

describe("shipped catalog files", () => {
  it("city catalogs are valid; Kyiv and national are empty; every Lviv price is sourced and dated", () => {
    expect(Object.keys(CITY_FILES)).toEqual(expect.arrayContaining(["kyiv.json", "lviv.json"]));
    expect(DEFAULT_PRICE_BOOK.problems).toEqual([]);
    expect(DEFAULT_PRICE_BOOK.allRecords.filter((r) => r.city !== "lviv")).toEqual([]);
    for (const r of DEFAULT_PRICE_BOOK.allRecords) {
      expect(r.city).toBe("lviv");
      expect(r.source.url).toMatch(/^https:\/\//);
      expect(r.checkedAt).toMatch(/^\d{4}-\d{2}-\d{2}$/);
      expect(r.verified).toBe(true);
    }
  });
  it("the example parses but none of its records is used", () => {
    const b = createPriceBook(exampleJson);
    expect(b.problems).toEqual([]);
    expect(b.allRecords.length).toBe(3);
    expect(b.records).toEqual([]);
  });
  it("source registry files are valid", () => {
    expect(sourcesFileSchema.safeParse(sourcesExample).success).toBe(true);
  });
  it("registry keys are unique", () => {
    expect(new Set(ITEM_DEFINITIONS.map((d) => d.key)).size).toBe(ITEM_DEFINITIONS.length);
  });
});

describe("without verified prices", () => {
  it("everything is demo and labelled so", () => {
    const e = calc();
    expect(e.priceSource.isDemo).toBe(true);
    expect(e.priceCoverage!.catalogParts).toBe(0);
    expect(items(e).every(({ it }) => it.origin.labour.kind === "demo")).toBe(true);
    expect(e.assumptions[0]).toContain("демонстраційного");
  });
});

describe("lookup", () => {
  it("uses a verified city price and records its source", () => {
    const e = calc(book([entry({})]));
    const screed = items(e).find(({ it }) => it.key === "floor:screed")!.it;
    expect(screed.materialPrice).toBe(100);
    expect(screed.labourPrice).toBe(200);
    expect(screed.origin.labour).toMatchObject({ kind: "catalog", sourceName: "Тестове джерело", city: "kyiv", updatedAt: "2026-10-01" });
    expect(e.priceSource.id).toBe("mixed");
    expect(e.priceCoverage!.catalogParts).toBeGreaterThan(0);
    expect(sum(e.groups.map((g) => g.amount))).toBe(e.budget);
    expect(sum(e.rooms.map((r) => r.amount))).toBe(e.budget);
  });

  it("falls back from the city to the national average, then to demo", () => {
    const b = book([entry({ city: "ukraine", labourPrice: 300 })]);
    expect(findPrice(b, "floor:screed", "labourPrice", "lviv", "standard", NOW)?.origin.city).toBe("ukraine");
    expect(findPrice(b, "floor:screed", "labourPrice", "unspecified", "standard", NOW)?.value).toBe(300);
    expect(findPrice(b, "walls:paint", "labourPrice", "lviv", "standard", NOW)).toBeNull();
  });

  it("prefers the city over the national average", () => {
    const b = book([entry({ city: "ukraine", labourPrice: 300 }), entry({ labourPrice: 250 })]);
    expect(findPrice(b, "floor:screed", "labourPrice", "kyiv", "standard", NOW)?.value).toBe(250);
  });

  it("matches material prices to the chosen level", () => {
    const b = book([
      entry({ level: "economy", materialPrice: 50, labourPrice: null }),
      entry({ level: "premium", materialPrice: 500, labourPrice: null }),
      entry({ materialPrice: 150, labourPrice: null, city: "ukraine" }),
    ]);
    expect(findPrice(b, "floor:screed", "materialPrice", "kyiv", "premium", NOW)?.value).toBe(500);
    expect(findPrice(b, "floor:screed", "materialPrice", "kyiv", "standard", NOW)?.value).toBe(150);
  });

  it("uses demo for a missing part and says so per part", () => {
    const e = calc(book([entry({ materialPrice: null })]));
    const screed = items(e).find(({ it }) => it.key === "floor:screed")!.it;
    expect(screed.origin.labour.kind).toBe("catalog");
    expect(screed.origin.material.kind).toBe("demo");
  });

  it("the user's own price wins over the catalog", () => {
    const e0 = calc(book([entry({})]));
    const s = items(e0).find(({ it }) => it.key === "floor:screed")!;
    const ov = setItemOverride(undefined, s.room.id, s.it, "labourPrice", 999);
    const e = calc(book([entry({})]), { ...input, itemOverrides: ov });
    const screed = items(e).find(({ room, it }) => room.id === s.room.id && it.key === "floor:screed")!.it;
    expect(screed.labourPrice).toBe(999);
    expect(screed.origin.labour.kind).toBe("user");
  });

  it("flags prices older than maxAgeDays", () => {
    const e = calc(book([entry({ updatedAt: "2025-01-01" })], 180));
    expect(e.priceCoverage!.staleParts).toBeGreaterThan(0);
    expect(e.assumptions.some((a) => a.includes("давно не оновлювалися"))).toBe(true);
  });

  it("is not demo when every price part is verified", () => {
    const all = ITEM_DEFINITIONS.map((d) =>
      entry({ item: d.key, unit: d.unit, city: "ukraine", materialPrice: d.material ? 10 : null, labourPrice: 20 }),
    );
    const e = calc(book(all));
    expect(e.priceSource.isDemo).toBe(false);
    expect(e.priceSource.id).toBe("verified-catalog");
    expect(e.priceCoverage!.demoParts).toBe(0);
    expect(sum(e.groups.map((g) => g.amount))).toBe(e.budget);
  });
});

describe("unusable rows are ignored and reported", () => {
  it.each([
    ["unverified", entry({ verified: false }), false],
    ["wrong unit", entry({ unit: "шт" }), true],
    ["unknown item", entry({ item: "floor:gold" }), true],
    ["material on demolition", entry({ item: "floor:demolition", materialPrice: 5 }), true],
    ["no price at all", entry({ materialPrice: null, labourPrice: null }), true],
  ] as const)("%s", (_, row, reported) => {
    const b = book([row]);
    expect(b.records).toEqual([]);
    expect(b.problems.length > 0).toBe(reported);
  });
  it("duplicates are reported", () => {
    expect(book([entry({}), entry({})]).problems.some((p) => p.message.includes("дублікат"))).toBe(true);
  });
  it("a broken file means demo prices, not a crash", () => {
    const b = createPriceBook({ entries: "nope" });
    expect(b.records).toEqual([]);
    expect(calc(b).priceSource.isDemo).toBe(true);
  });
});

describe("saved estimates", () => {
  it("are recalculated when the catalog changes", () => {
    const e = calculateEstimate(input, "keep", DEMO_CATALOG, NOW);
    const s = sanitizePersisted({ estimates: { keep: { ...e, catalogVersion: "old-catalog" } } });
    expect(s.estimates.keep.catalogVersion).not.toBe("old-catalog");
    expect(s.estimates.keep.createdAt).toBe(e.createdAt);
  });
  it("keep wet-room floor edits after the floor:tile split", () => {
    const bath = rooms.find((r) => r.kind === "bathroom")!;
    const living = rooms.find((r) => r.kind === "living")!;
    const migrated = migrateItemKeys({
      ...input,
      itemOverrides: { [bath.id]: { "floor:covering": { labourPrice: 5 } }, [living.id]: { "floor:covering": { labourPrice: 6 } } },
    }) as CalculatorInput;
    expect(migrated.itemOverrides![bath.id]).toEqual({ "floor:tile": { labourPrice: 5 } });
    expect(migrated.itemOverrides![living.id]).toEqual({ "floor:covering": { labourPrice: 6 } });
  });
});

/* ---------------- format v2: per-city files, several sources ---------------- */

const rec = (p: Partial<PriceRecordData> = {}): PriceRecordData => ({
  item: "floor:screed",
  name: "Тестова позиція",
  category: "floor",
  part: "labour",
  unit: "м²",
  amount: 200,
  source: { name: "Джерело А", url: "https://example.com/a" },
  checkedAt: "2026-10-01",
  verified: true,
  method: "manual",
  ...p,
});
const city = (c: "kyiv" | "lviv" | "ukraine", prices: PriceRecordData[], maxAgeDays = 180) => ({
  version: 2,
  city: c,
  currency: "UAH",
  maxAgeDays,
  prices,
});
const srcB = { name: "Джерело Б", url: "https://example.com/b" };
const srcC = { name: "Джерело В", url: "https://example.com/c" };

describe("city catalogs v2", () => {
  it("uses the median of several sources and lists them", () => {
    const b = createPriceBook([
      city("lviv", [rec({ amount: 100 }), rec({ amount: 300, source: srcB }), rec({ amount: 200, source: srcC, checkedAt: "2026-10-10" })]),
    ]);
    expect(b.problems).toEqual([]);
    const p = findPrice(b, "floor:screed", "labourPrice", "lviv", "standard", NOW)!;
    expect(p.value).toBe(200);
    expect(p.origin).toMatchObject({ kind: "catalog", city: "lviv", aggregate: "median", count: 3, min: 100, max: 300, updatedAt: "2026-10-10" });
    expect(p.origin.sources!.map((s) => s.name)).toEqual(["Джерело В", "Джерело А", "Джерело Б"]);
    expect(p.origin.sources![0]).toMatchObject({ title: "Тестова позиція", amount: 200, url: "https://example.com/c" });
  });
  it("median of an even count is the mean of the middle two", () => {
    expect(median([100, 400, 200, 300])).toBe(250);
  });
  it("keeps Kyiv and Lviv apart", () => {
    const b = createPriceBook([city("kyiv", [rec({ amount: 500 })]), city("lviv", [rec({ amount: 300 })])]);
    expect(findPrice(b, "floor:screed", "labourPrice", "kyiv", "standard", NOW)!.value).toBe(500);
    expect(findPrice(b, "floor:screed", "labourPrice", "lviv", "standard", NOW)!.value).toBe(300);
    expect(findPrice(b, "floor:screed", "labourPrice", "odesa", "standard", NOW)).toBeNull();
  });
  it("prefers fresh records; outdated ones only when nothing fresh is left", () => {
    const b = createPriceBook([city("kyiv", [rec({ amount: 100, checkedAt: "2025-01-01" }), rec({ amount: 300, source: srcB })])]);
    const p = findPrice(b, "floor:screed", "labourPrice", "kyiv", "standard", NOW)!;
    expect(p.value).toBe(300);
    expect(p.origin.stale).toBe(false);
    const old = createPriceBook([city("kyiv", [rec({ checkedAt: "2025-01-01" })])]);
    expect(findPrice(old, "floor:screed", "labourPrice", "kyiv", "standard", NOW)!.origin.stale).toBe(true);
  });
  it("matches material level and keeps labour level-free", () => {
    const b = createPriceBook([
      city("kyiv", [
        rec({ part: "material", level: "premium", amount: 900 }),
        rec({ part: "material", level: "standard", amount: 400 }),
        rec({ part: "material", amount: 250, source: srcB }),
      ]),
    ]);
    expect(findPrice(b, "floor:screed", "materialPrice", "kyiv", "premium", NOW)!.value).toBe(900);
    expect(findPrice(b, "floor:screed", "materialPrice", "kyiv", "economy", NOW)!.value).toBe(250);
  });
  it("only verified records are used; unverified are still read for tooling", () => {
    const b = createPriceBook([city("kyiv", [rec({ verified: false })])]);
    expect(b.records).toEqual([]);
    expect(b.allRecords).toHaveLength(1);
  });
  it.each([
    ["wrong category", rec({ category: "walls" })],
    ["wrong unit", rec({ unit: "шт" })],
    ["material on demolition", rec({ item: "floor:demolition", part: "material" })],
    ["level on labour", rec({ level: "premium" })],
    ["wrong id", rec({ id: "something-else" })],
  ])("%s is reported and ignored", (_, r) => {
    const b = createPriceBook([city("kyiv", [r])], ["kyiv.json"]);
    expect(b.problems.length).toBeGreaterThan(0);
    expect(b.problems[0].file).toBe("kyiv.json");
    expect(b.records).toEqual([]);
  });
  it("the same source twice is a duplicate; different sources are fine", () => {
    expect(createPriceBook([city("kyiv", [rec(), rec({ amount: 1 })])]).problems[0].message).toContain("дублікат");
    expect(createPriceBook([city("kyiv", [rec(), rec({ source: srcB })])]).problems).toEqual([]);
  });
  it("requires a source URL and a check date", () => {
    const b = createPriceBook([city("kyiv", [{ ...rec(), source: { name: "Без посилання" } } as unknown as PriceRecordData])]);
    expect(b.problems[0].message).toContain("source.url");
  });
  it("flows into the estimate with sources and coverage", () => {
    const e = calc(createPriceBook([city("kyiv", [rec({ amount: 100 }), rec({ amount: 300, source: srcB })])]));
    const screed = items(e).find(({ it }) => it.key === "floor:screed")!.it;
    expect(screed.labourPrice).toBe(200);
    expect(screed.origin.labour.count).toBe(2);
    expect(e.priceCoverage!.sources.map((s) => s.name).sort()).toEqual(["Джерело А", "Джерело Б"]);
  });
});

describe("manual update: CSV import", () => {
  const header = "city;item;name;part;level;unit;amount;sourceName;sourceUrl;sourceId;checkedAt;verified;note\n";
  it("reads Excel-style CSV: semicolons, decimal commas, Ukrainian words and dates", () => {
    const csv = "﻿" + header + 'lviv;floor:screed;Стяжка 50 мм;робота;;м²;"1 234,5";Прайс А;https://example.com/a;;01.10.2026;так;\n';
    const { records, errors } = csvToRecords(csv);
    expect(errors).toEqual([]);
    expect(records[0]).toMatchObject({ city: "lviv", part: "labour", amount: 1234.5, checkedAt: "2026-10-01", verified: true, category: "floor", method: "import" });
    expect(records[0].id).toBe(recordId(records[0]));
  });
  it("takes the city from --city and rejects other cities", () => {
    const h = header.replace("city;", "");
    const ok = csvToRecords(h + "floor:screed;Стяжка;labour;;м²;100;Прайс А;https://example.com/a;;2026-10-01;так;\n", { city: "kyiv" });
    expect(ok.records[0].city).toBe("kyiv");
    const bad = csvToRecords(header + "lviv;floor:screed;Стяжка;labour;;м²;100;Прайс А;https://example.com/a;;2026-10-01;так;\n", { city: "kyiv" });
    expect(bad.errors[0]).toContain("рядок 2");
  });
  it("reports missing columns and bad rows", () => {
    expect(csvToRecords("item,city\n").errors.length).toBeGreaterThan(0);
    const { errors } = csvToRecords(header + "kyiv;floor:screed;Стяжка;labour;;м²;abc;А;not-a-url;;2026-10-01;так;\n");
    expect(errors[0]).toContain("рядок 2");
  });
  it("merging keeps several sources and replaces the same source with a newer check", () => {
    const a = { ...rec({ amount: 100 }), id: recordId(rec()) };
    const merged = mergeRecords([a], [rec({ amount: 150, checkedAt: "2026-10-05" }), rec({ source: srcB })]);
    expect(merged).toHaveLength(2);
    expect(merged.find((r) => r.source.name === "Джерело А")!.amount).toBe(150);
    // An older check does not overwrite a newer one.
    expect(mergeRecords(merged, [rec({ amount: 1, checkedAt: "2026-01-01" })]).find((r) => r.source.name === "Джерело А")!.amount).toBe(150);
  });
});

describe("automatic update: adapters", () => {
  it("the file adapter turns a price list into records for review", async () => {
    const dir = mkdtempSync(path.join(tmpdir(), "prices-"));
    const file = path.join(dir, "list.csv");
    writeFileSync(file, "item;name;part;level;unit;amount;sourceName;sourceUrl;checkedAt;verified\nfloor:screed;Стяжка;labour;;м²;120;Прайс;https://example.com/p;2026-10-01;так\n");
    const res = await fileAdapter.collect({ city: "lviv", input: file, now: NOW });
    expect(res.skipped).toEqual([]);
    expect(res.prices[0]).toMatchObject({ item: "floor:screed", amount: 120, source: { url: "https://example.com/p" } });
    // Adapters return no verified flag: the update command always stores verified=false.
    expect("verified" in res.prices[0]).toBe(false);
  });
});

/* ---------------- shipped policy: real prices only for Lviv ---------------- */

describe("live prices only for Lviv", () => {
  const files = (prices: { kyiv?: PriceRecordData[]; lviv?: PriceRecordData[]; ukraine?: PriceRecordData[] }) =>
    createPriceBook(
      [city("ukraine", prices.ukraine ?? []), city("kyiv", prices.kyiv ?? []), city("lviv", prices.lviv ?? [])],
      ["ukraine.json", "kyiv.json", "lviv.json"],
      LIVE_POLICY,
    );
  const lvivInput: CalculatorInput = { ...input, region: "lviv" };

  it("the shipped book uses the Lviv-only policy", () => {
    expect(DEFAULT_PRICE_BOOK.policy).toEqual(LIVE_POLICY);
    expect(isLiveRegion(DEFAULT_PRICE_BOOK, "lviv")).toBe(true);
    for (const r of ["kyiv", "odesa", "unspecified", "other"] as const) expect(isLiveRegion(DEFAULT_PRICE_BOOK, r)).toBe(false);
  });
  it("Lviv uses verified Lviv prices", () => {
    const b = files({ lviv: [rec({ amount: 120 })] });
    const e = calc(b, lvivInput);
    const screed = items(e).find(({ it }) => it.key === "floor:screed")!.it;
    expect(screed.labourPrice).toBe(120);
    expect(screed.origin.labour).toMatchObject({ kind: "catalog", city: "lviv", sources: [expect.objectContaining({ checkedAt: "2026-10-01", url: "https://example.com/a" })] });
    expect(e.livePrices).toEqual({ live: true, cities: ["Львів"] });
  });
  it("a missing Lviv price stays demo for that item — no national average", () => {
    const b = files({ lviv: [rec({ amount: 120 })], ukraine: [rec({ item: "walls:paint", category: "walls", amount: 50 })] });
    const e = calc(b, lvivInput);
    const paint = items(e).find(({ it }) => it.key === "walls:paint")!.it;
    expect(paint.origin.labour.kind).toBe("demo");
    expect(paint.origin.material.kind).toBe("demo");
    expect(e.priceSource.id).toBe("mixed");
    expect(e.assumptions.some((a) => a.includes("позначено як демонстраційні"))).toBe(true);
  });
  it("other cities stay on demo prices even when their catalog has records", () => {
    const b = files({ kyiv: [rec({ amount: 999 })], ukraine: [rec({ amount: 777 })] });
    const e = calc(b, { ...input, region: "kyiv" });
    expect(items(e).every(({ it }) => it.origin.labour.kind === "demo" && it.origin.material.kind === "demo")).toBe(true);
    expect(e.priceSource.isDemo).toBe(true);
    expect(e.livePrices).toEqual({ live: false, cities: ["Львів"] });
    expect(e.assumptions.some((a) => a.includes("лише для: Львів") && a.includes("Київ"))).toBe(true);
  });
  it("an unspecified region is demo and says so", () => {
    const e = calc(files({ lviv: [rec()] }), { ...input, region: "unspecified" });
    expect(e.priceCoverage!.catalogParts).toBe(0);
    expect(e.assumptions.some((a) => a.includes("Регіон не вказано"))).toBe(true);
  });
  it("Lviv with an empty catalog is demo and says so", () => {
    const e = calc(files({}), lvivInput);
    expect(e.priceSource.isDemo).toBe(true);
    expect(e.assumptions.some((a) => a.includes("перевірених цін у каталозі поки немає"))).toBe(true);
  });
  it("savings never compute outside Lviv", () => {
    const b = files({ kyiv: [rec({ amount: 999 })] });
    const e = calc(b, { ...input, region: "kyiv" });
    expect(e.savings!.every((t) => t.status !== "computed")).toBe(true);
  });
  it("changing the policy refreshes saved estimates", () => {
    expect(files({}).version).not.toBe(createPriceBook([city("lviv", [])], undefined, OPEN_POLICY).version);
  });
});
