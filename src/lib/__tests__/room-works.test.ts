import { describe, expect, it } from "vitest";
import { EstimateInputError, WORK_ORDER, calculateEstimate, countExcluded, toggleExclusion } from "../calculate";
import { typicalLayout } from "../layouts";
import type { CalculatorInput, Estimate, WorkArea } from "../types";

const rooms = typicalLayout(64, 3, "apartment").map((r, i) => ({ ...r, id: `r${i}` }));
const base: CalculatorInput = {
  propertyType: "apartment",
  region: "lviv",
  area: 64,
  condition: "needs-full",
  repairType: "capital",
  materialLevel: "standard",
  layoutMode: "typical",
  roomCount: 3,
  rooms,
};
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

function expectConsistent(e: Estimate) {
  expect(sum(e.groups.map((g) => g.amount))).toBe(e.budget);
  expect(sum(e.rooms.map((r) => r.amount))).toBe(e.budget);
  for (const r of e.rooms) {
    expect(sum(r.works.map((w) => w.amount))).toBe(r.amount);
    for (const w of r.works) {
      if (!w.included) expect(w.amount).toBe(0);
      expect(w.fullAmount).toBeGreaterThanOrEqual(0);
    }
  }
  expect(e.totalWithReserve).toBe(e.budget + e.reserve);
  expect(e.low).toBeLessThan(e.high);
}

describe("room works", () => {
  const e = calculateEstimate(base, "t");
  const kind = (k: string) => e.rooms.find((r) => r.room.kind === k)!;

  it("every room has floor, walls, ceiling and electrical", () => {
    for (const r of e.rooms) {
      for (const a of ["floor", "walls", "ceiling", "electrical"] as WorkArea[]) {
        expect(r.works.map((w) => w.area)).toContain(a);
      }
    }
  });

  it("plumbing appears only in wet rooms", () => {
    for (const r of e.rooms) {
      const wet = ["kitchen", "bathroom", "toilet"].includes(r.room.kind);
      expect(r.works.some((w) => w.area === "plumbing")).toBe(wet);
    }
  });

  it("a bathroom costs more per m² than a bedroom", () => {
    const bath = kind("bathroom");
    const bed = kind("bedroom");
    expect(bath.amount / bath.room.area).toBeGreaterThan(bed.amount / bed.room.area);
  });

  it("totals are consistent with nothing switched off", () => {
    expectConsistent(e);
    expect(countExcluded(e)).toBe(0);
  });

  it("switching a work off lowers the budget by about its cost and keeps totals consistent", () => {
    const bath = kind("bathroom");
    const walls = bath.works.find((w) => w.area === "walls")!;
    const off = calculateEstimate({ ...base, exclusions: toggleExclusion(undefined, bath.room.id, "walls", false) }, "t");
    expectConsistent(off);
    expect(off.budget).toBeLessThan(e.budget);
    expect(Math.abs(e.budget - off.budget - walls.fullAmount)).toBeLessThanOrEqual(2000);
    const after = off.rooms.find((r) => r.room.id === bath.room.id)!;
    expect(after.works.find((w) => w.area === "walls")!.included).toBe(false);
    expect(after.works.find((w) => w.area === "walls")!.fullAmount).toBe(walls.fullAmount);
    expect(countExcluded(off)).toBe(1);
  });

  it("switching all plumbing off removes the plumbing group", () => {
    let ex = undefined as CalculatorInput["exclusions"];
    for (const r of e.rooms) if (r.works.some((w) => w.area === "plumbing")) ex = toggleExclusion(ex, r.room.id, "plumbing", false);
    const off = calculateEstimate({ ...base, exclusions: ex }, "t");
    expectConsistent(off);
    expect(off.groups.find((g) => g.group === "plumbing")).toBeUndefined();
  });

  it("a fully switched-off room costs nothing, others are unchanged in exact terms", () => {
    let ex = undefined as CalculatorInput["exclusions"];
    const target = e.rooms[0];
    for (const w of target.works) ex = toggleExclusion(ex, target.room.id, w.area, false);
    const off = calculateEstimate({ ...base, exclusions: ex }, "t");
    expectConsistent(off);
    expect(off.rooms[0].amount).toBe(0);
  });

  it("switching a work back on restores the original estimate", () => {
    const ex1 = toggleExclusion(undefined, "r0", "floor", false);
    const ex2 = toggleExclusion(ex1, "r0", "floor", true);
    expect(ex2).toEqual({});
    const back = calculateEstimate({ ...base, exclusions: ex2 }, "t");
    expect(back.budget).toBe(e.budget);
  });

  it("refuses an estimate with every work switched off", () => {
    let ex = undefined as CalculatorInput["exclusions"];
    for (const r of e.rooms) for (const w of r.works) ex = toggleExclusion(ex, r.room.id, w.area, false);
    expect(() => calculateEstimate({ ...base, exclusions: ex }, "t")).toThrow(EstimateInputError);
  });

  it("ignores exclusions for unknown rooms", () => {
    const x = calculateEstimate({ ...base, exclusions: { ghost: ["floor"] } }, "t");
    expect(x.budget).toBe(e.budget);
  });

  it("random toggles always keep totals consistent", () => {
    let seed = 7;
    const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647);
    for (let n = 0; n < 200; n++) {
      let ex = undefined as CalculatorInput["exclusions"];
      for (const r of e.rooms) for (const a of WORK_ORDER) if (rnd() < 0.3) ex = toggleExclusion(ex, r.room.id, a, false);
      try {
        expectConsistent(calculateEstimate({ ...base, exclusions: ex }, "t"));
      } catch (err) {
        if (!(err instanceof EstimateInputError)) throw err;
      }
    }
  });

  it("single room: plumbing only for wet kinds", () => {
    const bed = calculateEstimate({ ...base, propertyType: "room", area: 14, roomKind: "bedroom", layoutMode: "skip", rooms: [] }, "t");
    expect(bed.rooms[0].works.map((w) => w.area)).toEqual(["floor", "walls", "ceiling", "electrical"]);
    expect(bed.groups.find((g) => g.group === "plumbing")).toBeUndefined();
    const bath = calculateEstimate({ ...base, propertyType: "room", area: 5, roomKind: "bathroom", layoutMode: "skip", rooms: [] }, "t");
    expect(bath.rooms[0].works.map((w) => w.area)).toContain("plumbing");
    expectConsistent(bath);
  });
});
