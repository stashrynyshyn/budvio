"use client";

/**
 * Calculator state: the draft answers, the current step and saved estimates.
 * Persisted to localStorage (version 2) with validation on load, so corrupted
 * or outdated data never breaks the page — it is repaired or dropped.
 */
import { useSyncExternalStore } from "react";
import { create } from "zustand";
import { persist, type PersistStorage, type StorageValue } from "zustand/middleware";
import { migratePersisted, sanitizePersisted, type PersistedState } from "./persistence";
import type { CalculatorInput, Estimate } from "./types";

export type Draft = Partial<CalculatorInput> & {
  /** Set when the user edits a saved estimate; recalculating creates a new one. */
  basedOn?: string;
};

export const STEP_COUNT = 4;
/** Oldest estimates beyond this count are removed. */
export const MAX_ESTIMATES = 30;

export const initialDraft: Draft = { layoutMode: "typical", roomCount: 2, rooms: [], region: "unspecified" };

interface CalculatorState extends PersistedState {
  updateDraft: (patch: Draft) => void;
  goToStep: (step: number) => void;
  /** Saves a new estimate. Never overwrites: ids are unique. */
  saveEstimate: (estimate: Estimate) => void;
  deleteEstimate: (id: string) => void;
  resetDraft: () => void;
  /** Loads a saved estimate's answers back into the calculator at a given step. */
  loadDraft: (draft: Draft, step: number) => void;
}

/**
 * localStorage wrapper that never throws: unavailable storage (private mode,
 * quota), invalid JSON or a wrong shape all read as "nothing saved".
 */
const safeStorage: PersistStorage<PersistedState> = {
  getItem: (name) => {
    try {
      const raw = localStorage.getItem(name);
      if (!raw) return null;
      const parsed = JSON.parse(raw) as StorageValue<PersistedState>;
      if (!parsed || typeof parsed !== "object" || !("state" in parsed)) throw new Error("bad shape");
      return parsed;
    } catch {
      try {
        localStorage.removeItem(name);
      } catch {
        /* ignore */
      }
      return null;
    }
  },
  setItem: (name, value) => {
    try {
      localStorage.setItem(name, JSON.stringify(value));
    } catch {
      /* storage full or unavailable: keep working in memory */
    }
  },
  removeItem: (name) => {
    try {
      localStorage.removeItem(name);
    } catch {
      /* ignore */
    }
  },
};

const clampStep = (n: number) => Math.min(Math.max(Math.round(n) || 1, 1), STEP_COUNT);

export const useCalculatorStore = create<CalculatorState>()(
  persist(
    (set) => ({
      draft: initialDraft,
      step: 1,
      estimates: {},
      updateDraft: (patch) => set((s) => ({ draft: { ...s.draft, ...patch } })),
      goToStep: (step) => set({ step: clampStep(step) }),
      saveEstimate: (estimate) =>
        set((s) => {
          const all = { ...s.estimates, [estimate.id]: estimate };
          const ids = Object.values(all)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
            .map((e) => e.id);
          for (const old of ids.slice(MAX_ESTIMATES)) delete all[old];
          return { estimates: all };
        }),
      deleteEstimate: (id) =>
        set((s) => {
          const rest = { ...s.estimates };
          delete rest[id];
          return { estimates: rest };
        }),
      resetDraft: () => set({ draft: initialDraft, step: 1 }),
      loadDraft: (draft, step) => set({ draft: { ...initialDraft, ...draft }, step: clampStep(step) }),
    }),
    {
      // Storage key kept from the Remontly name so saved estimates survive the rename to Budvio.
      name: "remontly-calculator",
      version: 2,
      storage: safeStorage,
      partialize: (s): PersistedState => ({ draft: s.draft, step: s.step, estimates: s.estimates }),
      migrate: (persisted, version) => migratePersisted(persisted, version),
      merge: (persisted, current) => ({ ...current, ...sanitizePersisted(persisted) }),
    },
  ),
);

/** True once persisted state has been loaded on the client. */
export function useHydrated(): boolean {
  return useSyncExternalStore(
    (cb) => useCalculatorStore.persist.onFinishHydration(cb),
    () => useCalculatorStore.persist.hasHydrated(),
    () => false,
  );
}

/** Saved estimates, newest first. */
export function sortedEstimates(estimates: Record<string, Estimate>): Estimate[] {
  return Object.values(estimates).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

/** Narrows a draft to a full input once every required field is present. */
export function draftToInput(d: Draft): CalculatorInput | null {
  if (
    !d.propertyType ||
    !d.region ||
    typeof d.area !== "number" ||
    !d.condition ||
    !d.repairType ||
    !d.materialLevel ||
    !d.layoutMode ||
    typeof d.roomCount !== "number"
  ) {
    return null;
  }
  return {
    propertyType: d.propertyType,
    region: d.region,
    area: d.area,
    condition: d.condition,
    repairType: d.repairType,
    materialLevel: d.materialLevel,
    layoutMode: d.layoutMode,
    roomCount: d.roomCount,
    ...(d.kitchenLayout ? { kitchenLayout: d.kitchenLayout } : {}),
    roomKind: d.roomKind,
    rooms: d.rooms ?? [],
    ...(d.exclusions ? { exclusions: d.exclusions } : {}),
    ...(d.itemOverrides ? { itemOverrides: d.itemOverrides } : {}),
    ...(d.savings?.length ? { savings: d.savings } : {}),
  };
}

export function newEstimateId(): string {
  const bytes = new Uint8Array(8);
  crypto.getRandomValues(bytes);
  return Array.from(bytes, (b) => (b % 36).toString(36)).join("");
}
