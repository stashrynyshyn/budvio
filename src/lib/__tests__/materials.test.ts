import { describe, expect, it } from "vitest";
import productsJson from "../../../prices/products/lviv.json";
import { calculateEstimate, setItemOverride, toggleExclusion } from "../calculate";
import { DEMO_CATALOG } from "../mock-catalog";
import { DEFAULT_PRICE_BOOK, ITEM_BY_KEY, LIVE_POLICY, createPriceBook, type PriceRecordData } from "../price-catalog";
import { CATEGORY_BY_ID, MATERIAL_CATEGORIES, MATERIAL_RECIPES, checkProduct, productsFileSchema, type ProductData } from "../material-schema";
import type { CalculatorInput, Estimate, EstimateItem } from "../types";

// Every number below is an arbitrary test fixture, not a price or a product characteristic.
const NOW = new Date("2026-10-22T12:00:00Z");
const rooms = [
  { id: "a", kind: "living" as const, area: 20 },
  { id: "b", kind: "bedroom" as const, area: 12 },
  { id: "c", kind: "kitchen-living" as const, area: 28 },
  { id: "d", kind: "bathroom" as const, area: 5 },
];
const input = (over: Partial<CalculatorInput> = {}): CalculatorInput => ({
  propertyType: "apartment",
  region: "lviv",
  area: 65,
  condition: "shell",
  repairType: "full",
  materialLevel: "standard",
  layoutMode: "custom",
  roomCount: 2,
  rooms,
  ...over,
});
const prod = (p: Partial<ProductData> & Pick<ProductData, "category">): ProductData => ({
  brand: "ТестБренд",
  model: "Т-1",
  name: "Тестовий товар",
  specs: {},
  pack: { amount: 10, unit: "л" },
  consumption: { amount: 0.1, unit: "л", per: "м²" },
  price: 1000,
  store: { name: "Тестовий магазин", url: "https://example.com" },
  url: "https://example.com/p",
  checkedAt: "2026-10-20",
  verified: true,
  method: "manual",
  ...p,
});
const primer = (o: Partial<ProductData> = {}) =>
  prod({ category: "primer", specs: { purpose: "глибокого проникнення" }, pack: { amount: 10, unit: "л" }, consumption: { amount: 0.1, unit: "л", per: "м²" }, price: 500, ...o });
const putty = (o: Partial<ProductData> = {}) =>
  prod({ category: "putty-finish", model: "Ш-1", specs: { base: "гіпсова" }, pack: { amount: 20, unit: "кг" }, consumption: { amount: 1, unit: "кг", per: "м²" }, price: 400, ...o });
const paint = (o: Partial<ProductData> = {}) =>
  prod({ category: "paint-wall", model: "Ф-1", specs: { washClass: 2, sheen: "матова" }, pack: { amount: 10, unit: "л" }, consumption: { amount: 0.12, unit: "л", per: "м²" }, price: 2000, ...o });
const file = (products: ProductData[], city = "lviv", maxAgeDays = 90) => ({ version: 1, kind: "products", city, currency: "UAH", maxAgeDays, products });
const book = (products: ProductData[], records: PriceRecordData[] = [], extra: unknown[] = []) =>
  createPriceBook([{ version: 2, city: "lviv", currency: "UAH", maxAgeDays: 180, prices: records }, file(products), ...extra], ["lviv.json", "products/lviv.json"], LIVE_POLICY);
const calc = (b: ReturnType<typeof book>, i = input()) => calculateEstimate(i, "m", DEMO_CATALOG, NOW, b);
const itemsOf = (e: Estimate, key: string) =>
  e.rooms.flatMap((r) => r.works.filter((w) => w.included).flatMap((w) => w.items.filter((x) => x.key === key).map((it) => ({ room: r.room, it }))));
const WALLS = [primer(), putty(), paint()];

describe("shipped material data", () => {
  it("categories, recipes and the Lviv product file are valid; no products are invented", () => {
    expect(MATERIAL_CATEGORIES.length).toBeGreaterThan(10);
    for (const r of MATERIAL_RECIPES) {
      expect(ITEM_BY_KEY[r.item]?.material).toBe(true);
      for (const c of r.components) expect(CATEGORY_BY_ID[c.category]).toBeDefined();
    }
    expect(productsFileSchema.safeParse(productsJson).success).toBe(true);
    expect(DEFAULT_PRICE_BOOK.allProducts).toEqual([]);
  });
  it("Lviv labour prices from the shipped catalog still apply", () => {
    const e = calculateEstimate(input(), "x", undefined, NOW);
    const screed = itemsOf(e, "floor:screed")[0].it;
    expect(screed.origin.labour.kind).toBe("catalog");
    expect(screed.labourPrice).toBe(350);
    expect(screed.origin.material.kind).toBe("demo");
  });
});

describe("product checks", () => {
  it.each([
    ["unknown category", prod({ category: "gold" })],
    ["missing key characteristic", paint({ specs: { sheen: "матова" } })],
    ["consumption unit differs from pack", paint({ consumption: { amount: 0.1, unit: "кг", per: "м²" } })],
    ["pack unit not allowed", paint({ pack: { amount: 10, unit: "кг" }, consumption: { amount: 0.1, unit: "кг", per: "м²" } })],
  ])("%s is reported and not used", (_, p) => {
    expect(checkProduct(p).length).toBeGreaterThan(0);
    const b = book([p]);
    expect(b.products).toEqual([]);
    expect(b.problems.length).toBeGreaterThan(0);
  });
  it("duplicates are reported; unverified products are read but not used", () => {
    expect(book([paint(), paint()]).problems.some((p) => p.message.includes("дублікат"))).toBe(true);
    const b = book([paint({ verified: false })]);
    expect(b.allProducts).toHaveLength(1);
    expect(b.products).toEqual([]);
  });
  it("product problems never disable price records of other files", () => {
    const rec: PriceRecordData = { item: "floor:screed", name: "Тест", category: "floor", part: "labour", unit: "м²", amount: 123, source: { name: "Джерело", url: "https://example.com/s" }, checkedAt: "2026-10-01", verified: true, method: "manual" };
    const b = createPriceBook([{ version: 2, city: "lviv", currency: "UAH", maxAgeDays: 180, prices: [rec] }, file([prod({ category: "gold" })])], undefined, LIVE_POLICY);
    expect(b.records).toHaveLength(1);
  });
});

describe("material price = consumption × layers × reserve, whole packs for the estimate", () => {
  const e = calc(book(WALLS));
  const walls = itemsOf(e, "walls:paint");

  it("prices every wall-paint item from products", () => {
    expect(walls.length).toBeGreaterThan(0);
    for (const { it } of walls) {
      expect(it.origin.material.kind).toBe("catalog");
      expect(it.origin.material.materials!.map((m) => m.label)).toEqual(["Ґрунтовка", "Шпаклівка фінішна", "Фарба для стін"]);
      expect(it.calculated.materialPrice).toBe(it.materialPrice);
    }
  });
  it("buys whole packs for the whole estimate", () => {
    const D = (layers: number, waste: number) => walls.reduce((s, { it }) => s + it.quantity * layers * (1 + waste / 100), 0);
    const paintUse = walls[0].it.origin.material.materials!.find((m) => m.category === "paint-wall")!;
    const packs = Math.ceil((D(2, 5) * 0.12) / 10);
    expect(paintUse.products[0].packs).toBe(packs);
    expect(paintUse.groupCost).toBe(packs * 2000);
    // Items together pay for exactly those packs (to kopiykas per unit).
    const paid = walls.reduce((s, { it }) => s + it.quantity * it.origin.material.materials!.find((m) => m.category === "paint-wall")!.perUnit, 0);
    expect(Math.abs(paid - packs * 2000)).toBeLessThan(walls.reduce((s, { it }) => s + it.quantity, 0) * 0.01);
    // Finishing putty is bought once for walls and ceilings together.
    const ceilings = itemsOf(e, "ceiling:putty").reduce((sum, { it }) => sum + it.quantity * 1.05, 0);
    const putty = walls[0].it.origin.material.materials!.find((m) => m.category === "putty-finish")!;
    expect(putty.products[0].packs).toBe(Math.ceil((D(1, 5) + ceilings) / 20));
  });
  it("whole-estimate packs cost no more than buying per room", () => {
    const perRoom = walls.reduce((s, { it }) => s + Math.ceil((it.quantity * 2 * 1.05 * 0.12) / 10) * 2000, 0);
    const paintUse = walls[0].it.origin.material.materials!.find((m) => m.category === "paint-wall")!;
    expect(paintUse.groupCost).toBeLessThanOrEqual(perRoom);
  });
  it("switching a work off changes the packs for the rest", () => {
    const off = calc(book(WALLS), input({ exclusions: toggleExclusion(undefined, "a", "walls", false) }));
    const p1 = itemsOf(off, "walls:paint")[0].it.origin.material.materials!.find((m) => m.category === "paint-wall")!.products[0].packs;
    const p0 = walls[0].it.origin.material.materials!.find((m) => m.category === "paint-wall")!.products[0].packs;
    expect(p1).toBeLessThanOrEqual(p0);
  });
  it("keeps estimate totals consistent", () => {
    expect(e.rooms.reduce((s, r) => s + r.amount, 0)).toBe(e.budget);
    expect(e.groups.reduce((s, g) => s + g.amount, 0)).toBe(e.budget);
  });
});

describe("equivalence: never compare different characteristics as equal", () => {
  it("takes the median of products with the same key characteristics", () => {
    const e = calc(book([primer(), putty(), paint({ price: 1000 }), paint({ brand: "Інший", price: 3000 }), paint({ brand: "Третій", price: 2000 })]));
    const use = itemsOf(e, "walls:paint")[0].it.origin.material.materials!.find((m) => m.category === "paint-wall")!;
    expect(use.aggregate).toBe("median");
    expect(use.count).toBe(3);
    expect(use.groupCost).toBe(use.products.find((p) => p.price === 2000)!.cost);
  });
  it("products with different characteristics are not mixed: demo price with a warning", () => {
    const e = calc(book([primer(), putty(), paint(), paint({ brand: "Інший", specs: { washClass: 1, sheen: "матова" } })]));
    const { it } = itemsOf(e, "walls:paint")[0];
    expect(it.origin.material.kind).toBe("demo");
    expect(it.origin.material.mixedSpecs).toEqual(["Фарба для стін"]);
  });
  it("level-specific products win; level-free ones fill in", () => {
    const e = calc(book([primer(), putty(), paint({ level: "premium", price: 9000 }), paint({ brand: "Базова", price: 2000 })]));
    expect(itemsOf(e, "walls:paint")[0].it.origin.material.materials!.find((m) => m.category === "paint-wall")!.products[0].brand).toBe("Базова");
    const p = calc(book([primer(), putty(), paint({ level: "premium", price: 9000 }), paint({ brand: "Базова", price: 2000 })]), input({ materialLevel: "premium" }));
    expect(itemsOf(p, "walls:paint")[0].it.origin.material.materials!.find((m) => m.category === "paint-wall")!.products[0].price).toBe(9000);
  });
});

describe("missing data", () => {
  it("an item with a missing component keeps its demo price and names what is missing", () => {
    const e = calc(book([paint()]));
    const { it } = itemsOf(e, "walls:paint")[0];
    expect(it.origin.material.kind).toBe("demo");
    expect(it.origin.material.missingMaterials).toEqual(["Ґрунтовка", "Шпаклівка фінішна"]);
    const demo = calc(book([]));
    expect(it.materialPrice).toBe(itemsOf(demo, "walls:paint").find((x) => x.room.id === itemsOf(e, "walls:paint")[0].room.id)!.it.materialPrice);
  });
  it("other cities never use products", () => {
    const e = calc(book(WALLS, [], [file(WALLS, "kyiv")]), input({ region: "kyiv" }));
    for (const { it } of itemsOf(e, "walls:paint")) {
      expect(it.origin.material.kind).toBe("demo");
      expect(it.origin.material.missingMaterials).toBeUndefined();
    }
  });
  it("outdated products are used but flagged", () => {
    const old = book(WALLS.map((p) => ({ ...p, checkedAt: "2026-01-01" })));
    expect(itemsOf(calc(old), "walls:paint")[0].it.origin.material.stale).toBe(true);
  });
});

describe("precedence", () => {
  it("the user's own material price wins and is left out of the packs", () => {
    const e0 = calc(book(WALLS));
    const first = itemsOf(e0, "walls:paint")[0];
    const ov = setItemOverride(undefined, first.room.id, first.it, "materialPrice", 77);
    const e = calc(book(WALLS), input({ itemOverrides: ov }));
    const mine = itemsOf(e, "walls:paint").find((x) => x.room.id === first.room.id)!.it;
    expect(mine.materialPrice).toBe(77);
    expect(mine.origin.material.kind).toBe("user");
  });
  it("a per-unit material price record is kept as it is", () => {
    const rec: PriceRecordData = { item: "walls:paint", name: "Матеріали фарбування", category: "walls", part: "material", unit: "м²", amount: 111, source: { name: "Джерело", url: "https://example.com/r" }, checkedAt: "2026-10-01", verified: true, method: "manual" };
    const e = calc(book(WALLS, [rec]));
    const { it } = itemsOf(e, "walls:paint")[0];
    expect(it.materialPrice).toBe(111);
    expect(it.origin.material.materials).toBeUndefined();
  });
});

describe("kitchen-living", () => {
  const tile = (o: Partial<ProductData> = {}) =>
    prod({ category: "tile", model: "П-1", specs: { material: "керамограніт", format: "60×60" }, pack: { amount: 1.44, unit: "м²" }, consumption: { amount: 1, unit: "м²", per: "м²" }, price: 1500, ...o });
  const glue = prod({ category: "tile-adhesive", model: "К-1", specs: { class: "C1" }, pack: { amount: 25, unit: "кг" }, consumption: { amount: 4, unit: "кг", per: "м²" }, price: 600 });
  const grout = prod({ category: "grout", model: "Г-1", specs: { class: "CG2" }, pack: { amount: 2, unit: "кг" }, consumption: { amount: 0.3, unit: "кг", per: "м²" }, price: 300 });
  it("the kitchen-zone floor tile is priced from products; floor and wall tile are bought separately", () => {
    const e = calc(book([tile(), glue, grout]));
    const floors = itemsOf(e, "floor:tile");
    const kl = floors.find((x) => x.room.kind === "kitchen-living")!.it;
    expect(kl.origin.material.kind).toBe("catalog");
    const floorTile = kl.origin.material.materials!.find((m) => m.category === "tile")!;
    const wallTile = itemsOf(e, "walls:tiles")[0].it.origin.material.materials!.find((m) => m.category === "tile")!;
    const floorNeed = floors.reduce((s, x) => s + x.it.quantity * 1.1, 0);
    expect(floorTile.products[0].packs).toBe(Math.ceil(floorNeed / 1.44 - 1e-9));
    expect(wallTile.groupCost).not.toBe(floorTile.groupCost);
  });
});

describe("smart savings with products", () => {
  const economy = [
    primer({ level: "economy", model: "Е-Г", price: 300 }),
    putty({ level: "economy", model: "Е-Ш", price: 250 }),
    paint({ level: "economy", model: "Е-Ф", price: 1200, specs: { washClass: 3, sheen: "матова" } }),
  ];
  const standard = [primer({ level: "standard" }), putty({ level: "standard" }), paint({ level: "standard" })];
  const tipOf = (e: Estimate, id: string) => e.savings!.find((t) => t.id === id);
  it("a cheaper class is computed from products and shows what changes", () => {
    const e = calc(book([...standard, ...economy]));
    const t = tipOf(e, "wall-paint-level")!;
    expect(t.status).toBe("computed");
    expect(t.saving).toBeGreaterThan(0);
    const paintChange = t.compare!.find((c) => c.label === "Фарба для стін")!;
    expect(paintChange.from).toContain("2");
    expect(paintChange.to).toContain("3");
    // Primer and putty keep the same key characteristics: not listed as a change.
    expect(t.compare!.map((c) => c.label)).toEqual(["Фарба для стін"]);
  });
  it("selecting it re-prices the rooms it covers, with whole packs", () => {
    const plain = calc(book([...standard, ...economy]));
    const chosen = calc(book([...standard, ...economy]), input({ savings: ["wall-paint-level"] }));
    expect(chosen.budget).toBeLessThan(plain.budget);
    const changed = itemsOf(chosen, "walls:paint").filter(({ it }) => it.appliedTips?.includes("wall-paint-level"));
    expect(changed.length).toBeGreaterThan(0);
    for (const { room, it } of changed) {
      expect(["living", "bedroom"]).toContain(room.kind);
      expect(it.materialLevel).toBe("economy");
      expect(it.origin.material.materials!.find((m) => m.category === "paint-wall")!.products[0].price).toBe(1200);
    }
    const kitchenLiving = itemsOf(chosen, "walls:paint").find(({ room }) => room.kind === "kitchen-living")!.it;
    expect(kitchenLiving.materialLevel).toBeUndefined();
  });
  it("without products of the cheaper class there is no sum", () => {
    const t = tipOf(calc(book(standard)), "wall-paint-level")!;
    expect(t.status).toBe("no-prices");
    expect(t.saving).toBeUndefined();
  });
  it("a «cheaper» class that costs more is not applied", () => {
    const dear = economy.map((p) => ({ ...p, price: p.price * 10 }));
    const plain = calc(book([...standard, ...dear]));
    const chosen = calc(book([...standard, ...dear]), input({ savings: ["wall-paint-level"] }));
    expect(tipOf(chosen, "wall-paint-level")!.saving).toBe(0);
    expect(chosen.budget).toBe(plain.budget);
  });
  it("quantity tips re-price whole packs", () => {
    const sockets = [
      prod({ category: "socket", model: "Р-1", specs: { type: "розетка з заземленням" }, pack: { amount: 1, unit: "шт" }, consumption: { amount: 1, unit: "шт", per: "шт" }, price: 150 }),
      prod({ category: "socket-box", model: "П-1", specs: { wall: "бетон" }, pack: { amount: 10, unit: "шт" }, consumption: { amount: 1, unit: "шт", per: "шт" }, price: 100 }),
    ];
    const rec = (item: string): PriceRecordData => ({ item, name: "Робота", category: "electrical", part: "labour", unit: "шт", amount: 100, source: { name: "Джерело", url: "https://example.com/l" }, checkedAt: "2026-10-01", verified: true, method: "manual" });
    const e = calc(book(sockets, [rec("electrical:points")]));
    const t = tipOf(e, "plan-sockets")!;
    expect(t.status).toBe("computed");
    expect(t.saving).toBeGreaterThan(0);
  });
});

describe("item input never turns an untouched field into an edit", () => {
  it("prices with kopiykas round-trip through the calculated value", () => {
    const e = calc(book(WALLS));
    const { it } = itemsOf(e, "walls:paint")[0] as { it: EstimateItem };
    expect(it.edited).toBe(false);
    expect(it.calculated.materialPrice).toBe(it.materialPrice);
  });
});

describe("manual update of products from a table", () => {
  const header = "category;level;brand;model;name;specs;packAmount;packUnit;consumption;consumptionPer;consumptionSourceName;consumptionSourceUrl;price;storeName;storeUrl;url;checkedAt;verified;note\n";
  it("reads Excel-style CSV with characteristics, packs and consumption", async () => {
    const { csvToProducts, parseSpecs } = await import("../../../scripts/product-csv");
    expect(parseSpecs("washClass=2 | sheen=матова")).toEqual({ washClass: 2, sheen: "матова" });
    const csv =
      "﻿" +
      header +
      'paint-wall;standard;ТестБренд;Ф-1;Фарба тестова;washClass=2|sheen=матова;10;л;"0,12";м²;Тех. лист;https://example.com/tds;"2 000";Магазин;https://example.com;https://example.com/p;20.10.2026;так;\n';
    const { products, errors } = csvToProducts(csv);
    expect(errors).toEqual([]);
    expect(products[0]).toMatchObject({
      category: "paint-wall",
      level: "standard",
      specs: { washClass: 2, sheen: "матова" },
      pack: { amount: 10, unit: "л" },
      consumption: { amount: 0.12, unit: "л", per: "м²", source: { url: "https://example.com/tds" } },
      price: 2000,
      checkedAt: "2026-10-20",
      verified: true,
    });
  });
  it("reports bad rows with their line number", async () => {
    const { csvToProducts } = await import("../../../scripts/product-csv");
    const { errors } = csvToProducts(header + "paint-wall;;Б;М;Назва;sheen=матова;abc;л;0,1;м²;;;100;Магазин;;not-a-url;2026-10-20;так;\n");
    expect(errors[0]).toContain("рядок 2");
  });
  it("merging keeps different products and replaces the same product with a newer check", async () => {
    const { mergeProducts } = await import("../../../scripts/product-csv");
    const merged = mergeProducts([paint({ price: 100 })], [paint({ price: 150, checkedAt: "2026-10-21" }), paint({ brand: "Інший" })]);
    expect(merged).toHaveLength(2);
    expect(merged.find((p) => p.brand === "ТестБренд")!.price).toBe(150);
    expect(mergeProducts(merged, [paint({ price: 1, checkedAt: "2026-01-01" })]).find((p) => p.brand === "ТестБренд")!.price).toBe(150);
  });
});
