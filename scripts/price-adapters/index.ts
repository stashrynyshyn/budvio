/** Registered adapters. Add a new one here and reference it from prices/sources.json (update: "auto", adapter: "<id>"). */
import { fileAdapter } from "./file";
import type { PriceAdapter } from "./types";

export const ADAPTERS: Record<string, PriceAdapter> = {
  [fileAdapter.id]: fileAdapter,
};
