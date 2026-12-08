import { describe, expect, it } from "vitest";
import { calculateEstimate } from "../calculate";
import { DEMO_CATALOG, roomProfile, roomWeight, roomWetWeight } from "../mock-catalog";
import { applyKitchenLayout, kitchenZoneArea, typicalLayout } from "../layouts";
import { roomGeometry } from "../items";
import { LIVE_POLICY, createPriceBook, type PriceRecordData } from "../price-catalog";
import { inputSchema, step4Schema } from "../validation";
import { sanitizeEstimates } from "../persistence";
import type { CalculatorInput, Estimate, Room } from "../types";

const NOW = new Date("2026-10-21T12:00:00Z");
const ids = (rooms: Room[]) => rooms.map((r, i) => ({ ...r, id: `r${i}` }));
const sum = (xs: number[]) => Math.round(xs.reduce((s, x) => s + x, 0) * 10) / 10;
const base = (over: Partial<CalculatorInput> = {}): CalculatorInput => ({
  propertyType: "apartment",
  region: "kyiv",
  area: 64,
  condition: "needs-full",
  repairType: "capital",
  materialLevel: "standard",
  layoutMode: "custom",
  roomCount: 2,
  rooms: ids([
    { id: "", kind: "kitchen-living", area: 30 },
    { id: "", kind: "bedroom", area: 14 },
    { id: "", kind: "bathroom", area: 5 },
    { id: "", kind: "hallway", area: 8 },
  ]),
  ...over,
});
const kl = (e: Estimate) => e.rooms.find((r) => r.room.kind === "kitchen-living")!;
const work = (e: Estimate, area: string) => kl(e).works.find((w) => w.area === area)!;
const qty = (e: Estimate, key: string) => kl(e).works.flatMap((w) => w.items).filter((i) => i.key === key).reduce((s, i) => s + i.quantity, 0);

describe("typical layout", () => {
  it("combined: one kitchen-living room instead of a kitchen and a living room, same total", () => {
    for (const [area, count] of [[40, 1], [54, 2], [72, 3], [95, 4]] as const) {
      const sep = typicalLayout(area, count, "apartment", "separate");
      const comb = typicalLayout(area, count, "apartment", "combined");
      expect(comb.filter((r) => r.kind === "kitchen-living")).toHaveLength(1);
      expect(comb.some((r) => r.kind === "kitchen" || r.kind === "living")).toBe(false);
      expect(comb).toHaveLength(sep.length - 1);
      expect(sum(comb.map((r) => r.area))).toBe(area);
      const klArea = comb.find((r) => r.kind === "kitchen-living")!.area;
      const pair = sep.filter((r) => r.kind === "kitchen" || r.kind === "living").reduce((s, r) => s + r.area, 0);
      expect(Math.abs(klArea - pair)).toBeLessThanOrEqual(0.2);
    }
  });
  it("defaults to separate, as before", () => {
    const strip = (rs: Room[]) => rs.map(({ kind, area }) => ({ kind, area }));
    expect(strip(typicalLayout(54, 2, "apartment"))).toEqual(strip(typicalLayout(54, 2, "apartment", "separate")));
  });
});

describe("switching the layout of edited rooms", () => {
  const rooms = ids([
    { id: "", kind: "living", area: 18 },
    { id: "", kind: "bedroom", area: 12 },
    { id: "", kind: "kitchen", area: 9 },
    { id: "", kind: "bathroom", area: 4 },
  ]);
  it("merges the kitchen and the living room, keeping the rest", () => {
    const out = applyKitchenLayout(rooms, "combined");
    expect(out.map((r) => r.kind)).toEqual(["kitchen-living", "bedroom", "bathroom"]);
    expect(out[0].area).toBe(27);
    expect(out[1]).toBe(rooms[1]);
    expect(applyKitchenLayout(out, "combined")).toBe(out);
  });
  it("converts a lone kitchen, and adds nothing when there is neither", () => {
    expect(applyKitchenLayout([rooms[2]], "combined").map((r) => [r.kind, r.area])).toEqual([["kitchen-living", 9]]);
    expect(applyKitchenLayout([rooms[1]], "combined")).toEqual([rooms[1]]);
  });
  it("splits back into a living room and a kitchen with the same total", () => {
    const back = applyKitchenLayout(applyKitchenLayout(rooms, "combined"), "separate");
    expect(back.map((r) => r.kind).sort()).toEqual(["bathroom", "bedroom", "kitchen", "living"]);
    expect(sum(back.map((r) => r.area))).toBe(43);
  });
});

describe("kitchen zone", () => {
  it("is about a third of the room, within sensible bounds", () => {
    expect(kitchenZoneArea(30)).toBe(10.5);
    expect(kitchenZoneArea(12)).toBe(6);
    expect(kitchenZoneArea(8)).toBe(4.8); // never more than 60%
    expect(kitchenZoneArea(60)).toBe(15);
  });
  it("prices the room as a kitchen zone plus a living zone", () => {
    const room = { id: "x", kind: "kitchen-living" as const, area: 30 };
    const k = kitchenZoneArea(30);
    expect(roomWeight(room)).toBeCloseTo(k * DEMO_CATALOG.roomIntensity.kitchen + (30 - k) * DEMO_CATALOG.roomIntensity.living, 9);
    expect(roomWetWeight(room)).toBeCloseTo(k * DEMO_CATALOG.roomIntensity.kitchen, 9);
    const p = roomProfile(room);
    expect(p.wet).toBe(true);
    expect(p.surfaces.floor + p.surfaces.walls + p.surfaces.ceiling).toBeCloseTo(1, 9);
    expect(p.materialsPlumbing).toBeLessThan(DEMO_CATALOG.roomWork.kitchen.materialsPlumbing);
  });
  it("ordinary rooms are priced exactly as before", () => {
    const room = { id: "y", kind: "bedroom" as const, area: 14 };
    expect(roomWeight(room)).toBe(14 * DEMO_CATALOG.roomIntensity.bedroom);
    expect(roomProfile(room)).toBe(DEMO_CATALOG.roomWork.bedroom);
  });
});

describe("estimate of a kitchen-living room", () => {
  const e = calculateEstimate(base(), "kl", undefined, NOW);
  const g = roomGeometry({ id: "", kind: "kitchen-living", area: 30 });

  it("counts floor and ceiling once, for the whole area", () => {
    expect(qty(e, "floor:tile") + qty(e, "floor:covering")).toBeCloseTo(30, 1);
    expect(qty(e, "floor:tile")).toBe(kitchenZoneArea(30));
    expect(qty(e, "floor:screed")).toBe(30);
    expect(qty(e, "ceiling:paint")).toBe(30);
    expect(qty(e, "ceiling:putty")).toBe(30);
  });
  it("has one set of walls (one perimeter) with the backsplash taken out of the paint", () => {
    expect(qty(e, "walls:plaster")).toBe(g.walls);
    expect(qty(e, "walls:paint") + qty(e, "walls:backsplash")).toBeCloseTo(g.walls, 1);
    expect(qty(e, "walls:backsplash")).toBe(3);
  });
  it("no work or item appears twice", () => {
    expect(new Set(kl(e).works.map((w) => w.area)).size).toBe(kl(e).works.length);
    for (const w of kl(e).works) expect(new Set(w.items.map((i) => i.key)).size).toBe(w.items.length);
  });
  it("includes kitchen works: backsplash, extra sockets, plumbing for the sink", () => {
    expect(qty(e, "electrical:points")).toBe(Math.round(30 / 2.5) + 4);
    expect(work(e, "plumbing").items.map((i) => i.key)).toEqual(["plumbing:demolition", "plumbing:pipes", "plumbing:fixtures"]);
    expect(qty(e, "plumbing:pipes")).toBe(3);
    expect(work(e, "plumbing").exactTotal).toBeGreaterThan(0);
    expect(qty(e, "floor:skirting")).toBeLessThan(g.perimeter);
  });
  it("labels the zones of the floor", () => {
    const labels = work(e, "floor").items.map((i) => i.label);
    expect(labels.some((l) => l.includes("кухонна зона"))).toBe(true);
    expect(labels.some((l) => l.includes("зона вітальні"))).toBe(true);
  });
  it("keeps totals consistent", () => {
    expect(e.rooms.reduce((s, r) => s + r.amount, 0)).toBe(e.budget);
    expect(e.groups.reduce((s, x) => s + x.amount, 0)).toBe(e.budget);
    expect(e.assumptions.some((a) => a.includes("Кухня-вітальня") && a.includes("один раз"))).toBe(true);
  });
  it("costs about the same as a separate kitchen and living room of the same area", () => {
    const sep = calculateEstimate(base({ rooms: applyKitchenLayout(base().rooms, "separate") }), "s", undefined, NOW);
    expect(Math.abs(e.budget - sep.budget) / sep.budget).toBeLessThan(0.05);
  });
  it("works as the only room of the job", () => {
    const one = calculateEstimate(
      { ...base(), propertyType: "room", roomKind: "kitchen-living", area: 26, layoutMode: "skip", rooms: [] },
      "one",
      undefined,
      NOW,
    );
    expect(one.rooms[0].room.kind).toBe("kitchen-living");
    expect(one.rooms[0].works.some((w) => w.area === "plumbing")).toBe(true);
  });
});

describe("smart savings for both zones", () => {
  const e = calculateEstimate(base({ materialLevel: "premium" }), "s", undefined, NOW);
  const tips = e.savings!;
  it("lists each tip once", () => {
    expect(new Set(tips.map((t) => t.id)).size).toBe(tips.length);
    for (const t of tips) expect(new Set(t.roomIds).size).toBe(t.roomIds.length);
  });
  it("kitchen tips and living-zone tips both reach the kitchen-living room", () => {
    const klId = kl(e).room.id;
    for (const id of ["tile-standard-level", "fixtures-mid-range", "skirting-simple", "keep-plumbing-places"]) {
      expect(tips.find((t) => t.id === id)?.roomIds).toContain(klId);
    }
  });
  it("tips that would hurt the kitchen zone leave the room alone", () => {
    const klId = kl(e).room.id;
    for (const id of ["wall-paint-level", "screed-only-where-needed", "diy-demolition", "phased-repair"]) {
      expect(tips.find((t) => t.id === id)?.roomIds ?? []).not.toContain(klId);
    }
  });
});

describe("compatibility", () => {
  it("validates the new room kind and the layout answer", () => {
    expect(inputSchema.safeParse({ ...base(), kitchenLayout: "combined" }).success).toBe(true);
    expect(inputSchema.safeParse({ ...base(), kitchenLayout: "open" }).success).toBe(false);
    expect(step4Schema.safeParse({ layoutMode: "typical", roomCount: 2, kitchenLayout: "separate", rooms: [] }).success).toBe(true);
  });
  it("an estimate without the layout answer equals a separate one", () => {
    const rooms = ids(typicalLayout(54, 2, "apartment"));
    const input = { ...base(), layoutMode: "typical" as const, area: 54, rooms };
    const a = calculateEstimate(input, "a", undefined, NOW);
    const b = calculateEstimate({ ...input, kitchenLayout: "separate" }, "a", undefined, NOW);
    expect(b.budget).toBe(a.budget);
    expect(b.rooms.map((r) => r.amount)).toEqual(a.rooms.map((r) => r.amount));
  });
  it("old saved estimates are recalculated and kept", () => {
    const e = calculateEstimate({ ...base(), rooms: ids(typicalLayout(64, 2, "apartment")) }, "old", undefined, NOW);
    const out = sanitizeEstimates({ old: { ...e, engineVersion: 8 } });
    expect(out.old.budget).toBe(e.budget);
    expect(out.old.createdAt).toBe(e.createdAt);
  });
  it("Lviv catalog prices reach the kitchen zone; missing ones stay demo", () => {
    const rec = (p: Partial<PriceRecordData>): PriceRecordData => ({
      item: "floor:tile",
      name: "Тест",
      category: "floor",
      part: "labour",
      unit: "м²",
      amount: 321,
      source: { name: "Тестове джерело", url: "https://example.com/t" },
      checkedAt: "2026-10-01",
      verified: true,
      method: "manual",
      ...p,
    });
    const book = createPriceBook([{ version: 2, city: "lviv", currency: "UAH", maxAgeDays: 180, prices: [rec({})] }], ["lviv.json"], LIVE_POLICY);
    const est = calculateEstimate(base({ region: "lviv" }), "lv", undefined, NOW, book);
    const tile = work(est, "floor").items.find((i) => i.key === "floor:tile")!;
    expect(tile.labourPrice).toBe(321);
    expect(tile.origin.labour.kind).toBe("catalog");
    expect(work(est, "floor").items.find((i) => i.key === "floor:covering")!.origin.labour.kind).toBe("demo");
  });
});
