/**
 * Catalog of verified prices for materials and labour, per city.
 *
 * Data lives in /prices/catalog/<city>.json (not in code): one file per city,
 * one record per price (material OR labour), several records per item allowed —
 * one per source. The calculator takes the median of the verified, fresh
 * records and keeps the list of sources so the estimate can show them.
 *
 * Prices are updated by editing data — by hand, with `npm run prices:import`,
 * or through the review queue filled by `npm run prices:update` — and checked
 * with `npm run prices:check`. Nothing is used until it is marked verified.
 */
import { z } from "zod";
import itemsJson from "../../prices/items.json";
import ukraineJson from "../../prices/catalog/ukraine.json";
import kyivJson from "../../prices/catalog/kyiv.json";
import lvivJson from "../../prices/catalog/lviv.json";
import sourcesJson from "../../prices/sources.json";
import lvivProductsJson from "../../prices/products/lviv.json";
import { checkProduct, productId, productsFileSchema, type ProductData } from "./material-schema";
import type { ItemUnit, MaterialLevel, RegionId, WorkArea } from "./types";

/* ------------------------------------------------------------------ */
/* Item registry                                                       */
/* ------------------------------------------------------------------ */

export interface ItemDefinition {
  key: string;
  label: string;
  unit: ItemUnit;
  /** Whether the item has a material part (demolition does not). */
  material: boolean;
  labour: boolean;
}

const UNITS = ["м²", "м.п.", "шт", "точка"] as const;

const itemsSchema = z.object({
  items: z.array(
    z.object({
      key: z.string().regex(/^[a-z]+:[a-z-]+$/),
      label: z.string().min(1),
      unit: z.enum(UNITS),
      material: z.boolean(),
      labour: z.boolean(),
    }),
  ),
});

export const ITEM_DEFINITIONS: ItemDefinition[] = itemsSchema.parse(itemsJson).items;
export const ITEM_BY_KEY: Record<string, ItemDefinition> = Object.fromEntries(ITEM_DEFINITIONS.map((d) => [d.key, d]));

export function itemDefinition(key: string): ItemDefinition {
  const d = ITEM_BY_KEY[key];
  if (!d) throw new Error(`Unknown estimate item "${key}". Add it to prices/items.json.`);
  return d;
}

/** Category of an item = the work it belongs to («floor:screed» → floor). */
export const PRICE_CATEGORIES = ["floor", "walls", "ceiling", "electrical", "plumbing"] as const satisfies readonly WorkArea[];
export const CATEGORY_LABELS: Record<WorkArea, string> = {
  floor: "Підлога",
  walls: "Стіни",
  ceiling: "Стеля",
  electrical: "Електрика",
  plumbing: "Сантехніка",
};
export const categoryOf = (itemKey: string) => itemKey.split(":")[0] as WorkArea;

/* ------------------------------------------------------------------ */
/* Cities                                                              */
/* ------------------------------------------------------------------ */

/** "ukraine" = a national average, used when there is no price for the city. */
export const CATALOG_CITIES = [
  "ukraine",
  "kyiv",
  "kyiv-oblast",
  "lviv",
  "odesa",
  "dnipro",
  "kharkiv",
  "zaporizhzhia",
  "vinnytsia",
  "ivano-frankivsk",
] as const;
export type CatalogCity = (typeof CATALOG_CITIES)[number];

export const CITY_LABELS: Record<CatalogCity, string> = {
  ukraine: "середня по Україні",
  kyiv: "Київ",
  "kyiv-oblast": "Київська область",
  lviv: "Львів",
  odesa: "Одеса",
  dnipro: "Дніпро",
  kharkiv: "Харків",
  zaporizhzhia: "Запоріжжя",
  vinnytsia: "Вінниця",
  "ivano-frankivsk": "Івано-Франківськ",
};

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Дата у форматі РРРР-ММ-ДД");
const amount = z.number().finite().positive().max(1_000_000);

/* ------------------------------------------------------------------ */
/* Sources registry (prices/sources.json)                              */
/* ------------------------------------------------------------------ */

export const sourceSchema = z.object({
  /** Short stable id, referenced from price records as source.id. */
  id: z.string().regex(/^[a-z0-9-]+$/, "лише малі латинські літери, цифри й дефіс"),
  name: z.string().min(2),
  url: z.string().url(),
  /** store = shop price list, contractor = a crew's price list, marketplace, report = market survey. */
  kind: z.enum(["store", "contractor", "marketplace", "report", "other"]),
  cities: z.array(z.enum(CATALOG_CITIES)).min(1),
  /** How prices from this source get into the catalog. */
  update: z.enum(["manual", "auto"]),
  /** For update: "auto" — the adapter id in scripts/price-adapters. */
  adapter: z.string().optional(),
  note: z.string().optional(),
});
export type PriceSourceInfo = z.infer<typeof sourceSchema>;
export const sourcesFileSchema = z.object({ version: z.literal(1), sources: z.array(sourceSchema) });

/* ------------------------------------------------------------------ */
/* City catalog, format v2 (prices/catalog/<city>.json)                 */
/* ------------------------------------------------------------------ */

export const priceRecordSchema = z.object({
  /** Stable id; the same item, part, level and source is one record. Optional: computed by recordId(). */
  id: z.string().min(3).optional(),
  /** Item key from prices/items.json. */
  item: z.string(),
  /** What exactly was priced, as the source calls it, e.g. «Стяжка цементна 50 мм». */
  name: z.string().min(2),
  /** Work the item belongs to; must match the item key. */
  category: z.enum(PRICE_CATEGORIES),
  /** material = price of materials per unit, labour = price of work per unit. */
  part: z.enum(["material", "labour"]),
  /** Material level the price refers to. Omit if it does not depend on level. */
  level: z.enum(["economy", "standard", "premium"]).optional(),
  unit: z.enum(UNITS),
  /** UAH per unit. */
  amount,
  source: z.object({ name: z.string().min(2), url: z.string().url(), id: z.string().optional() }),
  /** Date the price was checked at the source. */
  checkedAt: isoDate,
  /** Only verified records are used by the calculator. */
  verified: z.boolean(),
  /** How the record got here. Automatic records always arrive unverified. */
  method: z.enum(["manual", "import", "auto"]),
  note: z.string().optional(),
});
export type PriceRecordData = z.infer<typeof priceRecordSchema>;

export const cityCatalogSchema = z.object({
  version: z.literal(2),
  city: z.enum(CATALOG_CITIES),
  currency: z.literal("UAH"),
  /** Records older than this are still used, but flagged as possibly outdated. */
  maxAgeDays: z.number().int().positive(),
  prices: z.array(priceRecordSchema),
});
export type CityCatalogData = z.infer<typeof cityCatalogSchema>;

/** Deterministic id: one item part at one level from one source. */
export function recordId(r: Pick<PriceRecordData, "item" | "part" | "level" | "source">): string {
  const src = (r.source.id ?? r.source.url ?? r.source.name).trim().toLowerCase();
  return `${r.item}|${r.part}|${r.level ?? "*"}|${src}`;
}

/* ------------------------------------------------------------------ */
/* Legacy format v1 (one row with material + labour). Still accepted.  */
/* ------------------------------------------------------------------ */

const legacyPrice = z.number().finite().min(0).max(1_000_000).nullable();
export const catalogEntrySchema = z.object({
  item: z.string(),
  city: z.enum(CATALOG_CITIES),
  level: z.enum(["economy", "standard", "premium"]).optional(),
  unit: z.enum(UNITS),
  materialPrice: legacyPrice,
  labourPrice: legacyPrice,
  source: z.object({ name: z.string().min(2), url: z.string().url().optional() }),
  updatedAt: isoDate,
  verified: z.boolean(),
  note: z.string().optional(),
});
export type CatalogEntry = z.infer<typeof catalogEntrySchema>;
export const catalogSchema = z.object({
  version: z.number().int().positive(),
  currency: z.literal("UAH"),
  maxAgeDays: z.number().int().positive(),
  entries: z.array(catalogEntrySchema),
});
export type PriceCatalogData = z.infer<typeof catalogSchema>;

/* ------------------------------------------------------------------ */
/* Normalised records and checks                                       */
/* ------------------------------------------------------------------ */

/** One usable price, from either format. */
export interface PriceRecord {
  id: string;
  item: string;
  name: string;
  category: WorkArea;
  city: CatalogCity;
  part: "material" | "labour";
  level?: MaterialLevel;
  unit: ItemUnit;
  amount: number;
  source: { name: string; url?: string; id?: string };
  checkedAt: string;
  verified: boolean;
  method: "manual" | "import" | "auto";
  maxAgeDays: number;
}

export interface CatalogProblem {
  /** File or catalog the problem is in, e.g. "kyiv.json". */
  file?: string;
  index: number;
  item: string;
  message: string;
}

/** Problems that make a record unusable (unknown item, wrong unit, wrong part, duplicate). */
export function checkRecords(records: PriceRecord[], file?: string): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const seen = new Set<string>();
  records.forEach((r, index) => {
    const def = ITEM_BY_KEY[r.item];
    const add = (message: string) => problems.push({ file, index, item: r.item, message });
    if (!def) return add("невідома позиція — її немає в prices/items.json");
    if (r.unit !== def.unit) add(`одиниця «${r.unit}», а калькулятор рахує в «${def.unit}»`);
    if (r.category !== categoryOf(r.item)) add(`категорія «${r.category}» не відповідає позиції (має бути «${categoryOf(r.item)}»)`);
    if (r.part === "material" && !def.material) add("ця позиція не має матеріалів — лише ціна роботи");
    if (r.part === "labour" && r.level) add("рівень (level) задається лише для цін матеріалів");
    const key = `${r.city}|${r.id}`;
    if (seen.has(key)) add("дублікат: така позиція від цього джерела вже є");
    seen.add(key);
  });
  return problems;
}

/** Legacy check, kept for v1 files. */
export function checkEntries(data: PriceCatalogData): CatalogProblem[] {
  const problems: CatalogProblem[] = [];
  const seen = new Set<string>();
  data.entries.forEach((e, index) => {
    const def = ITEM_BY_KEY[e.item];
    const add = (message: string) => problems.push({ index, item: e.item, message });
    if (!def) return add("невідома позиція — її немає в prices/items.json");
    if (e.unit !== def.unit) add(`одиниця «${e.unit}», а калькулятор рахує в «${def.unit}»`);
    if (!def.material && e.materialPrice !== null) add("ця позиція не має матеріалів — materialPrice має бути порожнім");
    if (e.materialPrice === null && e.labourPrice === null) add("немає жодної ціни");
    const id = `${e.item}|${e.city}|${e.level ?? "*"}`;
    if (seen.has(id)) add("дублікат: така позиція для цього міста й рівня вже є");
    seen.add(id);
  });
  return problems;
}

function legacyToRecords(data: PriceCatalogData): PriceRecord[] {
  const out: PriceRecord[] = [];
  for (const e of data.entries) {
    for (const part of ["material", "labour"] as const) {
      const value = part === "material" ? e.materialPrice : e.labourPrice;
      if (value === null || value <= 0) continue;
      out.push({
        id: `${e.item}|${part}|${e.level ?? "*"}|legacy:${e.source.name.toLowerCase()}`,
        item: e.item,
        name: ITEM_BY_KEY[e.item]?.label ?? e.item,
        category: categoryOf(e.item),
        city: e.city,
        part,
        // Legacy rows carried a level for the whole row; it only applies to materials.
        ...(e.level && part === "material" ? { level: e.level } : {}),
        unit: e.unit,
        amount: value,
        source: e.source,
        checkedAt: e.updatedAt,
        verified: e.verified,
        method: "manual",
        maxAgeDays: data.maxAgeDays,
      });
    }
  }
  return out;
}

const fromCity = (d: CityCatalogData): PriceRecord[] =>
  d.prices.map((p) => ({ ...p, id: p.id ?? recordId(p), city: d.city, maxAgeDays: d.maxAgeDays }));

export interface PriceBook {
  /** Identifies the catalog content; saved estimates are refreshed when it changes. */
  version: string;
  maxAgeDays: number;
  /** Usable records only (verified, consistent with the item registry). */
  records: PriceRecord[];
  /** All records read, verified or not (for tooling and coverage reports). */
  allRecords: PriceRecord[];
  problems: CatalogProblem[];
  /** Which cities may use catalog prices, and whether the national average fills gaps. */
  policy: PricePolicy;
  /** Concrete materials in shops: usable (verified, consistent) products only. */
  products: Product[];
  /** All products read, verified or not (for tooling). */
  allProducts: Product[];
}

/** A product from prices/products/<city>.json, with its city. */
export interface Product extends ProductData {
  id: string;
  city: CatalogCity;
  maxAgeDays: number;
}

/**
 * Which regions get real prices. Everything else is priced with demo values
 * and labelled so, even if the catalog has records for it.
 */
export interface PricePolicy {
  liveCities: CatalogCity[] | "all";
  /** Fill a missing city price from the national average ("ukraine"). */
  nationalFallback: boolean;
}

/** Shipped policy: real prices only for Lviv, strictly from the Lviv catalog. */
export const LIVE_POLICY: PricePolicy = { liveCities: ["lviv"], nationalFallback: false };
/** Every city plus the national average; for tooling and tests of the lookup itself. */
export const OPEN_POLICY: PricePolicy = { liveCities: "all", nationalFallback: true };

/** Cities with real prices, for messages («поки лише для Львова»). */
export const liveCityLabels = (policy: PricePolicy) =>
  policy.liveCities === "all" ? [] : policy.liveCities.map((c) => CITY_LABELS[c]);

/**
 * Builds a price book from one or more catalogs: city files (v2) and/or
 * legacy v1 catalogs. Unusable records are dropped and reported.
 */
export function createPriceBook(input: unknown, names?: string[], policy: PricePolicy = OPEN_POLICY): PriceBook {
  const list = Array.isArray(input) ? input : [input];
  const all: PriceRecord[] = [];
  const problems: CatalogProblem[] = [];
  let maxAgeDays = 180;
  const products: Product[] = [];
  const allProducts: Product[] = [];
  list.forEach((data, i) => {
    const file = names?.[i];
    const v2 = cityCatalogSchema.safeParse(data);
    if (v2.success) {
      const recs = fromCity(v2.data);
      problems.push(...checkRecords(recs, file));
      v2.data.prices.forEach((p, index) => {
        if (p.id && p.id !== recordId(p)) problems.push({ file, index, item: p.item, message: `id має бути «${recordId(p)}»` });
      });
      all.push(...recs.map((r, index) => Object.assign(r, { __i: index, __f: file })));
      maxAgeDays = v2.data.maxAgeDays;
      return;
    }
    const prod = productsFileSchema.safeParse(data);
    if (prod.success) {
      const city = prod.data.city as CatalogCity;
      if (!CATALOG_CITIES.includes(city)) {
        problems.push({ file, index: -1, item: "*", message: `Невідоме місто «${prod.data.city}»` });
        return;
      }
      const seen = new Set<string>();
      prod.data.products.forEach((p, index) => {
        const id = p.id ?? productId(p);
        const issues = checkProduct(p);
        if (seen.has(id)) issues.push("дублікат: такий товар із цим фасуванням і магазином уже є");
        seen.add(id);
        // Product problems never mark price records as bad: keep their file key distinct.
        for (const message of issues) problems.push({ file: file ?? `products#${i}`, index, item: `${p.brand} ${p.model}`, message });
        const product: Product = { ...p, id, city, maxAgeDays: prod.data.maxAgeDays };
        allProducts.push(product);
        if (p.verified && !issues.length) products.push(product);
      });
      return;
    }
    const v1 = catalogSchema.safeParse(data);
    if (v1.success) {
      problems.push(...checkEntries(v1.data).map((p) => ({ ...p, file })));
      const bad = new Set(checkEntries(v1.data).map((p) => p.index));
      // Mark records of bad legacy rows so they are dropped below.
      v1.data.entries.forEach((e, index) => {
        const recs = legacyToRecords({ ...v1.data, entries: [e] });
        all.push(...recs.map((r) => Object.assign(r, { __bad: bad.has(index) })));
      });
      maxAgeDays = v1.data.maxAgeDays;
      return;
    }
    const issue = v2.error.issues[0];
    problems.push({
      file,
      index: -1,
      item: "*",
      message: `Файл каталогу некоректний: ${issue ? `${issue.path.join(".")} — ${issue.message}` : "невідома структура"}`,
    });
  });

  const badKeys = new Set(problems.filter((p) => p.index >= 0).map((p) => `${p.file ?? ""}|${p.index}`));
  const records: PriceRecord[] = [];
  const clean = all.map((r) => {
    const { __i, __f, __bad, ...rest } = r as PriceRecord & { __i?: number; __f?: string; __bad?: boolean };
    const bad = __bad || (__i !== undefined && badKeys.has(`${__f ?? ""}|${__i}`));
    if (rest.verified && !bad) records.push(rest);
    return rest;
  });
  const latest = [...records.map((r) => r.checkedAt), ...products.map((p) => p.checkedAt)].sort().at(-1) ?? "-";
  const live = policy.liveCities === "all" ? "all" : policy.liveCities.join("+");
  return {
    version: `2:${records.length}:${products.length}:${latest}:${live}${policy.nationalFallback ? "+ua" : ""}`,
    maxAgeDays,
    records,
    allRecords: clean,
    problems,
    policy,
    products,
    allProducts,
  };
}

/** Shipped city files, in lookup order. */
export const CITY_FILES = { "ukraine.json": ukraineJson, "kyiv.json": kyivJson, "lviv.json": lvivJson } as const;

/** The catalog shipped with the app (prices/catalog/*.json). */
/** Shipped product files (concrete materials in shops). */
export const PRODUCT_FILES = { "products/lviv.json": lvivProductsJson } as const;

export const DEFAULT_PRICE_BOOK: PriceBook = createPriceBook(
  [...Object.values(CITY_FILES), ...Object.values(PRODUCT_FILES)],
  [...Object.keys(CITY_FILES), ...Object.keys(PRODUCT_FILES)],
  LIVE_POLICY,
);

/** Shipped source registry (prices/sources.json). */
export const PRICE_SOURCES: PriceSourceInfo[] = sourcesFileSchema.safeParse(sourcesJson).data?.sources ?? [];

/** An empty book: everything is priced from the demo model. */
export const EMPTY_PRICE_BOOK: PriceBook = {
  version: "empty",
  maxAgeDays: 180,
  records: [],
  allRecords: [],
  problems: [],
  policy: LIVE_POLICY,
  products: [],
  allProducts: [],
};

/** Whether this region is priced from the catalog at all under the book's policy. */
export function isLiveRegion(book: PriceBook, region: RegionId): boolean {
  const city = REGION_TO_CITY[region];
  if (book.policy.liveCities === "all") return city !== null || book.policy.nationalFallback;
  return city !== null && book.policy.liveCities.includes(city);
}

/** Catalog cities to search for a region, in order; empty = demo prices only. */
export function lookupCities(book: PriceBook, region: RegionId): CatalogCity[] {
  const city = REGION_TO_CITY[region];
  const fallback: CatalogCity[] = book.policy.nationalFallback ? ["ukraine"] : [];
  if (book.policy.liveCities === "all") return city ? [city, ...fallback] : fallback;
  return city && book.policy.liveCities.includes(city) ? [city, ...fallback] : [];
}

/* ------------------------------------------------------------------ */
/* Lookup                                                              */
/* ------------------------------------------------------------------ */

const REGION_TO_CITY: Record<RegionId, CatalogCity | null> = {
  unspecified: null,
  other: null,
  kyiv: "kyiv",
  "kyiv-oblast": "kyiv-oblast",
  lviv: "lviv",
  odesa: "odesa",
  dnipro: "dnipro",
  kharkiv: "kharkiv",
  zaporizhzhia: "zaporizhzhia",
  vinnytsia: "vinnytsia",
  "ivano-frankivsk": "ivano-frankivsk",
};
export const regionCity = (region: RegionId) => REGION_TO_CITY[region];

/** One source behind a catalog price, as shown in «Звідки ця ціна?». */
export interface PriceSourceRef {
  name: string;
  url?: string;
  /** What was priced, as the source calls it. */
  title: string;
  amount: number;
  checkedAt: string;
  stale: boolean;
}

/** Where a price came from. */
export interface PriceOrigin {
  kind: "catalog" | "demo" | "user";
  /** Source of the newest record (kept for short labels). */
  sourceName?: string;
  sourceUrl?: string;
  /** Newest check date among the records used. */
  updatedAt?: string;
  city?: CatalogCity;
  /** Older than the catalog's maxAgeDays. */
  stale?: boolean;
  /** Material level of the records, when level-specific. */
  level?: MaterialLevel;
  /** single = one source; median = the median of several sources. */
  aggregate?: "single" | "median";
  /** Number of records the value is based on. */
  count?: number;
  min?: number;
  max?: number;
  /** Records the value is based on, newest first (at most MAX_SOURCES). */
  sources?: PriceSourceRef[];
}

export interface CatalogPrice {
  value: number;
  origin: PriceOrigin;
}

/** Stored per item in saved estimates, so keep it short. */
export const MAX_SOURCES = 6;

export function median(values: number[]): number {
  const s = [...values].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  const v = s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
  return Math.round(v * 100) / 100;
}

const ageDays = (r: PriceRecord, now: Date) => (now.getTime() - Date.parse(`${r.checkedAt}T00:00:00Z`)) / 864e5;

/**
 * Turns the matching records into one price: the median of fresh records;
 * if every record is outdated, the median of all of them, flagged stale.
 */
function aggregate(records: PriceRecord[], city: CatalogCity, now: Date): CatalogPrice {
  const fresh = records.filter((r) => ageDays(r, now) <= r.maxAgeDays);
  const used = (fresh.length ? fresh : records).sort((a, b) => b.checkedAt.localeCompare(a.checkedAt));
  const values = used.map((r) => r.amount);
  const newest = used[0];
  const level = used.every((r) => r.level && r.level === newest.level) ? newest.level : undefined;
  return {
    value: median(values),
    origin: {
      kind: "catalog",
      sourceName: newest.source.name,
      ...(newest.source.url ? { sourceUrl: newest.source.url } : {}),
      updatedAt: newest.checkedAt,
      city,
      stale: fresh.length === 0,
      ...(level ? { level } : {}),
      aggregate: used.length > 1 ? "median" : "single",
      count: used.length,
      min: Math.min(...values),
      max: Math.max(...values),
      sources: used.slice(0, MAX_SOURCES).map((r) => ({
        name: r.source.name,
        ...(r.source.url ? { url: r.source.url } : {}),
        title: r.name,
        amount: r.amount,
        checkedAt: r.checkedAt,
        stale: ageDays(r, now) > r.maxAgeDays,
      })),
    },
  };
}

const PART: Record<"materialPrice" | "labourPrice", "material" | "labour"> = { materialPrice: "material", labourPrice: "labour" };

/**
 * Finds a verified price for one part of an item.
 * Only regions allowed by the book's policy are looked up (shipped: Lviv only).
 * Order: the region's city → national average, if the policy allows it. For materials,
 * records for the chosen level win over records without a level; for labour,
 * records without a level win. Several records → their median.
 */
export function findPrice(
  book: PriceBook,
  itemKey: string,
  part: "materialPrice" | "labourPrice",
  region: RegionId,
  level: MaterialLevel,
  now: Date,
): CatalogPrice | null {
  const cities = lookupCities(book, region);
  const p = PART[part];
  for (const c of cities) {
    const candidates = book.records.filter((r) => r.item === itemKey && r.city === c && r.part === p);
    if (!candidates.length) continue;
    let group: PriceRecord[];
    if (p === "material") {
      const exact = candidates.filter((r) => r.level === level);
      group = exact.length ? exact : candidates.filter((r) => !r.level);
    } else {
      const plain = candidates.filter((r) => !r.level);
      const exact = candidates.filter((r) => r.level === level);
      group = plain.length ? plain : exact.length ? exact : candidates;
    }
    if (group.length) return aggregate(group, c, now);
  }
  return null;
}

/**
 * Material price for exactly this level (no fallback to level-free records),
 * for like-for-like comparisons such as "the same item one level cheaper".
 */
export function findMaterialPriceAtLevel(
  book: PriceBook,
  itemKey: string,
  region: RegionId,
  level: MaterialLevel,
  now: Date,
): CatalogPrice | null {
  for (const c of lookupCities(book, region)) {
    const group = book.records.filter((r) => r.item === itemKey && r.city === c && r.part === "material" && r.level === level);
    if (group.length) return aggregate(group, c, now);
  }
  return null;
}
