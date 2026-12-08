/**
 * "file" adapter: reads a price list exported to CSV or JSON (for example, a
 * supplier's monthly price list) and turns it into catalog records for review.
 * Same columns as `prices:import` (see prices/README.md).
 */
import { readFileSync } from "node:fs";
import { csvToRecords } from "../price-csv";
import type { PriceAdapter } from "./types";

export const fileAdapter: PriceAdapter = {
  id: "file",
  description: "Прайс-лист із локального файлу CSV або JSON (--input шлях)",
  async collect({ input, city }) {
    if (!input) throw new Error("Вкажіть файл: --input прайс.csv");
    const text = readFileSync(input, "utf8");
    if (input.toLowerCase().endsWith(".json")) {
      const data = JSON.parse(text);
      const rows = Array.isArray(data) ? data : data.prices;
      if (!Array.isArray(rows)) throw new Error("JSON має бути масивом цін або об'єктом із полем prices");
      return { prices: rows, skipped: [] };
    }
    const { records, errors } = csvToRecords(text, { city, method: "auto" });
    return {
      prices: records.map((r) => ({
        item: r.item,
        name: r.name,
        part: r.part,
        ...(r.level ? { level: r.level } : {}),
        unit: r.unit,
        amount: r.amount,
        source: { name: r.source.name, url: r.source.url, ...(r.source.id ? { id: r.source.id } : {}) },
        checkedAt: r.checkedAt,
        ...(r.note ? { note: r.note } : {}),
      })),
      skipped: errors,
    };
  },
};
