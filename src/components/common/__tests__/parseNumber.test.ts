import { describe, expect, it } from "vitest";
import { parseNumber } from "../NumberField";

describe("parseNumber", () => {
  it.each([
    ["54", 54],
    ["54,5", 54.5],
    ["54.5", 54.5],
    [" 1 054 ", 1054],
    ["54 м²", 54],
    ["54м2", 54],
    ["54 кв.м", 54],
    ["54 кв. м.", 54],
  ])("%s → %d", (raw, n) => expect(parseNumber(raw)).toBe(n));
  it("empty → undefined", () => expect(parseNumber("  ")).toBeUndefined());
  it("garbage → NaN", () => expect(parseNumber("abc")).toBeNaN());
});
