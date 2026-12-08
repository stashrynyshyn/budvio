/**
 * Detailed estimate items: which concrete works make up floor, walls, ceiling,
 * electrical and plumbing in a room, their quantities, and DEMO unit prices.
 *
 * Unit prices are derived from the demo per-m² model (see mock-catalog.ts):
 * the money the model assigns to a work is split across its items and divided
 * by each item's quantity. So, without edits, the detailed estimate matches the
 * summary model. These are NOT market prices.
 */
import { DEFAULT_PRICE_BOOK, findPrice, itemDefinition, type PriceBook, type PriceOrigin } from "./price-catalog";
import { kitchenZoneArea } from "./layouts";
import type {
  CalculatorInput,
  EstimateItem,
  ItemOverride,
  ItemUnit,
  LabourGroupId,
  Room,
  RoomKind,
  WorkArea,
} from "./types";

export const CEILING_HEIGHT_M = 2.7;
/** Share of wall area taken by doors and windows. */
export const OPENINGS_SHARE = 0.12;

const round1 = (n: number) => Math.round(n * 10) / 10;

/** Approximate room geometry from its floor area (a 1 : 1.25 rectangle). */
export function roomGeometry(room: Room) {
  const a = Math.sqrt(room.area / 1.25);
  const perimeter = 2 * (a + 1.25 * a);
  return {
    floor: round1(room.area),
    perimeter: round1(perimeter),
    walls: round1(perimeter * CEILING_HEIGHT_M * (1 - OPENINGS_SHARE)),
  };
}

const WET: RoomKind[] = ["kitchen", "bathroom", "toilet"];
/** Rooms with kitchen works: backsplash, extra sockets, sink connection. */
const KITCHEN: RoomKind[] = ["kitchen", "kitchen-living"];
const PLUMBING_POINTS: Partial<Record<RoomKind, number>> = { bathroom: 6, toilet: 3, kitchen: 3, "kitchen-living": 3 };
const FIXTURES: Partial<Record<RoomKind, number>> = { bathroom: 4, toilet: 2, kitchen: 2, "kitchen-living": 2 };
/** Backsplash area, m², and extra kitchen sockets (worktop and appliances). */
const BACKSPLASH_M2 = 3;
const KITCHEN_EXTRA_POINTS = 4;

interface Template {
  key: string;
  label: string;
  unit: ItemUnit;
  quantity: number;
  /** Weight in the work's materials. 0 = labour only. */
  mw: number;
  /** Weight in the work's labour of `group`. */
  lw: number;
  group: LabourGroupId;
}

/** The items a work consists of, before prices. */
export function itemTemplates(area: WorkArea, room: Room, input: CalculatorInput): Template[] {
  const g = roomGeometry(room);
  const rough = input.repairType !== "cosmetic";
  const wet = WET.includes(room.kind);
  const kitchen = KITCHEN.includes(room.kind);
  const combined = room.kind === "kitchen-living";
  const t: Template[] = [];
  // Labels and units come from the registry (prices/items.json); the label argument documents intent only.
  const def = (key: string) => itemDefinition(`${area}:${key}`);
  const demolition = (key: string, _label: string, _unit: ItemUnit, quantity: number): Template => ({
    key: `${area}:${key}`, label: def(key).label, unit: def(key).unit, quantity, mw: 0, lw: 1, group: "demolition",
  });
  const work = (key: string, _label: string, _unit: ItemUnit, quantity: number, mw: number, lw: number, group: LabourGroupId = "labour"): Template => ({
    key: `${area}:${key}`, label: def(key).label, unit: def(key).unit, quantity, mw, lw, group,
  });

  switch (area) {
    case "floor":
      t.push(demolition("demolition", "Демонтаж старого покриття підлоги", "м²", g.floor));
      if (rough) t.push(work("screed", "Стяжка підлоги", "м²", g.floor, 0.25, 0.35));
      if (combined) {
        // One floor, two finishes: tile in the kitchen zone, the usual covering in the rest. Areas add up to the floor.
        const zone = Math.min(kitchenZoneArea(room.area), g.floor);
        const rest = round1(g.floor - zone);
        t.push({ ...work("tile", "", "м²", zone, 0.25, 0.22), label: `${def("tile").label} — кухонна зона` });
        t.push({ ...work("covering", "", "м²", rest, 0.4, 0.3), label: `${def("covering").label} — зона вітальні` });
        // No skirting along the kitchen units.
        t.push(work("skirting", "Плінтус", "м.п.", round1(g.perimeter * (rest / g.floor)), 0.1, 0.15));
        break;
      }
      t.push(
        wet
          ? work("tile", "Укладання плитки на підлогу", "м²", g.floor, 0.7, 0.6)
          : work("covering", "Укладання підлогового покриття", "м²", g.floor, 0.65, 0.5),
      );
      if (!wet) t.push(work("skirting", "Плінтус", "м.п.", g.perimeter, 0.1, 0.15));
      break;
    case "walls":
      t.push(demolition("demolition", "Зняття старого оздоблення стін", "м²", g.walls));
      if (rough) t.push(work("plaster", "Штукатурення й вирівнювання стін", "м²", g.walls, 0.3, 0.45));
      if (room.kind === "bathroom" || room.kind === "toilet") {
        t.push(work("tiles", "Облицювання стін плиткою", "м²", g.walls, 0.8, 0.7));
      } else if (kitchen) {
        t.push(work("paint", "Шпаклювання й фарбування стін", "м²", round1(g.walls - BACKSPLASH_M2), combined ? 0.6 : 0.45, combined ? 0.5 : 0.4));
        t.push(work("backsplash", "Плитковий фартух", "м²", BACKSPLASH_M2, combined ? 0.15 : 0.3, combined ? 0.1 : 0.2));
      } else {
        t.push(work("paint", "Шпаклювання й фарбування стін", "м²", g.walls, 0.7, 0.55));
      }
      break;
    case "ceiling":
      t.push(demolition("demolition", "Очищення старої стелі", "м²", g.floor));
      t.push(work("putty", "Шпаклювання стелі", "м²", g.floor, 0.35, 0.55));
      t.push(work("paint", "Фарбування стелі", "м²", g.floor, 0.65, 0.45));
      break;
    case "electrical":
      t.push(work("cable", "Прокладання кабелю", "м.п.", Math.round(room.area * 2 + 8), 0.5, 0.45, "electrical"));
      t.push(work("points", "Розетки й вимикачі", "шт", Math.max(4, Math.round(room.area / 2.5) + (kitchen ? KITCHEN_EXTRA_POINTS : 0)), 0.3, 0.35, "electrical"));
      t.push(work("lights", "Встановлення світильників", "шт", Math.max(1, Math.round(room.area / 8)), 0.2, 0.2, "electrical"));
      break;
    case "plumbing":
      // A kitchen-living room has plumbing only for the kitchen sink and appliances.
      if (!wet && !combined) break;
      t.push(demolition("demolition", "Демонтаж старої сантехніки", "шт", FIXTURES[room.kind] ?? 1));
      t.push(work("pipes", "Розведення труб водопостачання й каналізації", "точка", PLUMBING_POINTS[room.kind] ?? 2, 0.4, 0.55, "plumbing"));
      t.push(work("fixtures", "Встановлення сантехприладів", "шт", FIXTURES[room.kind] ?? 1, 0.6, 0.45, "plumbing"));
      break;
  }
  return t;
}

/** Money the summary model assigns to one work in one room, by part. */
export interface WorkMoney {
  materials: number;
  /** Labour of the work's own group (labour / electrical / plumbing). */
  labour: number;
  demolition: number;
}

/** Whole UAH per unit; never 0 when there is money to price. */
const unitPrice = (amount: number, quantity: number) =>
  amount > 0 && quantity > 0 ? Math.max(1, Math.round(amount / quantity)) : 0;

/**
 * Builds priced items for a work. Price order for each part (material, labour):
 * user's edit → verified catalog price → demo price derived from the model.
 */
export function buildWorkItems(
  area: WorkArea,
  room: Room,
  input: CalculatorInput,
  money: WorkMoney,
  overrides: Record<string, ItemOverride> | undefined,
  book: PriceBook = DEFAULT_PRICE_BOOK,
  now: Date = new Date(),
): EstimateItem[] {
  const templates = itemTemplates(area, room, input).filter((t) => t.group !== "demolition" || money.demolition > 0);
  const regular = templates.filter((t) => t.group !== "demolition");
  const mwSum = regular.reduce((s, t) => s + t.mw, 0);
  const lwSum = regular.reduce((s, t) => s + t.lw, 0);

  return templates.map((t) => {
    const demoMaterial =
      t.group === "demolition" || mwSum === 0 ? 0 : unitPrice((money.materials * t.mw) / mwSum, t.quantity);
    const demoLabour =
      t.group === "demolition" ? unitPrice(money.demolition, t.quantity) : lwSum === 0 ? 0 : unitPrice((money.labour * t.lw) / lwSum, t.quantity);
    const hasMaterial = itemDefinition(t.key).material;
    const catMaterial = hasMaterial ? findPrice(book, t.key, "materialPrice", input.region, input.materialLevel, now) : null;
    const catLabour = findPrice(book, t.key, "labourPrice", input.region, input.materialLevel, now);
    const demo: PriceOrigin = { kind: "demo" };
    const calcMaterial = catMaterial?.value ?? demoMaterial;
    const calcLabour = catLabour?.value ?? demoLabour;
    const o = overrides?.[t.key];
    const quantity = o?.quantity ?? t.quantity;
    const materialPrice = o?.materialPrice ?? calcMaterial;
    const labourPrice = o?.labourPrice ?? calcLabour;
    const materialTotal = quantity * materialPrice;
    const labourTotal = quantity * labourPrice;
    return {
      key: t.key,
      label: t.label,
      unit: t.unit,
      quantity,
      materialPrice,
      labourPrice,
      labourGroup: t.group,
      materialTotal,
      labourTotal,
      total: materialTotal + labourTotal,
      edited: Boolean(o && (o.quantity !== undefined || o.materialPrice !== undefined || o.labourPrice !== undefined)),
      calculated: { quantity: t.quantity, materialPrice: calcMaterial, labourPrice: calcLabour },
      origin: {
        material: o?.materialPrice !== undefined ? { kind: "user" } : (catMaterial?.origin ?? (hasMaterial ? demo : (catLabour?.origin ?? demo))),
        labour: o?.labourPrice !== undefined ? { kind: "user" } : (catLabour?.origin ?? demo),
      },
    };
  });
}

/** Limits for edited values. */
export const ITEM_LIMITS = { quantity: 10_000, price: 1_000_000 } as const;
