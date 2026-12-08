/**
 * DEMO PRICE CATALOG — NOT MARKET PRICES.
 *
 * Every number here is an illustrative placeholder chosen only to make the
 * calculator behave plausibly in a demo. None of them was taken from a real
 * price list, contractor or survey. Replace this catalog with a real, dated,
 * sourced one before showing estimates as anything other than a demonstration.
 */
import type {
  Condition,
  MaterialLevel,
  PriceSource,
  PropertyType,
  RegionId,
  RepairType,
  Room,
  RoomKind,
} from "./types";
import { kitchenZoneArea } from "./layouts";

/** Room kinds with their own cost profile. A kitchen-living room is priced as its two zones. */
export type BaseRoomKind = Exclude<RoomKind, "kitchen-living">;

export type LabourGroup = "labour" | "demolition" | "electrical" | "plumbing";

export interface RoomWorkProfile {
  /** Split of general labour, materials and demolition across surfaces. Sums to 1. */
  surfaces: { floor: number; walls: number; ceiling: number };
  /** Share of the room's materials that belongs to electrical work. */
  materialsElectrical: number;
  /** Share of the room's materials that belongs to plumbing (0 for dry rooms). */
  materialsPlumbing: number;
  /** Share of the room's demolition that is removing old plumbing fixtures. */
  demolitionPlumbing: number;
  /** Wet rooms carry the plumbing works of the whole scope. */
  wet: boolean;
}

const dry = (floor: number, walls: number, ceiling: number): RoomWorkProfile => ({
  surfaces: { floor, walls, ceiling },
  materialsElectrical: 0.08,
  materialsPlumbing: 0,
  demolitionPlumbing: 0,
  wet: false,
});

export interface PriceCatalog {
  source: PriceSource;
  /** Labour, UAH per weighted m². */
  labourPerM2: Record<RepairType, number>;
  /** Materials, UAH per weighted m², before the repair-type usage factor. */
  materialsPerM2: Record<MaterialLevel, number>;
  /** How much of the material budget each repair type uses. */
  materialsUse: Record<RepairType, number>;
  regionFactor: Record<RegionId, number>;
  /** Applies to labour only. */
  conditionFactor: Record<Condition, number>;
  propertyFactor: Record<PropertyType, number>;
  /** Cost intensity of a room relative to an average m². */
  roomIntensity: Record<BaseRoomKind, number>;
  /** Split of labour across groups, per repair type. Each row sums to 1. */
  labourSplit: Record<RepairType, Record<LabourGroup, number>>;
  /** How room costs split between floor, walls and ceiling, and what goes to services. */
  roomWork: Record<BaseRoomKind, RoomWorkProfile>;
  /** Additional costs (waste removal, delivery, lifting, consumables), share of base. */
  additionalPercent: number;
  /** Recommended contingency, share of budget, shown on top of it. */
  reservePercent: number;
  /** Half-width of the shown range around the budget. */
  rangeSpread: number;
}

export const DEMO_CATALOG: PriceCatalog = {
  source: {
    id: "demo-catalog-v2",
    label: "Демонстраційний каталог",
    isDemo: true,
    updatedAt: "2026-10-21",
  },
  labourPerM2: { cosmetic: 1800, capital: 4600, full: 6400 },
  materialsPerM2: { economy: 2600, standard: 4800, premium: 9500 },
  materialsUse: { cosmetic: 0.5, capital: 1.0, full: 1.2 },
  regionFactor: {
    unspecified: 1.0,
    kyiv: 1.2,
    "kyiv-oblast": 1.08,
    lviv: 1.1,
    odesa: 1.05,
    dnipro: 1.0,
    kharkiv: 0.95,
    zaporizhzhia: 0.93,
    vinnytsia: 0.95,
    "ivano-frankivsk": 0.98,
    other: 0.92,
  },
  conditionFactor: { shell: 1.0, "needs-full": 1.12, "needs-cosmetic": 1.0, good: 0.92 },
  propertyFactor: { apartment: 1.0, house: 1.12, room: 1.05 },
  roomIntensity: {
    living: 0.85,
    bedroom: 0.85,
    kids: 0.85,
    kitchen: 1.35,
    bathroom: 2.1,
    toilet: 1.9,
    hallway: 0.9,
    balcony: 0.8,
    other: 0.9,
  },
  labourSplit: {
    cosmetic: { labour: 0.82, demolition: 0.08, electrical: 0.05, plumbing: 0.05 },
    capital: { labour: 0.58, demolition: 0.12, electrical: 0.16, plumbing: 0.14 },
    full: { labour: 0.62, demolition: 0.06, electrical: 0.17, plumbing: 0.15 },
  },
  roomWork: {
    living: dry(0.38, 0.44, 0.18),
    bedroom: dry(0.38, 0.44, 0.18),
    kids: dry(0.38, 0.44, 0.18),
    hallway: dry(0.36, 0.48, 0.16),
    other: dry(0.38, 0.44, 0.18),
    balcony: dry(0.4, 0.45, 0.15),
    kitchen: { surfaces: { floor: 0.3, walls: 0.5, ceiling: 0.2 }, materialsElectrical: 0.1, materialsPlumbing: 0.1, demolitionPlumbing: 0.1, wet: true },
    bathroom: { surfaces: { floor: 0.3, walls: 0.55, ceiling: 0.15 }, materialsElectrical: 0.06, materialsPlumbing: 0.22, demolitionPlumbing: 0.15, wet: true },
    toilet: { surfaces: { floor: 0.3, walls: 0.55, ceiling: 0.15 }, materialsElectrical: 0.05, materialsPlumbing: 0.25, demolitionPlumbing: 0.15, wet: true },
  },
  additionalPercent: 0.06,
  reservePercent: 0.1,
  rangeSpread: 0.15,
};

/* ------------------------------------------------------------------ */
/* Rooms as zones                                                      */
/* ------------------------------------------------------------------ */

/**
 * A room as priced zones. Ordinary rooms are one zone; a kitchen-living room
 * is a kitchen zone plus a living zone, so the kitchen part costs like a
 * kitchen and the rest like a living room — while floor, walls and ceiling
 * still belong to one room and are counted once.
 */
export function roomZones(room: Room): { kind: BaseRoomKind; area: number }[] {
  if (room.kind !== "kitchen-living") return [{ kind: room.kind, area: room.area }];
  const kitchen = kitchenZoneArea(room.area);
  return [
    { kind: "kitchen", area: kitchen },
    { kind: "living", area: room.area - kitchen },
  ];
}

/** Cost weight of a room: area × intensity, per zone. */
export function roomWeight(room: Room, catalog: PriceCatalog = DEMO_CATALOG): number {
  return roomZones(room).reduce((s, z) => s + z.area * catalog.roomIntensity[z.kind], 0);
}

/** Weight of the room's wet zones; only these carry plumbing works. */
export function roomWetWeight(room: Room, catalog: PriceCatalog = DEMO_CATALOG): number {
  return roomZones(room).reduce((s, z) => s + (catalog.roomWork[z.kind].wet ? z.area * catalog.roomIntensity[z.kind] : 0), 0);
}

/** Work profile of a room; for a kitchen-living room, its zones blended by cost weight. */
export function roomProfile(room: Room, catalog: PriceCatalog = DEMO_CATALOG): RoomWorkProfile {
  const zones = roomZones(room);
  if (zones.length === 1) return catalog.roomWork[zones[0].kind];
  const weights = zones.map((z) => z.area * catalog.roomIntensity[z.kind]);
  const total = weights.reduce((s, w) => s + w, 0) || 1;
  const mix = (f: (p: RoomWorkProfile) => number) =>
    zones.reduce((s, z, i) => s + f(catalog.roomWork[z.kind]) * (weights[i] / total), 0);
  return {
    surfaces: { floor: mix((p) => p.surfaces.floor), walls: mix((p) => p.surfaces.walls), ceiling: mix((p) => p.surfaces.ceiling) },
    materialsElectrical: mix((p) => p.materialsElectrical),
    materialsPlumbing: mix((p) => (p.wet ? p.materialsPlumbing : 0)),
    demolitionPlumbing: mix((p) => (p.wet ? p.demolitionPlumbing : 0)),
    wet: zones.some((z) => catalog.roomWork[z.kind].wet),
  };
}
