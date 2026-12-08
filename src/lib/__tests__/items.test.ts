import { describe, expect, it } from "vitest";
import { EstimateInputError, calculateEstimate, countEdited, resetWorkOverrides, setItemOverride } from "../calculate";
import { roomGeometry } from "../items";
import { typicalLayout } from "../layouts";
import type { CalculatorInput, Estimate } from "../types";

const rooms = typicalLayout(64, 3, "apartment").map((r, i) => ({ ...r, id: `r${i}` }));
const base: CalculatorInput = {
  propertyType: "apartment",
  region: "kyiv",
  area: 64,
  condition: "needs-full",
  repairType: "capital",
  materialLevel: "standard",
  layoutMode: "typical",
  roomCount: 3,
  rooms,
};
const sum = (xs: number[]) => xs.reduce((s, x) => s + x, 0);
const room = (e: Estimate, kind: string) => e.rooms.find((r) => r.room.kind === kind)!;
const work = (e: Estimate, kind: string, area: string) => room(e, kind).works.find((w) => w.area === area)!;

function expectConsistent(e: Estimate) {
  expect(sum(e.groups.map((g) => g.amount))).toBe(e.budget);
  expect(sum(e.rooms.map((r) => r.amount))).toBe(e.budget);
  for (const r of e.rooms) {
    expect(sum(r.works.map((w) => w.amount))).toBe(r.amount);
    for (const w of r.works) {
      for (const it of w.items) {
        expect(it.materialTotal).toBeCloseTo(it.quantity * it.materialPrice, 6);
        expect(it.labourTotal).toBeCloseTo(it.quantity * it.labourPrice, 6);
        expect(it.total).toBeCloseTo(it.materialTotal + it.labourTotal, 6);
      }
      expect(w.itemsTotal).toBeCloseTo(sum(w.items.map((i) => i.total)), 6);
      expect(w.exactTotal).toBeCloseTo(w.itemsTotal * 1.06, 4);
    }
  }
}

describe("detailed items", () => {
  const e = calculateEstimate(base, "t");

  it("are consistent with every total", () => expectConsistent(e));

  it("cover floor, walls, ceiling, electrical and plumbing with units", () => {
    const bath = room(e, "bathroom");
    const labels = bath.works.flatMap((w) => w.items.map((i) => `${i.label} (${i.unit})`));
    expect(labels).toContain("Стяжка підлоги (м²)");
    expect(labels).toContain("Облицювання стін плиткою (м²)");
    expect(labels).toContain("Фарбування стелі (м²)");
    expect(labels).toContain("Розетки й вимикачі (шт)");
    expect(labels).toContain("Розведення труб водопостачання й каналізації (точка)");
  });

  it("use room geometry for quantities", () => {
    const living = room(e, "living");
    const g = roomGeometry(living.room);
    const walls = work(e, "living", "walls").items.find((i) => i.key === "walls:paint")!;
    expect(walls.quantity).toBe(g.walls);
    expect(work(e, "living", "floor").items.find((i) => i.key === "floor:covering")!.quantity).toBe(living.room.area);
    expect(work(e, "living", "floor").items.find((i) => i.key === "floor:skirting")!.unit).toBe("м.п.");
  });

  it("have whole-hryvnia unit prices and no edits by default", () => {
    for (const r of e.rooms)
      for (const w of r.works)
        for (const it of w.items) {
          expect(Number.isInteger(it.materialPrice)).toBe(true);
          expect(Number.isInteger(it.labourPrice)).toBe(true);
          expect(it.edited).toBe(false);
        }
    expect(countEdited(e)).toBe(0);
  });

  it("follow the model: no demolition on bare walls, no screed or plaster for cosmetic repair", () => {
    const shell = calculateEstimate({ ...base, condition: "shell", repairType: "full" }, "t");
    expect(shell.rooms.flatMap((r) => r.works.flatMap((w) => w.items)).some((i) => i.labourGroup === "demolition")).toBe(false);
    const cosmetic = calculateEstimate({ ...base, repairType: "cosmetic", condition: "needs-cosmetic" }, "t");
    const keys = cosmetic.rooms.flatMap((r) => r.works.flatMap((w) => w.items.map((i) => i.key)));
    expect(keys).not.toContain("floor:screed");
    expect(keys).not.toContain("walls:plaster");
    expectConsistent(cosmetic);
  });
});

describe("editing items", () => {
  const e = calculateEstimate(base, "t");
  const living = room(e, "living");
  const item = work(e, "living", "floor").items.find((i) => i.key === "floor:covering")!;

  it("changing a price moves the budget by the exact difference (+6% additional)", () => {
    const ov = setItemOverride(undefined, living.room.id, item, "materialPrice", item.materialPrice + 500);
    const edited = calculateEstimate({ ...base, itemOverrides: ov }, "t");
    expectConsistent(edited);
    const it2 = work(edited, "living", "floor").items.find((i) => i.key === "floor:covering")!;
    expect(it2.materialPrice).toBe(item.materialPrice + 500);
    expect(it2.edited).toBe(true);
    expect(countEdited(edited)).toBe(1);
    const exactDelta = item.quantity * 500 * 1.06;
    expect(Math.abs(edited.budget - e.budget - exactDelta)).toBeLessThanOrEqual(1000);
  });

  it("changing a quantity changes material and labour totals", () => {
    const ov = setItemOverride(undefined, living.room.id, item, "quantity", item.quantity * 2);
    const edited = calculateEstimate({ ...base, itemOverrides: ov }, "t");
    const it2 = work(edited, "living", "floor").items.find((i) => i.key === "floor:covering")!;
    expect(it2.total).toBeCloseTo(item.total * 2, 4);
    expect(edited.budget).toBeGreaterThan(e.budget);
    expectConsistent(edited);
  });

  it("labour edits land in the right budget group", () => {
    const pipes = work(e, "bathroom", "plumbing").items.find((i) => i.key === "plumbing:pipes")!;
    const ov = setItemOverride(undefined, room(e, "bathroom").room.id, pipes, "labourPrice", pipes.labourPrice + 1000);
    const edited = calculateEstimate({ ...base, itemOverrides: ov }, "t");
    const plumbingBefore = e.groups.find((g) => g.group === "plumbing")!.amount;
    const plumbingAfter = edited.groups.find((g) => g.group === "plumbing")!.amount;
    expect(plumbingAfter - plumbingBefore).toBeGreaterThan(pipes.quantity * 1000 - 2000);
  });

  it("typing the calculated value back removes the edit", () => {
    const ov1 = setItemOverride(undefined, living.room.id, item, "quantity", 99);
    const ov2 = setItemOverride(ov1, living.room.id, item, "quantity", item.calculated.quantity);
    expect(ov2).toEqual({});
  });

  it("reset of a work removes only that work's edits", () => {
    const walls = work(e, "living", "walls").items[0];
    let ov = setItemOverride(undefined, living.room.id, item, "quantity", 99);
    ov = setItemOverride(ov, living.room.id, walls, "quantity", 99);
    const reset = resetWorkOverrides(ov, living.room.id, "floor");
    expect(Object.keys(reset[living.room.id])).toEqual([walls.key]);
  });

  it("zero quantity is allowed and keeps totals consistent", () => {
    const ov = setItemOverride(undefined, living.room.id, item, "quantity", 0);
    const edited = calculateEstimate({ ...base, itemOverrides: ov }, "t");
    expect(work(edited, "living", "floor").items.find((i) => i.key === "floor:covering")!.total).toBe(0);
    expectConsistent(edited);
  });

  it("edits of a switched-off work do not count", () => {
    let ov = setItemOverride(undefined, living.room.id, item, "materialPrice", 99999);
    const off = calculateEstimate({ ...base, itemOverrides: ov, exclusions: { [living.room.id]: ["floor"] } }, "t");
    const offNoEdit = calculateEstimate({ ...base, exclusions: { [living.room.id]: ["floor"] } }, "t");
    expect(off.budget).toBe(offNoEdit.budget);
    ov = {};
  });

  it("rejects negative, NaN and absurd values", () => {
    for (const bad of [-1, Number.NaN, 2_000_000]) {
      expect(() =>
        calculateEstimate({ ...base, itemOverrides: { [living.room.id]: { [item.key]: { materialPrice: bad } } } }, "t"),
      ).toThrow(EstimateInputError);
    }
  });

  it("every item at zero leaves nothing to count", () => {
    const ov: NonNullable<CalculatorInput["itemOverrides"]> = {};
    for (const r of e.rooms) {
      ov[r.room.id] = {};
      for (const w of r.works) for (const it of w.items) ov[r.room.id][it.key] = { quantity: 0 };
    }
    expect(() => calculateEstimate({ ...base, itemOverrides: ov }, "t")).toThrow(EstimateInputError);
  });
});
