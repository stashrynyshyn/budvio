import { describe, expect, it } from "vitest";
import { migratePersisted, sanitizePersisted } from "../persistence";
import { ENGINE_VERSION, calculateEstimate } from "../calculate";
import { SAMPLE_INPUT } from "../sample";

describe("sanitizePersisted", () => {
  it("returns a clean empty state for garbage", () => {
    for (const raw of [null, undefined, 42, "x", [], { draft: "nope", step: "x", estimates: 5 }]) {
      const s = sanitizePersisted(raw);
      expect(s.step).toBe(1);
      expect(s.estimates).toEqual({});
      expect(s.draft.layoutMode).toBe("typical");
    }
  });

  it("keeps valid draft fields and drops invalid ones", () => {
    const s = sanitizePersisted({ draft: { area: 54, propertyType: "castle", region: "lviv", rooms: "bad" }, step: 9 });
    expect(s.draft.area).toBe(54);
    expect(s.draft.region).toBe("lviv");
    expect(s.draft.propertyType).toBeUndefined();
    expect(s.step).toBe(4);
  });

  it("drops corrupted estimates and keeps sound ones", () => {
    const good = calculateEstimate(SAMPLE_INPUT, "good");
    const s = sanitizePersisted({
      estimates: { good, broken: { id: "broken", budget: "a lot" }, mismatch: { ...good, id: "other" } },
    });
    expect(Object.keys(s.estimates)).toEqual(["good"]);
  });
});

describe("migratePersisted v1 → v2", () => {
  const v1 = {
    draft: { propertyType: "apartment-old", region: "kyiv", area: 60, repairType: "standard", rooms: [] },
    step: 3,
    estimates: {
      old1: {
        id: "old1",
        createdAt: "2026-10-01T10:00:00.000Z",
        input: {
          propertyType: "apartment-new", region: "kyiv", area: 54, condition: "shell", repairType: "standard",
          materialLevel: "standard", layoutMode: "typical", roomCount: 2, rooms: [],
        },
      },
      broken: { id: "broken", input: { area: -1 } },
      cosmeticShell: {
        id: "cosmeticShell",
        input: {
          propertyType: "house", region: "lviv", area: 120, condition: "shell", repairType: "cosmetic",
          materialLevel: "economy", layoutMode: "skip", roomCount: 3, rooms: [],
        },
      },
    },
  };

  it("maps old ids in the draft", () => {
    const s = migratePersisted(v1, 1);
    expect(s.draft.propertyType).toBe("apartment");
    expect(s.draft.repairType).toBe("capital");
    expect(s.step).toBe(3);
  });

  it("recalculates recoverable estimates and drops the rest", () => {
    const s = migratePersisted(v1, 1);
    expect(Object.keys(s.estimates)).toEqual(["old1"]);
    const e = s.estimates.old1;
    expect(e.engineVersion).toBe(ENGINE_VERSION);
    expect(e.createdAt).toBe("2026-10-01T10:00:00.000Z");
    expect(e.groups.reduce((a, g) => a + g.amount, 0)).toBe(e.budget);
  });
});

describe("estimates from an older engine", () => {
  it("are recalculated with the same id and date instead of being dropped", () => {
    const current = calculateEstimate(SAMPLE_INPUT, "keep", undefined, new Date("2026-10-05T08:00:00.000Z"));
    const outdated = { ...current, engineVersion: 2, rooms: current.rooms.map(({ room, amount, share }) => ({ room, amount, share })) };
    const s = sanitizePersisted({ estimates: { keep: outdated } });
    expect(s.estimates.keep.engineVersion).toBe(ENGINE_VERSION);
    expect(s.estimates.keep.createdAt).toBe("2026-10-05T08:00:00.000Z");
    expect(s.estimates.keep.rooms[0].works.length).toBeGreaterThan(0);
  });
});
