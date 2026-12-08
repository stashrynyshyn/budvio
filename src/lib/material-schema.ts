/**
 * Data formats for concrete building materials (products in shops), their
 * categories and the recipes that turn an estimate item into materials.
 * Kept free of other app modules so the price catalog can load it.
 */
import { z } from "zod";
import categoriesJson from "../../prices/material-categories.json";
import recipesJson from "../../prices/material-recipes.json";

export const PACK_UNITS = ["л", "кг", "м²", "м.п.", "шт"] as const;
export type PackUnit = (typeof PACK_UNITS)[number];

const isoDate = z.string().regex(/^\d{4}-\d{2}-\d{2}$/, "Дата у форматі РРРР-ММ-ДД");
const specValue = z.union([z.string().min(1), z.number().finite()]);

/* ---------- categories ---------- */

export const categorySchema = z.object({
  id: z.string().regex(/^[a-z-]+$/),
  label: z.string().min(2),
  units: z.array(z.enum(PACK_UNITS)).min(1),
  /** layer = consumption per one layer; mm = per 1 mm of thickness. */
  basis: z.enum(["layer", "mm"]),
  /** Characteristics that must match for products to count as equivalent. */
  compareBy: z.array(z.object({ key: z.string().min(1), label: z.string().min(2) })).min(1),
});
export type MaterialCategory = z.infer<typeof categorySchema>;

export const MATERIAL_CATEGORIES: MaterialCategory[] = z
  .object({ version: z.literal(1), categories: z.array(categorySchema) })
  .parse(categoriesJson).categories;
export const CATEGORY_BY_ID: Record<string, MaterialCategory> = Object.fromEntries(MATERIAL_CATEGORIES.map((c) => [c.id, c]));

/* ---------- recipes ---------- */

export const recipeSchema = z.object({
  /** Estimate item key from prices/items.json. */
  item: z.string(),
  components: z
    .array(
      z.object({
        slot: z.string().regex(/^[a-z-]+$/),
        category: z.string(),
        /** Number of layers (basis "layer") or thickness in mm (basis "mm"). */
        layers: z.number().positive().max(200),
        /** Reserve for cutting, losses and uneven base, %. */
        wastePercent: z.number().min(0).max(50),
      }),
    )
    .min(1),
});
export type MaterialRecipe = z.infer<typeof recipeSchema>;

export const MATERIAL_RECIPES: MaterialRecipe[] = z
  .object({ version: z.literal(1), recipes: z.array(recipeSchema) })
  .parse(recipesJson).recipes;
export const RECIPE_BY_ITEM: Record<string, MaterialRecipe> = Object.fromEntries(MATERIAL_RECIPES.map((r) => [r.item, r]));

/* ---------- products ---------- */

export const productSchema = z.object({
  /** Optional stable id; computed by productId(). */
  id: z.string().min(3).optional(),
  /** Material category id from prices/material-categories.json. */
  category: z.string(),
  /** Material level the product is meant for. Omit if it fits any level. */
  level: z.enum(["economy", "standard", "premium"]).optional(),
  brand: z.string().min(1),
  model: z.string().min(1),
  /** Full name as the shop shows it. */
  name: z.string().min(2),
  /** Characteristics from the product card; must include the category's compareBy keys. */
  specs: z.record(z.string(), specValue),
  /** One pack as sold: 10 л, 25 кг, 2,13 м², 2,5 м.п., 1 шт. */
  pack: z.object({ amount: z.number().positive().max(100_000), unit: z.enum(PACK_UNITS) }),
  /**
   * Consumption from the manufacturer's data sheet: `amount` of the pack unit per
   * one unit of the estimate item (`per`), for one layer or 1 mm (category basis).
   */
  consumption: z.object({
    amount: z.number().positive().max(10_000),
    unit: z.enum(PACK_UNITS),
    per: z.enum(["м²", "м.п.", "шт"]),
    source: z.object({ name: z.string().min(2), url: z.string().url() }).optional(),
    note: z.string().optional(),
  }),
  /** UAH per pack. */
  price: z.number().positive().max(1_000_000),
  store: z.object({ name: z.string().min(2), url: z.string().url().optional() }),
  /** Product page in the shop. */
  url: z.string().url(),
  checkedAt: isoDate,
  verified: z.boolean(),
  method: z.enum(["manual", "import", "auto"]),
  note: z.string().optional(),
});
export type ProductData = z.infer<typeof productSchema>;

export const productsFileSchema = z.object({
  version: z.literal(1),
  kind: z.literal("products"),
  city: z.string(),
  currency: z.literal("UAH"),
  maxAgeDays: z.number().int().positive(),
  products: z.array(productSchema),
});
export type ProductsFileData = z.infer<typeof productsFileSchema>;

/** Deterministic id: the same product, pack and shop is one record. */
export function productId(p: Pick<ProductData, "category" | "brand" | "model" | "pack" | "store">): string {
  return [p.category, p.brand, p.model, `${p.pack.amount}${p.pack.unit}`, p.store.name].map((x) => String(x).trim().toLowerCase()).join("|");
}

/** Problems that make a product unusable. */
export function checkProduct(p: ProductData): string[] {
  const out: string[] = [];
  const c = CATEGORY_BY_ID[p.category];
  if (!c) return [`невідомий тип матеріалу «${p.category}» — його немає в prices/material-categories.json`];
  if (!c.units.includes(p.pack.unit)) out.push(`фасування в «${p.pack.unit}», а для «${c.label}» допустимо: ${c.units.join(", ")}`);
  if (p.consumption.unit !== p.pack.unit) out.push(`норма витрати в «${p.consumption.unit}», а фасування в «${p.pack.unit}» — мають збігатися`);
  for (const k of c.compareBy) {
    if (p.specs[k.key] === undefined || p.specs[k.key] === "") out.push(`не вказано характеристику «${k.label}» (specs.${k.key})`);
  }
  if (p.id && p.id !== productId(p)) out.push(`id має бути «${productId(p)}»`);
  return out;
}

/** The characteristics that decide equivalence, as one comparable string. */
export function specSignature(p: Pick<ProductData, "category" | "specs">): string {
  const c = CATEGORY_BY_ID[p.category];
  return (c?.compareBy ?? []).map((k) => `${k.key}=${String(p.specs[k.key] ?? "").trim().toLowerCase()}`).join(";");
}

/** «Клас стійкості до миття (EN 13300): 2, Ступінь блиску: матова» */
export function specText(p: Pick<ProductData, "category" | "specs">): string {
  const c = CATEGORY_BY_ID[p.category];
  return (c?.compareBy ?? []).map((k) => `${k.label}: ${p.specs[k.key]}`).join(", ");
}
