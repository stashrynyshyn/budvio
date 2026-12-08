/**
 * Contract for automatic price collection.
 *
 * An adapter knows how to read prices from one kind of source (a supplier's
 * price-list file, a shop's public catalog, an open dataset…) and returns them
 * in the catalog's terms. It never decides that a price is correct: everything
 * it returns lands in prices/incoming/ with verified=false and waits for a
 * person to check it (`npm run prices:accept`).
 *
 * Rules for new adapters:
 * - no paid APIs; respect the site's terms and robots.txt;
 * - map to existing item keys (prices/items.json) and units, or skip the row;
 * - always fill source.name, source.url and checkedAt (the day of collection).
 */
import type { CatalogCity } from "../../src/lib/price-catalog";
import type { ItemUnit, MaterialLevel } from "../../src/lib/types";

export interface RawPrice {
  item: string;
  name: string;
  part: "material" | "labour";
  level?: MaterialLevel;
  unit: ItemUnit;
  amount: number;
  source: { name: string; url: string; id?: string };
  checkedAt: string;
  note?: string;
}

export interface AdapterContext {
  city: CatalogCity;
  /** Optional input (a file path) passed with --input. */
  input?: string;
  now: Date;
}

export interface AdapterResult {
  prices: RawPrice[];
  /** Rows the adapter could not map, with a reason, for the report. */
  skipped: string[];
}

export interface PriceAdapter {
  id: string;
  description: string;
  collect(ctx: AdapterContext): Promise<AdapterResult>;
}
