/**
 * CSV → products (concrete materials in shops), and merging into a city product file.
 * Used by `npm run prices:import-products`.
 */
import { CATEGORY_BY_ID, productId, productSchema, type ProductData } from "../src/lib/material-schema";
import { parseCsv } from "./price-csv";

const num = (s: string): number => {
  const t = s.replace(/\s| |₴|грн\.?/gi, "").replace(",", ".");
  return t === "" ? NaN : Number(t);
};
const bool = (s: string) => ["true", "так", "yes", "1", "+"].includes(s.trim().toLowerCase());
const date = (s: string) => {
  const m = s.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : s.trim();
};

/** «washClass=2 | sheen=матова» → { washClass: 2, sheen: "матова" } */
export function parseSpecs(s: string): Record<string, string | number> {
  const out: Record<string, string | number> = {};
  for (const part of s.split("|")) {
    const i = part.indexOf("=");
    if (i < 0) continue;
    const k = part.slice(0, i).trim();
    const v = part.slice(i + 1).trim();
    if (!k || !v) continue;
    const n = Number(v.replace(",", "."));
    out[k] = /^-?\d+([.,]\d+)?$/.test(v) && Number.isFinite(n) ? n : v;
  }
  return out;
}

export const PRODUCT_COLUMNS = [
  "category",
  "level",
  "brand",
  "model",
  "name",
  "specs",
  "packAmount",
  "packUnit",
  "consumption",
  "consumptionPer",
  "consumptionSourceName",
  "consumptionSourceUrl",
  "price",
  "storeName",
  "storeUrl",
  "url",
  "checkedAt",
  "verified",
  "note",
] as const;

export function csvToProducts(text: string, method: ProductData["method"] = "import"): { products: (ProductData & { id: string })[]; errors: string[] } {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  const [header = [], ...data] = rows;
  const errors: string[] = [];
  const col = (name: string) => header.findIndex((h) => h.trim() === name);
  const need = ["category", "brand", "model", "name", "specs", "packAmount", "packUnit", "consumption", "consumptionPer", "price", "storeName", "url", "checkedAt", "verified"];
  for (const n of need) if (col(n) < 0) errors.push(`немає стовпця «${n}»`);
  if (errors.length) return { products: [], errors };
  const get = (r: string[], name: string) => (col(name) >= 0 ? (r[col(name)] ?? "").trim() : "");

  const products: (ProductData & { id: string })[] = [];
  data.forEach((r, i) => {
    const line = `рядок ${i + 2}`;
    const unit = get(r, "packUnit");
    const candidate = {
      category: get(r, "category"),
      ...(get(r, "level") ? { level: get(r, "level") } : {}),
      brand: get(r, "brand"),
      model: get(r, "model"),
      name: get(r, "name"),
      specs: parseSpecs(get(r, "specs")),
      pack: { amount: num(get(r, "packAmount")), unit },
      consumption: {
        amount: num(get(r, "consumption")),
        unit,
        per: get(r, "consumptionPer"),
        ...(get(r, "consumptionSourceUrl")
          ? { source: { name: get(r, "consumptionSourceName") || "Технічний лист виробника", url: get(r, "consumptionSourceUrl") } }
          : {}),
      },
      price: num(get(r, "price")),
      store: { name: get(r, "storeName"), ...(get(r, "storeUrl") ? { url: get(r, "storeUrl") } : {}) },
      url: get(r, "url"),
      checkedAt: date(get(r, "checkedAt")),
      verified: bool(get(r, "verified")),
      method,
      ...(get(r, "note") ? { note: get(r, "note") } : {}),
    };
    const parsed = productSchema.safeParse(candidate);
    if (!parsed.success) {
      return errors.push(`${line}: ${parsed.error.issues.map((x) => `${x.path.join(".")} — ${x.message}`).join("; ")}`);
    }
    if (!CATEGORY_BY_ID[parsed.data.category]) return errors.push(`${line}: невідомий тип матеріалу «${parsed.data.category}»`);
    products.push({ ...parsed.data, id: productId(parsed.data) });
  });
  return { products, errors };
}

/**
 * Adds products. The same product, pack and shop replaces the old record unless
 * the old one was checked later; other products stay side by side.
 */
export function mergeProducts(existing: ProductData[], incoming: ProductData[]): (ProductData & { id: string })[] {
  const map = new Map(existing.map((p) => [p.id ?? productId(p), { ...p, id: p.id ?? productId(p) }]));
  for (const p of incoming) {
    const id = productId(p);
    const prev = map.get(id);
    if (!prev || prev.checkedAt <= p.checkedAt) map.set(id, { ...p, id });
  }
  return [...map.values()].sort((a, b) => a.id.localeCompare(b.id));
}
