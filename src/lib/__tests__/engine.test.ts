import { describe, expect, it } from "vitest";
import { EstimateInputError, calculateEstimate, resolveScope } from "../calculate";
import { allocate, roundTo } from "../money";
import { maxRoomCount, typicalLayout } from "../layouts";
import type { CalculatorInput, PropertyType } from "../types";

const base: CalculatorInput = {
  propertyType: "apartment",
  region: "kyiv",
  area: 54,
  condition: "needs-full",
  repairType: "capital",
  materialLevel: "standard",
  layoutMode: "typical",
  roomCount: 2,
  rooms: [],
};

const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);

describe("allocate", () => {
  it("sums exactly to the total", () => {
    const parts = [333.3, 333.3, 333.4, 1234.5, 0.2];
    const total = roundTo(sum(parts));
    expect(sum(allocate(parts, total))).toBe(total);
  });
  it("handles zeros, NaN and negatives as zero", () => {
    expect(allocate([0, Number.NaN, -5, 1000], 1000)).toEqual([0, 0, 0, 1000]);
  });
  it("returns zeros when nothing to allocate", () => {
    expect(allocate([0, 0], 0)).toEqual([0, 0]);
  });
});

describe("typicalLayout", () => {
  const areas = [10, 12, 18, 20, 25, 33, 47, 54, 61.5, 88, 120, 250, 999];
  const types: PropertyType[] = ["apartment", "house"];
  for (const t of types)
    for (const area of areas)
      for (const rc of [1, 2, 3, 4]) {
        it(`${t} ${area} m², ${rc} rooms: rooms sum to the area, all positive`, () => {
          const rooms = typicalLayout(area, rc, t);
          expect(Math.round(sum(rooms.map((r) => r.area)) * 10) / 10).toBe(area);
          for (const r of rooms) expect(r.area).toBeGreaterThan(0);
        });
      }
  it("caps the room count for small areas", () => {
    expect(maxRoomCount(20)).toBe(1);
    expect(typicalLayout(20, 4, "apartment").filter((r) => r.kind === "living" || r.kind === "bedroom")).toHaveLength(1);
  });
  it("puts the largest share in the living room", () => {
    const rooms = typicalLayout(54, 2, "apartment");
    const living = rooms.find((r) => r.kind === "living")!;
    const bedroom = rooms.find((r) => r.kind === "bedroom")!;
    expect(living.area).toBeGreaterThan(bedroom.area);
  });
});

describe("calculateEstimate: totals are consistent", () => {
  const cases: CalculatorInput[] = [];
  for (const area of [10, 20, 33, 54, 88, 150, 640])
    for (const repairType of ["cosmetic", "capital", "full"] as const)
      for (const condition of ["needs-full", "needs-cosmetic", "good", "shell"] as const)
        for (const layoutMode of ["typical", "skip"] as const) {
          if (repairType === "cosmetic" && condition === "shell") continue;
          cases.push({ ...base, area, repairType, condition, layoutMode });
        }

  it.each(cases.map((c) => [`${c.area} m² ${c.repairType} ${c.condition} ${c.layoutMode}`, c]))("%s", (_, input) => {
    const e = calculateEstimate(input as CalculatorInput, "t");
    expect(e.budget % 1000).toBe(0);
    expect(sum(e.groups.map((g) => g.amount))).toBe(e.budget);
    if (e.rooms.length) expect(sum(e.rooms.map((r) => r.amount))).toBe(e.budget);
    expect(e.totalWithReserve).toBe(e.budget + e.reserve);
    expect(e.low).toBeLessThan(e.budget);
    expect(e.high).toBeGreaterThan(e.budget);
    for (const n of [e.budget, e.low, e.high, e.reserve, e.perSquareMeter, ...e.groups.map((g) => g.amount)]) {
      expect(Number.isFinite(n)).toBe(true);
      expect(n).toBeGreaterThanOrEqual(0);
    }
    expect(sum(e.groups.map((g) => g.share))).toBeCloseTo(1, 9);
  });

  it("matches line items exactly before rounding", () => {
    const e = calculateEstimate(base, "t");
    const exact = sum(e.lines.map((l) => l.amount));
    expect(Math.abs(exact - e.budget)).toBeLessThanOrEqual(500);
  });

  it("keeps the reserve outside the budget groups", () => {
    const e = calculateEstimate(base, "t");
    expect(e.groups.map((g) => g.group)).not.toContain("reserve");
    expect(e.reserve).toBe(roundTo(sum(e.lines.map((l) => l.amount)) * e.reservePercent));
  });
});

describe("calculateEstimate: model rules", () => {
  it("has no demolition for a property without finishes", () => {
    const e = calculateEstimate({ ...base, condition: "shell", repairType: "full" }, "t");
    expect(e.groups.find((g) => g.group === "demolition")).toBeUndefined();
  });

  it("adds additional costs as a share of works and materials", () => {
    const e = calculateEstimate(base, "t");
    const add = e.lines.find((l) => l.group === "additional")!;
    const works = sum(e.lines.filter((l) => l.group !== "additional").map((l) => l.amount));
    expect(add.amount).toBeCloseTo(works * 0.06, 6);
  });

  it("prices partial custom rooms per their own area, not the whole flat", () => {
    const e = calculateEstimate(
      { ...base, area: 60, layoutMode: "custom", rooms: [{ id: "b", kind: "bathroom", area: 4 }] },
      "t",
    );
    expect(e.scopeArea).toBe(4);
    expect(e.perSquareMeter).toBeGreaterThan(10000);
    expect(e.assumptions.some((a) => a.includes("4 м² із 60 м²"))).toBe(true);
  });

  it("treats a single room as its own scope", () => {
    const input: CalculatorInput = { ...base, propertyType: "room", area: 6, roomKind: "bathroom", layoutMode: "skip" };
    const scope = resolveScope(input);
    expect(scope.rooms).toHaveLength(1);
    expect(scope.rooms[0].kind).toBe("bathroom");
    const e = calculateEstimate(input, "t");
    expect(e.rooms).toHaveLength(1);
    expect(e.rooms[0].amount).toBe(e.budget);
  });

  it("is more expensive with premium materials than economy", () => {
    const cheap = calculateEstimate({ ...base, materialLevel: "economy" }, "t");
    const dear = calculateEstimate({ ...base, materialLevel: "premium" }, "t");
    expect(dear.budget).toBeGreaterThan(cheap.budget);
  });

  it("typical layout does not inflate small flats", () => {
    const typical = calculateEstimate({ ...base, area: 20, roomCount: 4 }, "t");
    expect(typical.scopeArea).toBe(20);
  });
});

describe("calculateEstimate: invalid input is rejected", () => {
  const bad: [string, Partial<CalculatorInput>][] = [
    ["zero area", { area: 0 }],
    ["negative area", { area: -10 }],
    ["NaN area", { area: Number.NaN }],
    ["Infinity area", { area: Number.POSITIVE_INFINITY }],
    ["too large", { area: 5000 }],
    ["cosmetic on bare walls", { condition: "shell", repairType: "cosmetic" }],
    ["custom without rooms", { layoutMode: "custom", rooms: [] }],
    ["room without kind", { propertyType: "room", area: 10, roomKind: undefined }],
    ["room with zero area", { layoutMode: "custom", rooms: [{ id: "x", kind: "bedroom", area: 0 }] }],
  ];
  it.each(bad)("%s", (_, patch) => {
    expect(() => calculateEstimate({ ...base, ...patch } as CalculatorInput, "t")).toThrow(EstimateInputError);
  });
});
