/** Typical room layouts derived from total area and number of rooms. */
import type { KitchenLayout, PropertyType, Room, RoomKind } from "./types";

let counter = 0;
export function newRoomId(): string {
  counter += 1;
  return `room-${Date.now().toString(36)}-${counter}`;
}

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Smallest sensible living room for the typical layout, m². */
const MIN_LIVING_ROOM = 8;

/** The largest room count that still leaves sensible rooms for this area. */
export function maxRoomCount(area: number): number {
  return Math.max(1, Math.min(4, Math.floor((area * 0.6) / MIN_LIVING_ROOM)));
}

/**
 * Splits the total area into a plausible set of rooms whose areas sum exactly
 * to `area` (to 0.1 m²). Proportions are rough planning rules, not a real plan.
 */
export function typicalLayout(
  area: number,
  roomCount: number,
  propertyType: PropertyType,
  kitchenLayout: KitchenLayout = "separate",
): Room[] {
  if (!Number.isFinite(area) || area <= 0) return [];
  const count = Math.min(Math.max(1, Math.round(roomCount)), maxRoomCount(area));
  const hasToilet = count >= 3 || propertyType === "house";
  const hasBalcony = propertyType === "apartment" && area >= 30;

  // Relative weights; living rooms share what is left.
  const service: [RoomKind, number][] = [
    ["kitchen", 0.13],
    ["bathroom", hasToilet ? 0.055 : 0.065],
    ...(hasToilet ? ([["toilet", 0.025]] as [RoomKind, number][]) : []),
    ["hallway", 0.1],
    ...(hasBalcony ? ([["balcony", 0.05]] as [RoomKind, number][]) : []),
  ];
  const serviceShare = service.reduce((s, [, w]) => s + w, 0);
  const livingShare = 1 - serviceShare;
  const mainShare = count === 1 ? 1 : Math.min(0.6, 1.3 / count);
  const living: [RoomKind, number][] = [["living", livingShare * mainShare]];
  for (let i = 1; i < count; i++) living.push(["bedroom", (livingShare * (1 - mainShare)) / (count - 1)]);

  let parts: [RoomKind, number][] = [...living, ...service];
  if (kitchenLayout === "combined") {
    // One kitchen-living room in place of the kitchen and the main living room, same total area.
    const kitchen = service[0][1];
    parts = [["kitchen-living", living[0][1] + kitchen], ...living.slice(1), ...service.slice(1)];
  }
  const rooms: Room[] = parts.map(([kind, w]) => ({ id: newRoomId(), kind, area: round1(area * w) }));

  // Put the rounding remainder into the largest room so the sum is exact.
  const diff = round1(area - rooms.reduce((s, r) => s + r.area, 0));
  if (diff !== 0) rooms[0].area = round1(rooms[0].area + diff);
  return rooms;
}

/* ------------------------------------------------------------------ */
/* Kitchen-living                                                      */
/* ------------------------------------------------------------------ */

/** Share of a kitchen-living room taken by the kitchen zone (planning assumption). */
export const KITCHEN_ZONE_SHARE = 0.35;
const KITCHEN_ZONE_MIN = 6;
const KITCHEN_ZONE_MAX = 15;

/**
 * Kitchen zone of a kitchen-living room, m²: about a third of the room,
 * at least 6 m² and at most 15 m², never more than 60% of the room.
 */
export function kitchenZoneArea(area: number): number {
  if (!(area > 0)) return 0;
  return round1(Math.min(Math.max(area * KITCHEN_ZONE_SHARE, KITCHEN_ZONE_MIN), KITCHEN_ZONE_MAX, area * 0.6));
}

/**
 * Applies a kitchen layout to a list of rooms the user edits.
 * combined: the first kitchen and the first living room become one
 * «Кухня-вітальня» with their total area (a lone kitchen or living room is
 * converted; if there is neither, nothing is added). separate: each
 * kitchen-living room is split back into a kitchen and a living room.
 * Other rooms are kept as they are.
 */
export function applyKitchenLayout(rooms: Room[], layout: KitchenLayout): Room[] {
  if (layout === "combined") {
    if (rooms.some((r) => r.kind === "kitchen-living")) return rooms;
    const k = rooms.findIndex((r) => r.kind === "kitchen");
    const l = rooms.findIndex((r) => r.kind === "living");
    if (k < 0 && l < 0) return rooms;
    const area = round1((rooms[k]?.area ?? 0) + (rooms[l]?.area ?? 0));
    const merged: Room = { id: newRoomId(), kind: "kitchen-living", area };
    const at = Math.min(...[k, l].filter((i) => i >= 0));
    return rooms.flatMap((r, i) => (i === at ? [merged] : i === k || i === l ? [] : [r]));
  }
  return rooms.flatMap((r) => {
    if (r.kind !== "kitchen-living") return [r];
    const kitchen = kitchenZoneArea(r.area);
    return [
      { id: newRoomId(), kind: "living" as const, area: round1(r.area - kitchen) },
      { id: newRoomId(), kind: "kitchen" as const, area: kitchen },
    ];
  });
}
