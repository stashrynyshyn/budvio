/**
 * Validation and migration of persisted calculator state.
 * Pure functions so they can be unit-tested without a browser.
 */
import { z } from "zod";
import { ENGINE_VERSION, calculateEstimate } from "./calculate";
import { inputSchema } from "./validation";
import { DEFAULT_PRICE_BOOK } from "./price-catalog";
import type { CalculatorInput, Estimate } from "./types";
import type { Draft } from "./store";

export interface PersistedState {
  draft: Draft;
  step: number;
  estimates: Record<string, Estimate>;
}

const EMPTY: PersistedState = {
  draft: { layoutMode: "typical", roomCount: 2, rooms: [], region: "unspecified" },
  step: 1,
  estimates: {},
};

/** A draft is partial, so each field is checked on its own and dropped if invalid. */
const draftFieldSchemas = inputSchema.partial().extend({ basedOn: z.string().optional() }).shape;

export function sanitizeDraft(raw: unknown): Draft {
  if (!raw || typeof raw !== "object") return { ...EMPTY.draft };
  const out: Record<string, unknown> = { ...EMPTY.draft };
  for (const [key, schema] of Object.entries(draftFieldSchemas)) {
    const value = (raw as Record<string, unknown>)[key];
    if (value === undefined) continue;
    const parsed = (schema as z.ZodTypeAny).safeParse(value);
    if (parsed.success) out[key] = parsed.data;
  }
  return out as Draft;
}

const estimateShape = z.object({
  id: z.string().min(1),
  createdAt: z.string(),
  engineVersion: z.literal(ENGINE_VERSION),
  input: inputSchema,
  budget: z.number().finite().positive(),
  low: z.number().finite().nonnegative(),
  high: z.number().finite().positive(),
  reserve: z.number().finite().nonnegative(),
  groups: z.array(z.object({ group: z.string(), amount: z.number().finite() })).min(1),
});

/**
 * Keeps estimates that are structurally sound. Estimates from an older engine
 * are recalculated from their own answers (same id and date); anything that
 * cannot be read or recalculated is dropped.
 */
export function sanitizeEstimates(raw: unknown): Record<string, Estimate> {
  if (!raw || typeof raw !== "object") return {};
  const out: Record<string, Estimate> = {};
  for (const [id, value] of Object.entries(raw as Record<string, unknown>)) {
    // Keep as is only if built by this engine with the current price catalog;
    // otherwise recalculate from the saved answers and edits (same id and date).
    if (
      estimateShape.safeParse(value).success &&
      (value as Estimate).id === id &&
      (value as Estimate).catalogVersion === DEFAULT_PRICE_BOOK.version
    ) {
      out[id] = value as Estimate;
      continue;
    }
    const old = value as { id?: unknown; createdAt?: unknown; input?: unknown } | null;
    if (!old || old.id !== id) continue;
    const input = inputSchema.safeParse(migrateItemKeys(old.input));
    if (!input.success) continue;
    try {
      const created = typeof old.createdAt === "string" ? new Date(old.createdAt) : new Date();
      out[id] = calculateEstimate(input.data, id, undefined, Number.isNaN(created.getTime()) ? new Date() : created);
    } catch {
      /* unrecoverable: drop */
    }
  }
  return out;
}

/**
 * Engine v5 split «floor:covering» into laminate (dry rooms) and «floor:tile»
 * (kitchen, bathroom, toilet). Moves edits of wet-room floors to the new key.
 */
export function migrateItemKeys(raw: unknown): unknown {
  if (!raw || typeof raw !== "object") return raw;
  const input = raw as {
    propertyType?: string;
    roomKind?: string;
    rooms?: { id: string; kind: string }[];
    itemOverrides?: Record<string, Record<string, unknown>>;
  };
  if (!input.itemOverrides) return raw;
  const isWet = (kind?: string) => ["kitchen", "bathroom", "toilet"].includes(kind ?? "");
  const wet = new Set((input.rooms ?? []).filter((r) => isWet(r.kind)).map((r) => r.id));
  if (input.propertyType === "room" && isWet(input.roomKind)) wet.add("single-room");
  const overrides: Record<string, Record<string, unknown>> = {};
  for (const [roomId, items] of Object.entries(input.itemOverrides)) {
    overrides[roomId] = {};
    for (const [key, v] of Object.entries(items ?? {})) {
      overrides[roomId][wet.has(roomId) && key === "floor:covering" ? "floor:tile" : key] = v;
    }
  }
  return { ...input, itemOverrides: overrides };
}

export function sanitizePersisted(raw: unknown): PersistedState {
  if (!raw || typeof raw !== "object") return { ...EMPTY };
  const r = raw as Record<string, unknown>;
  const step = typeof r.step === "number" && Number.isFinite(r.step) ? Math.min(Math.max(Math.round(r.step), 1), 4) : 1;
  return { draft: sanitizeDraft(r.draft), step, estimates: sanitizeEstimates(r.estimates) };
}

/* ------------------------------------------------------------------ */
/* v1 → v2                                                             */
/* ------------------------------------------------------------------ */

const V1_PROPERTY: Record<string, CalculatorInput["propertyType"]> = {
  "apartment-new": "apartment",
  "apartment-old": "apartment",
  house: "house",
};
const V1_REPAIR: Record<string, CalculatorInput["repairType"]> = {
  cosmetic: "cosmetic",
  standard: "capital",
  capital: "full",
};

function migrateInputV1(raw: unknown): Partial<CalculatorInput> {
  if (!raw || typeof raw !== "object") return {};
  const r = raw as Record<string, unknown>;
  const out: Record<string, unknown> = { ...r };
  if (typeof r.propertyType === "string") out.propertyType = V1_PROPERTY[r.propertyType];
  if (typeof r.repairType === "string") out.repairType = V1_REPAIR[r.repairType];
  return out as Partial<CalculatorInput>;
}

/**
 * Upgrades state saved by older versions. Old estimates are recalculated with the
 * current engine from their answers; any that cannot be recalculated are dropped.
 */
export function migratePersisted(persisted: unknown, version: number): PersistedState {
  if (!persisted || typeof persisted !== "object") return { ...EMPTY };
  const p = persisted as Record<string, unknown>;
  if (version >= 2) return sanitizePersisted(p);

  const draft = sanitizeDraft(migrateInputV1(p.draft));
  const estimates: Record<string, Estimate> = {};
  if (p.estimates && typeof p.estimates === "object") {
    for (const [id, old] of Object.entries(p.estimates as Record<string, unknown>)) {
      try {
        const o = old as { input?: unknown; createdAt?: string };
        const input = inputSchema.parse(migrateInputV1(o.input));
        estimates[id] = calculateEstimate(input, id, undefined, new Date(o.createdAt ?? Date.now()));
      } catch {
        /* unrecoverable: drop */
      }
    }
  }
  return { draft, step: typeof p.step === "number" ? p.step : 1, estimates };
}
