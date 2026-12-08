/**
 * Estimate engine. Pure functions, no React, no I/O.
 *
 * Pipeline: input → scope (rooms, areas) → line items (exact UAH) → totals.
 * Rounding happens once at the end, with largest-remainder allocation so that
 * displayed parts always sum to the displayed total.
 *
 * The demo engine emits one line per budget group from per-m² rates. A future
 * detailed engine only needs to emit more specific `LineItem`s; totals,
 * grouping, rounding and room shares stay the same.
 */
import { DEMO_CATALOG, roomProfile, roomWeight, roomWetWeight, type LabourGroup, type PriceCatalog } from "./mock-catalog";
import { kitchenZoneArea, typicalLayout } from "./layouts";
import { formatArea } from "./format";
import { buildWorkItems } from "./items";
import { DEFAULT_PRICE_BOOK, ITEM_BY_KEY, isLiveRegion, liveCityLabels, type PriceBook } from "./price-catalog";
import { allocate, roundTo } from "./money";
import { evaluateSavings } from "./savings";
import { priceMaterials } from "./materials";
import { CONDITIONS, GROUP_LABELS, MATERIAL_LEVELS, REGIONS, REPAIR_TYPES, labelOf, roomName } from "./options";
import { validateInput } from "./validation";
import type {
  BudgetGroup,
  CalculatorInput,
  Estimate,
  GroupTotal,
  LineItem,
  EstimateItem,
  PriceCoverage,
  PriceSource,
  Room,
  RoomCost,
  TipResult,
  WorkArea,
  WorkCost,
} from "./types";

export const ENGINE_VERSION = 10;

/** Display order of works inside a room. */
export const WORK_ORDER: WorkArea[] = ["floor", "walls", "ceiling", "electrical", "plumbing"];

/** Exact UAH of one work in one room, split by budget group. */
export type Cell = Record<BudgetGroup, number>;
const emptyCell = (): Cell => ({ materials: 0, labour: 0, demolition: 0, electrical: 0, plumbing: 0, additional: 0 });
const cellTotal = (c: Cell) => c.materials + c.labour + c.demolition + c.electrical + c.plumbing + c.additional;

/** Display order of budget groups. */
export const GROUP_ORDER: BudgetGroup[] = ["materials", "labour", "demolition", "electrical", "plumbing", "additional"];

export class EstimateInputError extends Error {
  constructor(public readonly issues: string[]) {
    super(`Invalid estimate input: ${issues.join("; ")}`);
    this.name = "EstimateInputError";
  }
}

export interface Scope {
  rooms: Room[];
  /** Area the estimate covers, m². */
  area: number;
  /** Area weighted by room cost intensity. */
  weightedArea: number;
}

/** Which rooms and area the estimate covers. */
export function resolveScope(input: CalculatorInput, catalog: PriceCatalog = DEMO_CATALOG): Scope {
  let rooms: Room[] = [];
  if (input.propertyType === "room") {
    rooms = [{ id: "single-room", kind: input.roomKind ?? "other", area: input.area }];
  } else if (input.layoutMode === "custom") {
    rooms = input.rooms;
  } else if (input.layoutMode === "typical") {
    rooms =
      input.rooms.length > 0 ? input.rooms : typicalLayout(input.area, input.roomCount, input.propertyType, input.kitchenLayout);
  }
  if (rooms.length === 0) return { rooms, area: input.area, weightedArea: input.area };
  const area = rooms.reduce((s, r) => s + r.area, 0);
  const weightedArea = rooms.reduce((s, r) => s + roomWeight(r, catalog), 0);
  return { rooms, area, weightedArea };
}

/** Exact line items for the demo per-m² model. */
export function buildLineItems(input: CalculatorInput, scope: Scope, catalog: PriceCatalog = DEMO_CATALOG): LineItem[] {
  const region = catalog.regionFactor[input.region];
  const labourRate =
    catalog.labourPerM2[input.repairType] *
    catalog.conditionFactor[input.condition] *
    catalog.propertyFactor[input.propertyType] *
    region;
  const materialsRate = catalog.materialsPerM2[input.materialLevel] * catalog.materialsUse[input.repairType] * region;
  const W = scope.weightedArea;

  const split = catalog.labourSplit[input.repairType];
  const hasDemolition = input.condition !== "shell";
  const lines: LineItem[] = [
    {
      group: "materials",
      label: GROUP_LABELS.materials.label,
      quantity: W,
      unit: "м²",
      unitPrice: materialsRate,
      amount: W * materialsRate,
    },
  ];
  for (const g of ["labour", "demolition", "electrical", "plumbing"] as LabourGroup[]) {
    if (g === "demolition" && !hasDemolition) continue;
    const rate = labourRate * split[g];
    lines.push({ group: g, label: GROUP_LABELS[g].label, quantity: W, unit: "м²", unitPrice: rate, amount: W * rate });
  }
  const base = lines.reduce((s, l) => s + l.amount, 0);
  lines.push({
    group: "additional",
    label: GROUP_LABELS.additional.label,
    quantity: catalog.additionalPercent * 100,
    unit: "%",
    unitPrice: base,
    amount: base * catalog.additionalPercent,
  });
  return lines;
}

/**
 * Splits the scope's group totals into cells: room × work × group.
 * Surfaces take general labour, their materials and demolition; electrical and
 * plumbing take their own labour plus their share of materials (and of
 * demolition for plumbing). Plumbing lives only in wet rooms. Every cell
 * carries its own additional costs, so switching a work off removes all of it.
 */
export function buildRoomCells(
  scope: Scope,
  lines: LineItem[],
  catalog: PriceCatalog = DEMO_CATALOG,
): Record<WorkArea, Cell>[] {
  const total = (g: BudgetGroup) => lines.filter((l) => l.group === g).reduce((s, l) => s + l.amount, 0);
  const G = {
    materials: total("materials"),
    labour: total("labour"),
    demolition: total("demolition"),
    electrical: total("electrical"),
    plumbing: total("plumbing"),
  };
  const W = scope.weightedArea;
  const weights = scope.rooms.map((r) => roomWeight(r, catalog));
  // Plumbing goes to wet zones only (for a kitchen-living room, its kitchen zone).
  const wetWeights = scope.rooms.map((r) => roomWetWeight(r, catalog));
  const wetWeight = wetWeights.reduce((s, w) => s + w, 0);

  return scope.rooms.map((room, i) => {
    const p = roomProfile(room, catalog);
    const share = weights[i] / W;
    const cells = { floor: emptyCell(), walls: emptyCell(), ceiling: emptyCell(), electrical: emptyCell(), plumbing: emptyCell() };

    const materials = G.materials * share;
    const matPlumbing = p.wet ? materials * p.materialsPlumbing : 0;
    const matElectrical = materials * p.materialsElectrical;
    const matSurfaces = materials - matPlumbing - matElectrical;
    const demolition = G.demolition * share;
    const demPlumbing = p.wet ? demolition * p.demolitionPlumbing : 0;
    const demSurfaces = demolition - demPlumbing;
    const labour = G.labour * share;

    for (const sf of ["floor", "walls", "ceiling"] as const) {
      cells[sf].materials = matSurfaces * p.surfaces[sf];
      cells[sf].labour = labour * p.surfaces[sf];
      cells[sf].demolition = demSurfaces * p.surfaces[sf];
    }
    cells.electrical.electrical = G.electrical * share;
    cells.electrical.materials = matElectrical;
    if (p.wet && wetWeight > 0) {
      cells.plumbing.plumbing = G.plumbing * (wetWeights[i] / wetWeight);
      cells.plumbing.materials = matPlumbing;
      cells.plumbing.demolition = demPlumbing;
    }
    for (const c of Object.values(cells)) {
      const base = c.materials + c.labour + c.demolition + c.electrical + c.plumbing;
      c.additional = base * catalog.additionalPercent;
    }
    return cells;
  });
}

export function calculateEstimate(
  input: CalculatorInput,
  id: string,
  catalog: PriceCatalog = DEMO_CATALOG,
  now: Date = new Date(),
  book: PriceBook = DEFAULT_PRICE_BOOK,
): Estimate {
  const issues = validateInput(input);
  if (issues.length) throw new EstimateInputError(issues);

  const scope = resolveScope(input, catalog);
  if (!(scope.area > 0) || !(scope.weightedArea > 0)) throw new EstimateInputError(["Площа має бути більшою за нуль"]);

  const fullLines = buildLineItems(input, scope, catalog);
  const exclusions = input.exclusions ?? {};
  const isOff = (roomId: string, area: WorkArea) => exclusions[roomId]?.includes(area) ?? false;

  // Exact amounts per group, per room and per work — only what is switched on.
  const groupExactMap: Record<BudgetGroup, number> = emptyCell();
  let roomExact: number[] = [];
  let roomCells: Record<WorkArea, Cell>[] = [];
  let roomItems: Record<WorkArea, EstimateItem[]>[] = [];
  let savings: TipResult[] = [];
  if (scope.rooms.length > 0) {
    // The summary model sets the money per work; detailed items price it and
    // then become the source of truth, so edited quantities and prices flow up.
    const modelCells = buildRoomCells(scope, fullLines, catalog);
    roomItems = scope.rooms.map((room, i) => {
      const out = {} as Record<WorkArea, EstimateItem[]>;
      for (const area of WORK_ORDER) {
        const c = modelCells[i][area];
        if (cellTotal(c) <= 0) {
          out[area] = [];
          continue;
        }
        out[area] = buildWorkItems(
          area,
          room,
          input,
          { materials: c.materials, labour: c.labour + c.electrical + c.plumbing, demolition: c.demolition },
          input.itemOverrides?.[room.id],
          book,
          now,
        );
      }
      return out;
    });
    // Materials from concrete products (live cities only): consumption, layers, reserve, whole packs.
    priceMaterials(input, scope.rooms, roomItems, isOff, book, now);
    // Selected savings tips change items only where prices are comparable.
    savings = evaluateSavings(input, scope.rooms, roomItems, isOff, book, now, catalog.additionalPercent);
    roomCells = roomItems.map((byArea) => {
      const cells = {} as Record<WorkArea, Cell>;
      for (const area of WORK_ORDER) cells[area] = cellFromItems(byArea[area], catalog.additionalPercent);
      return cells;
    });
    roomExact = roomCells.map((cells, i) =>
      WORK_ORDER.reduce((sum, area) => {
        if (isOff(scope.rooms[i].id, area)) return sum;
        const c = cells[area];
        for (const g of GROUP_ORDER) groupExactMap[g] += c[g];
        return sum + cellTotal(c);
      }, 0),
    );
  } else {
    for (const l of fullLines) groupExactMap[l.group] += l.amount;
    // Without rooms only general advice applies.
    savings = evaluateSavings(input, [], [], isOff, book, now, catalog.additionalPercent);
  }

  const exactBudget = GROUP_ORDER.reduce((s, g) => s + groupExactMap[g], 0);
  if (!Number.isFinite(exactBudget) || exactBudget <= 0) {
    throw new EstimateInputError(["Усі роботи вимкнено — немає що рахувати"]);
  }
  const lines: LineItem[] = fullLines
    .map((l) => ({ ...l, amount: groupExactMap[l.group] }))
    .filter((l) => l.amount > 0);

  // One rounding for the total; parts are allocated to match it exactly.
  const budget = roundTo(exactBudget);
  const groupExact = GROUP_ORDER.map((g) => groupExactMap[g]);
  const groupRounded = allocate(groupExact, budget);
  const groups: GroupTotal[] = GROUP_ORDER.map((group, i) => ({
    group,
    amount: groupRounded[i],
    share: groupExact[i] / exactBudget,
  })).filter((_, i) => groupExact[i] > 0);

  const roomRounded = allocate(roomExact, budget);
  const rooms: RoomCost[] = scope.rooms.map((room, i) => {
    const cells = roomCells[i];
    // A work stays listed while it has items, even if the user set it to 0 ₴.
    const available = WORK_ORDER.filter((a) => roomItems[i][a].length > 0);
    const includedExact = available.map((a) => (isOff(room.id, a) ? 0 : cellTotal(cells[a])));
    const includedRounded = allocate(includedExact, roomRounded[i]);
    const works: WorkCost[] = available.map((area, k) => {
      const items = roomItems[i][area];
      const itemsTotal = items.reduce((sum, it) => sum + it.total, 0);
      return {
        area,
        included: !isOff(room.id, area),
        items,
        itemsTotal,
        additional: cells[area].additional,
        exactTotal: cellTotal(cells[area]),
        amount: includedRounded[k],
        fullAmount: roundTo(cellTotal(cells[area])),
      };
    });
    return { room, amount: roomRounded[i], share: roomExact[i] / exactBudget, works };
  });

  const coverage = scope.rooms.length > 0 ? priceCoverage(rooms) : undefined;
  const livePrices = { live: isLiveRegion(book, input.region), cities: liveCityLabels(book.policy) };
  const reserve = roundTo(exactBudget * catalog.reservePercent);
  return {
    id,
    createdAt: now.toISOString(),
    engineVersion: ENGINE_VERSION,
    input,
    scopeArea: Math.round(scope.area * 10) / 10,
    budget,
    low: roundTo(exactBudget * (1 - catalog.rangeSpread)),
    high: roundTo(exactBudget * (1 + catalog.rangeSpread)),
    reserve,
    reservePercent: catalog.reservePercent,
    totalWithReserve: budget + reserve,
    perSquareMeter: Math.round(exactBudget / scope.area / 10) * 10,
    groups,
    rooms,
    lines,
    assumptions: [...buildAssumptions(input, scope, catalog, coverage, livePrices), ...materialNotes(rooms)],
    priceSource: estimatePriceSource(catalog, coverage),
    savings,
    livePrices,
    priceCoverage: coverage,
    catalogVersion: book.version,
  };
}

/** Counts which price parts of included works come from the catalog, demo model or the user. */
export function priceCoverage(rooms: RoomCost[]): PriceCoverage {
  const c: PriceCoverage = { catalogParts: 0, demoParts: 0, userParts: 0, staleParts: 0, sources: [] };
  const sources = new Map<string, { name: string; url?: string; updatedAt: string }>();
  for (const r of rooms)
    for (const w of r.works) {
      if (!w.included) continue;
      for (const it of w.items) {
        const parts = [it.origin.labour, ...(ITEM_BY_KEY[it.key]?.material ? [it.origin.material] : [])];
        for (const o of parts) {
          if (o.kind === "user") c.userParts++;
          else if (o.kind === "demo") c.demoParts++;
          else {
            c.catalogParts++;
            if (o.stale) c.staleParts++;
            if (o.sources?.length) {
              for (const src of o.sources) {
                const key = src.url ?? src.name;
                const prev = sources.get(key);
                if (!prev || prev.updatedAt < src.checkedAt) sources.set(key, { name: src.name, url: src.url, updatedAt: src.checkedAt });
              }
            } else if (o.sourceName && o.updatedAt) {
              sources.set(o.sourceUrl ?? o.sourceName, { name: o.sourceName, url: o.sourceUrl, updatedAt: o.updatedAt });
            }
          }
        }
      }
    }
  c.sources = [...sources.values()].sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
  return c;
}

/** The estimate-level price source: demo, mixed or fully from the verified catalog. */
function estimatePriceSource(catalog: PriceCatalog, coverage: PriceCoverage | undefined): PriceSource {
  if (!coverage || coverage.catalogParts === 0) return catalog.source;
  const newest = coverage.sources[0]?.updatedAt ?? catalog.source.updatedAt;
  if (coverage.demoParts === 0) {
    return { id: "verified-catalog", label: "Каталог перевірених цін", isDemo: false, updatedAt: newest };
  }
  return { id: "mixed", label: "Частково каталог, частково демо-ціни", isDemo: true, updatedAt: newest };
}

/** Sums a work's items into budget groups, plus its additional costs. */
export function cellFromItems(items: EstimateItem[], additionalPercent: number): Cell {
  const c = emptyCell();
  for (const it of items) {
    c.materials += it.materialTotal;
    c[it.labourGroup] += it.labourTotal;
  }
  c.additional = (c.materials + c.labour + c.demolition + c.electrical + c.plumbing) * additionalPercent;
  return c;
}

/** Number of items the user edited. */
export function countEdited(e: Estimate): number {
  return e.rooms.reduce((s, r) => s + r.works.reduce((w, wk) => w + wk.items.filter((it) => it.edited).length, 0), 0);
}

/**
 * Returns new item overrides with one field set. A value equal to the
 * calculated one removes the edit, so "restore" is just typing it back.
 */
export function setItemOverride(
  overrides: CalculatorInput["itemOverrides"],
  roomId: string,
  item: EstimateItem,
  field: "quantity" | "materialPrice" | "labourPrice",
  value: number | undefined,
): NonNullable<CalculatorInput["itemOverrides"]> {
  const next = { ...(overrides ?? {}) };
  const room = { ...(next[roomId] ?? {}) };
  const o = { ...(room[item.key] ?? {}) };
  if (value === undefined || value === item.calculated[field]) delete o[field];
  else o[field] = value;
  if (Object.keys(o).length) room[item.key] = o;
  else delete room[item.key];
  if (Object.keys(room).length) next[roomId] = room;
  else delete next[roomId];
  return next;
}

/** Removes every edit of one work in one room. */
export function resetWorkOverrides(
  overrides: CalculatorInput["itemOverrides"],
  roomId: string,
  area: WorkArea,
): NonNullable<CalculatorInput["itemOverrides"]> {
  const next = { ...(overrides ?? {}) };
  const room = Object.fromEntries(Object.entries(next[roomId] ?? {}).filter(([k]) => !k.startsWith(`${area}:`)));
  if (Object.keys(room).length) next[roomId] = room;
  else delete next[roomId];
  return next;
}

/** Number of works switched off in the estimate. */
export function countExcluded(e: Estimate): number {
  return e.rooms.reduce((s, r) => s + r.works.filter((w) => !w.included).length, 0);
}

/** Returns new exclusions with one work toggled. */
export function toggleExclusion(
  exclusions: CalculatorInput["exclusions"],
  roomId: string,
  area: WorkArea,
  included: boolean,
): NonNullable<CalculatorInput["exclusions"]> {
  const next = { ...(exclusions ?? {}) };
  const set = new Set(next[roomId] ?? []);
  if (included) set.delete(area);
  else set.add(area);
  if (set.size) next[roomId] = WORK_ORDER.filter((a) => set.has(a));
  else delete next[roomId];
  return next;
}

/** How material prices were built from products, and where data is missing. */
function materialNotes(rooms: RoomCost[]): string[] {
  const items = rooms.flatMap((r) => r.works.filter((w) => w.included).flatMap((w) => w.items));
  const fromProducts = items.filter((it) => it.origin.material.materials?.length).length;
  const lacking = items.filter((it) => it.origin.material.missingMaterials?.length || it.origin.material.mixedSpecs?.length).length;
  const out: string[] = [];
  if (fromProducts) {
    out.push(
      `Матеріали для ${fromProducts} позицій пораховано з конкретних товарів: норма витрати з картки товару × кількість шарів × запас, цілими упаковками на весь кошторис.`,
    );
  }
  if (lacking) out.push(`Для ${lacking} позицій бракує перевірених даних про товари — ціни матеріалів там демонстраційні.`);
  return out;
}

/** Says which cities have real prices and what that means for this estimate. */
export function livePricesNote(
  input: CalculatorInput,
  livePrices: { live: boolean; cities: string[] },
  coverage?: PriceCoverage,
): string | null {
  if (!livePrices.cities.length) return null;
  const cities = livePrices.cities.join(", ");
  const regionName = labelOf(REGIONS, input.region);
  if (!livePrices.live) {
    return input.region === "unspecified" || input.region === "other"
      ? `Реальні ціни поки підключено лише для: ${cities}. Регіон не вказано, тому всі ціни демонстраційні.`
      : `Реальні ціни поки підключено лише для: ${cities}. Для регіону «${regionName}» усі ціни демонстраційні.`;
  }
  if (!coverage || coverage.catalogParts === 0) return `Для регіону «${regionName}» перевірених цін у каталозі поки немає — усі ціни демонстраційні.`;
  if (coverage.demoParts > 0) return "Позиції без перевіреної ціни позначено як демонстраційні.";
  return null;
}

function buildAssumptions(
  input: CalculatorInput,
  scope: Scope,
  catalog: PriceCatalog,
  coverage?: PriceCoverage,
  livePrices?: { live: boolean; cities: string[] },
): string[] {
  const list: string[] = [];
  const parts = coverage ? coverage.catalogParts + coverage.demoParts + coverage.userParts : 0;
  if (!coverage || coverage.catalogParts === 0) {
    if (catalog.source.isDemo) {
      list.push("Ціни взято з демонстраційного каталогу. Це не ринкові ціни, а приклад роботи калькулятора.");
    }
  } else if (coverage.demoParts > 0) {
    list.push(
      `Перевірені ціни з каталогу є для ${coverage.catalogParts} з ${parts} цін у кошторисі. Решта — демонстраційні, не ринкові.`,
    );
  } else {
    list.push("Усі ціни позицій взято з каталогу перевірених цін (або введено вами).");
  }
  const where = livePrices ? livePricesNote(input, livePrices, coverage) : null;
  if (where) list.push(where);
  if (coverage && coverage.staleParts > 0) {
    list.push(`${coverage.staleParts} цін із каталогу давно не оновлювалися — можуть бути застарілими.`);
  }
  list.push(
    `${labelOf(REPAIR_TYPES, input.repairType)} ремонт, матеріали «${labelOf(MATERIAL_LEVELS, input.materialLevel).toLowerCase()}», стан: ${labelOf(CONDITIONS, input.condition).toLowerCase()}.`,
  );
  list.push(
    `Діапазон ±${Math.round(catalog.rangeSpread * 100)}% — різниця між підрядниками та роботами, які не видно без огляду.`,
  );
  list.push(
    `Додаткові витрати — ${Math.round(catalog.additionalPercent * 100)}% від робіт і матеріалів. Резерв ${Math.round(catalog.reservePercent * 100)}% радимо відкласти понад бюджет на непередбачене.`,
  );
  if (input.condition === "shell") list.push("Демонтаж не враховано: у житлі без ремонту нічого знімати.");
  if (scope.rooms.length > 0) {
    list.push("Сантехнічні роботи віднесено до кухні та санвузлів; у житлових кімнатах їх немає.");
    for (const r of scope.rooms.filter((x) => x.kind === "kitchen-living")) {
      list.push(
        `${roomName(r)}: одне приміщення ${formatArea(r.area)} — підлогу, стіни й стелю пораховано один раз. Кухонна зона — приблизно ${formatArea(kitchenZoneArea(r.area))}: плитка на підлозі, фартух, додаткові розетки й підключення мийки.`,
      );
    }
    const off = Object.entries(input.exclusions ?? {}).filter(([id, a]) => a.length && scope.rooms.some((r) => r.id === id));
    if (off.length) list.push("Частину робіт ви вимкнули — їх немає в бюджеті.");
    if (Object.keys(input.itemOverrides ?? {}).length) {
      list.push("Частину кількостей або цін ви змінили вручну — суми пораховано з ваших значень.");
    }
  }
  if (input.propertyType !== "room") {
    if (input.layoutMode === "typical") {
      list.push("Площі кімнат розподілено за типовим плануванням і можуть відрізнятися від ваших.");
    } else if (input.layoutMode === "skip") {
      list.push("Кімнати не вказано: розрахунок за загальною площею із середньою складністю приміщень.");
    } else if (Math.abs(scope.area - input.area) >= 0.5) {
      list.push(
        `Розраховано для вказаних кімнат: ${Math.round(scope.area * 10) / 10} м² із ${input.area} м² загальної площі.`,
      );
    }
  }
  return list;
}
