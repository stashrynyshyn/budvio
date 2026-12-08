/**
 * Material prices from concrete products in shops.
 *
 * For every estimate item with a recipe (prices/material-recipes.json), each
 * material component is priced from products of its category:
 *
 *   need  = item quantity × consumption (data sheet) × layers (or mm) × (1 + reserve)
 *   packs = whole packs for the need of the WHOLE estimate (you buy for the flat, not per room)
 *   cost  = packs × price per pack, then shared between items by their need
 *
 * Several products are combined (median of their costs) only when their key
 * characteristics match (category compareBy). Products with different
 * characteristics are never treated as equivalent: the component is then
 * reported as «різні характеристики» and the item keeps a demo price.
 * An item gets a product price only when every component has one; otherwise
 * it keeps its demo price with the list of missing materials.
 */
import { CATEGORY_BY_ID, RECIPE_BY_ITEM, specSignature, specText, type MaterialRecipe } from "./material-schema";
import { lookupCities, median, type PriceBook, type Product } from "./price-catalog";
import type { CalculatorInput, EstimateItem, ItemPriceOrigin, MaterialLevel, MaterialUse, ProductUse, Room, WorkArea } from "./types";

type RoomItems = Record<WorkArea, EstimateItem[]>;
const AREAS: WorkArea[] = ["floor", "walls", "ceiling", "electrical", "plumbing"];
const round2 = (n: number) => Math.round(n * 100) / 100;
const ageDays = (iso: string, now: Date) => (now.getTime() - Date.parse(`${iso}T00:00:00Z`)) / 864e5;
const num = (n: number) => new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 3 }).format(n);

/** Tile and laminate differ between items (floor vs wall tile); mixes and primers are bought once for all. */
const PER_ITEM_CATEGORIES = new Set(["tile", "laminate", "skirting"]);

type ComponentResult =
  | { ok: true; use: Omit<MaterialUse, "perUnit">; products: Product[]; groupCost: number; totalNeed: number }
  | { ok: false; reason: "missing" | "mixed" };

/** Products that can price a component: live city, category, level (exact, then level-free), unit. */
function candidates(book: PriceBook, input: CalculatorInput, category: string, level: MaterialLevel, per: string, now: Date) {
  for (const city of lookupCities(book, input.region)) {
    const all = book.products.filter((p) => p.city === city && p.category === category && p.consumption.per === per);
    if (!all.length) continue;
    const exact = all.filter((p) => p.level === level);
    const pool = exact.length ? exact : all.filter((p) => !p.level);
    if (!pool.length) continue;
    const fresh = pool.filter((p) => ageDays(p.checkedAt, now) <= p.maxAgeDays);
    return fresh.length ? fresh : pool;
  }
  return [];
}

/**
 * Prices one component for a total base quantity D = Σ quantity × layers × (1 + reserve).
 * Never mixes products with different key characteristics.
 */
function priceComponent(products: Product[], D: number, comp: MaterialRecipe["components"][number], now: Date): ComponentResult {
  if (!products.length) return { ok: false, reason: "missing" };
  if (new Set(products.map(specSignature)).size > 1) return { ok: false, reason: "mixed" };
  const cat = CATEGORY_BY_ID[comp.category];
  const uses: ProductUse[] = products
    .map((p) => {
      const need = D * p.consumption.amount;
      const packs = Math.max(1, Math.ceil(need / p.pack.amount - 1e-9));
      return {
        brand: p.brand,
        model: p.model,
        name: p.name,
        specs: specText(p),
        pack: `${num(p.pack.amount)} ${p.pack.unit}`,
        price: p.price,
        consumption: `${num(p.consumption.amount)} ${p.consumption.unit}/${p.consumption.per}${cat.basis === "mm" ? " на 1 мм" : " на шар"}`,
        packs,
        cost: packs * p.price,
        store: p.store.name,
        ...(p.store.url ? { storeUrl: p.store.url } : {}),
        url: p.url,
        checkedAt: p.checkedAt,
        stale: ageDays(p.checkedAt, now) > p.maxAgeDays,
      };
    })
    .sort((a, b) => b.checkedAt.localeCompare(a.checkedAt));
  const groupCost = median(uses.map((u) => u.cost));
  return {
    ok: true,
    products,
    groupCost,
    totalNeed: D,
    use: {
      label: cat.label,
      category: comp.category,
      layers: comp.layers,
      basis: cat.basis,
      wastePercent: comp.wastePercent,
      groupCost,
      aggregate: uses.length > 1 ? "median" : "single",
      count: uses.length,
      products: uses.slice(0, 4),
    },
  };
}

interface Demand {
  item: EstimateItem;
  room: number;
  comp: MaterialRecipe["components"][number];
  /** quantity × layers × (1 + reserve), in units of the item. */
  d: number;
}

/** Items that take part in material pricing: recipe, quantity, switched on, not typed in by the user or priced by a record. */
function eligible(it: EstimateItem): boolean {
  if (!RECIPE_BY_ITEM[it.key] || !(it.quantity > 0)) return false;
  const o = it.origin.material;
  if (o.kind === "user") return false;
  // A per-unit material price record (prices/catalog) stays as it is.
  if (o.kind === "catalog" && !o.materials) return false;
  return true;
}

const levelOf = (it: EstimateItem, input: CalculatorInput) => it.materialLevel ?? input.materialLevel;

/**
 * Prices the materials of estimate items from products, in place.
 * Safe to run again after quantities or levels change (Smart savings does so).
 */
export function priceMaterials(
  input: CalculatorInput,
  rooms: Room[],
  items: RoomItems[],
  isOff: (roomId: string, area: WorkArea) => boolean,
  book: PriceBook,
  now: Date,
): void {
  if (!lookupCities(book, input.region).length) return;
  const demands: Demand[] = [];
  items.forEach((ri, room) => {
    for (const a of AREAS) {
      if (isOff(rooms[room].id, a)) continue;
      for (const it of ri[a] ?? []) {
        if (!eligible(it)) continue;
        for (const comp of RECIPE_BY_ITEM[it.key].components) {
          demands.push({ item: it, room, comp, d: it.quantity * comp.layers * (1 + comp.wastePercent / 100) });
        }
      }
    }
  });

  // Group demands that buy the same material: category, level, unit (and item, for tile and laminate).
  const groups = new Map<string, Demand[]>();
  for (const dm of demands) {
    const k = [dm.comp.category, levelOf(dm.item, input), dm.item.unit, PER_ITEM_CATEGORIES.has(dm.comp.category) ? dm.item.key : ""].join("|");
    groups.set(k, [...(groups.get(k) ?? []), dm]);
  }
  const result = new Map<Demand, { ok: true; use: MaterialUse } | { ok: false; reason: "missing" | "mixed" }>();
  for (const list of groups.values()) {
    const first = list[0];
    const D = list.reduce((s, x) => s + x.d, 0);
    const products = candidates(book, input, first.comp.category, levelOf(first.item, input), first.item.unit, now);
    const r = priceComponent(products, D, first.comp, now);
    for (const dm of list) {
      if (!r.ok) result.set(dm, r);
      else {
        // Each item pays its share of the whole packs bought for the estimate.
        const share = D > 0 ? (r.groupCost * dm.d) / D : 0;
        result.set(dm, { ok: true, use: { ...r.use, perUnit: share / dm.item.quantity } });
      }
    }
  }

  // Per item: a product price only when every component has one.
  const byItem = new Map<EstimateItem, Demand[]>();
  for (const dm of demands) byItem.set(dm.item, [...(byItem.get(dm.item) ?? []), dm]);
  for (const [it, list] of byItem) {
    const rs = list.map((dm) => result.get(dm)!);
    if (rs.every((r) => r.ok)) {
      const uses = rs.map((r) => (r as { use: MaterialUse }).use);
      const price = round2(uses.reduce((s, u) => s + u.perUnit, 0));
      const products = uses.flatMap((u) => u.products);
      const newest = [...products].sort((a, b) => b.checkedAt.localeCompare(a.checkedAt))[0];
      const level = levelOf(it, input);
      const origin: ItemPriceOrigin = {
        kind: "catalog",
        sourceName: newest.store,
        sourceUrl: newest.url,
        updatedAt: newest.checkedAt,
        city: lookupCities(book, input.region)[0],
        stale: products.some((p) => p.stale),
        level,
        aggregate: uses.some((u) => u.aggregate === "median") ? "median" : "single",
        count: products.length,
        sources: products.map((p) => ({
          name: p.store,
          url: p.url,
          title: `${p.brand} ${p.model}`,
          amount: p.price,
          checkedAt: p.checkedAt,
          stale: p.stale,
        })),
        materials: uses.map((u) => ({ ...u, perUnit: round2(u.perUnit) })),
      };
      // Remember the demo price, to fall back to it if product data stops covering the item.
      if (it.origin.material.kind === "demo") it.demoMaterialPrice = it.materialPrice;
      it.materialPrice = price;
      it.calculated = { ...it.calculated, materialPrice: price };
      it.origin = { ...it.origin, material: origin };
    } else if (it.origin.material.kind === "demo" || it.origin.material.materials) {
      // Not enough data: keep (or go back to) the demo price, and say what is missing.
      const label = (dm: Demand) => CATEGORY_BY_ID[dm.comp.category]?.label ?? dm.comp.category;
      const missing = list.filter((dm) => !result.get(dm)!.ok && (result.get(dm) as { reason: string }).reason === "missing").map(label);
      const mixed = list.filter((dm) => !result.get(dm)!.ok && (result.get(dm) as { reason: string }).reason === "mixed").map(label);
      if (it.origin.material.materials && it.demoMaterialPrice !== undefined) {
        it.materialPrice = it.demoMaterialPrice;
        it.calculated = { ...it.calculated, materialPrice: it.demoMaterialPrice };
      }
      it.origin = {
        ...it.origin,
        material: {
          kind: "demo",
          ...(missing.length ? { missingMaterials: missing } : {}),
          ...(mixed.length ? { mixedSpecs: mixed } : {}),
        },
      };
    }
    it.materialTotal = it.quantity * it.materialPrice;
    it.total = it.materialTotal + it.labourTotal;
  }
}

/**
 * Whether every material component of an item can be priced from products at
 * exactly this level (for «same item, cheaper class» tips), and what the
 * products are, for showing the difference in characteristics.
 */
export function materialsAtLevel(
  book: PriceBook,
  input: CalculatorInput,
  itemKey: string,
  unit: string,
  level: MaterialLevel,
  now: Date,
  /** true: only products marked with this level (a real change of class); false: level-free products count too. */
  exact = true,
): { label: string; specs: string }[] | null {
  const recipe = RECIPE_BY_ITEM[itemKey];
  if (!recipe) return null;
  const out: { label: string; specs: string }[] = [];
  for (const comp of recipe.components) {
    const ps = candidates(book, input, comp.category, level, unit, now).filter((p) => !exact || p.level === level);
    if (!ps.length || new Set(ps.map(specSignature)).size > 1) return null;
    out.push({ label: CATEGORY_BY_ID[comp.category].label, specs: specText(ps[0]) });
  }
  return out;
}
