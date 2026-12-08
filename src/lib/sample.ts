/** A fixed sample input used for the demo result on the home page and /estimate/demo. */
import { calculateEstimate } from "./calculate";
import { typicalLayout } from "./layouts";
import type { CalculatorInput, Estimate } from "./types";

export const SAMPLE_ESTIMATE_ID = "demo";

export const SAMPLE_INPUT: CalculatorInput = {
  propertyType: "apartment",
  region: "kyiv",
  area: 54,
  condition: "shell",
  repairType: "full",
  materialLevel: "standard",
  layoutMode: "typical",
  roomCount: 2,
  rooms: typicalLayout(54, 2, "apartment").map((r, i) => ({ ...r, id: `sample-${i}` })),
};

let cached: Estimate | null = null;
export function sampleEstimate(): Estimate {
  cached ??= calculateEstimate(SAMPLE_INPUT, SAMPLE_ESTIMATE_ID, undefined, new Date("2026-10-21T09:00:00Z"));
  return cached;
}
