/**
 * CSV → price records, and merging records into a city catalog.
 * Shared by `prices:import` and the "file" adapter.
 */
import {
  CATALOG_CITIES,
  categoryOf,
  priceRecordSchema,
  recordId,
  type CatalogCity,
  type PriceRecordData,
} from "../src/lib/price-catalog";

export function parseCsv(text: string): string[][] {
  const firstLine = text.split(/\r?\n/, 1)[0] ?? "";
  const sep = (firstLine.match(/;/g)?.length ?? 0) > (firstLine.match(/,/g)?.length ?? 0) ? ";" : ",";
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        cell += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cell += ch;
    } else if (ch === '"') quoted = true;
    else if (ch === sep) {
      row.push(cell);
      cell = "";
    } else if (ch === "\n" || ch === "\r") {
      if (ch === "\r" && text[i + 1] === "\n") i++;
      row.push(cell);
      if (row.some((c) => c.trim() !== "")) rows.push(row);
      row = [];
      cell = "";
    } else cell += ch;
  }
  row.push(cell);
  if (row.some((c) => c.trim() !== "")) rows.push(row);
  return rows;
}

const num = (s: string): number => {
  const t = s.replace(/\s| |₴|грн\.?/gi, "").replace(",", ".");
  return t === "" ? NaN : Number(t);
};
const bool = (s: string) => ["true", "так", "yes", "1", "+"].includes(s.trim().toLowerCase());
/** Accepts 2026-10-01 and the Excel-style 01.10.2026. */
const date = (s: string) => {
  const m = s.trim().match(/^(\d{1,2})\.(\d{1,2})\.(\d{4})$/);
  return m ? `${m[3]}-${m[2].padStart(2, "0")}-${m[1].padStart(2, "0")}` : s.trim();
};
const PARTS: Record<string, "material" | "labour"> = {
  material: "material",
  матеріали: "material",
  матеріал: "material",
  labour: "labour",
  labor: "labour",
  робота: "labour",
  роботи: "labour",
};

export interface CsvRecord extends PriceRecordData {
  id: string;
  city: CatalogCity;
}

/**
 * Columns: city (or --city), item, name, part, level, unit, amount,
 * sourceName, sourceUrl, sourceId, checkedAt, verified, note. Category is
 * taken from the item key; a `category` column, if present, must match it.
 */
export function csvToRecords(
  text: string,
  opts: { city?: CatalogCity; method?: PriceRecordData["method"] } = {},
): { records: CsvRecord[]; errors: string[] } {
  const rows = parseCsv(text.replace(/^﻿/, ""));
  const [header = [], ...data] = rows;
  const errors: string[] = [];
  const col = (name: string) => header.findIndex((h) => h.trim() === name);
  const need = ["item", "name", "part", "unit", "amount", "sourceName", "sourceUrl", "checkedAt", "verified"];
  if (!opts.city) need.push("city");
  for (const n of need) if (col(n) < 0) errors.push(`немає стовпця «${n}»`);
  if (errors.length) return { records: [], errors };
  const get = (r: string[], name: string) => (col(name) >= 0 ? (r[col(name)] ?? "").trim() : "");

  const records: CsvRecord[] = [];
  data.forEach((r, i) => {
    const line = `рядок ${i + 2}`;
    const city = (get(r, "city") || opts.city || "") as CatalogCity;
    if (!CATALOG_CITIES.includes(city)) return errors.push(`${line}: невідоме місто «${city}»`);
    if (opts.city && get(r, "city") && get(r, "city") !== opts.city) {
      return errors.push(`${line}: місто «${get(r, "city")}», а імпорт для «${opts.city}»`);
    }
    const item = get(r, "item");
    const part = PARTS[get(r, "part").toLowerCase()];
    if (!part) return errors.push(`${line}: part має бути material/labour (матеріали/робота)`);
    const category = get(r, "category") || categoryOf(item);
    const candidate = {
      item,
      name: get(r, "name"),
      category,
      part,
      ...(get(r, "level") ? { level: get(r, "level") } : {}),
      unit: get(r, "unit"),
      amount: num(get(r, "amount")),
      source: {
        name: get(r, "sourceName"),
        url: get(r, "sourceUrl"),
        ...(get(r, "sourceId") ? { id: get(r, "sourceId") } : {}),
      },
      checkedAt: date(get(r, "checkedAt")),
      verified: bool(get(r, "verified")),
      method: opts.method ?? "import",
      ...(get(r, "note") ? { note: get(r, "note") } : {}),
    };
    const parsed = priceRecordSchema.safeParse(candidate);
    if (!parsed.success) {
      return errors.push(`${line}: ${parsed.error.issues.map((x) => `${x.path.join(".")} — ${x.message}`).join("; ")}`);
    }
    records.push({ ...parsed.data, id: recordId(parsed.data), city });
  });
  return { records, errors };
}

/**
 * Adds records to a catalog. A record from the same source for the same item,
 * part and level replaces the old one unless the old one was checked later.
 * Records from other sources are kept side by side.
 */
export function mergeRecords(existing: PriceRecordData[], incoming: PriceRecordData[]): PriceRecordData[] {
  const map = new Map(existing.map((r) => [r.id ?? recordId(r), { ...r, id: r.id ?? recordId(r) }]));
  for (const r of incoming) {
    const id = recordId(r);
    const prev = map.get(id);
    if (!prev || prev.checkedAt <= r.checkedAt) map.set(id, { ...r, id });
  }
  return [...map.values()].sort((a, b) => a.id!.localeCompare(b.id!));
}

/** Strips CSV-only fields so the record matches the city file format. */
export const toFileRecord = ({ city: _city, ...r }: CsvRecord): PriceRecordData => {
  void _city;
  return r;
};
