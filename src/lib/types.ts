/** Domain types for the Budvio calculator. UI-independent. */

export type PropertyType = "apartment" | "house" | "room";

export type RegionId =
  | "unspecified"
  | "kyiv"
  | "kyiv-oblast"
  | "lviv"
  | "odesa"
  | "dnipro"
  | "kharkiv"
  | "zaporizhzhia"
  | "vinnytsia"
  | "ivano-frankivsk"
  | "other";

export type Condition = "shell" | "needs-full" | "needs-cosmetic" | "good";

/** cosmetic = refresh finishes; capital = replace finishes and services; full = everything from bare walls. */
export type RepairType = "cosmetic" | "capital" | "full";

export type MaterialLevel = "economy" | "standard" | "premium";

export type RoomKind =
  | "living"
  | "bedroom"
  | "kids"
  | "kitchen"
  /** Kitchen and living room in one space: priced once, with a kitchen zone. */
  | "kitchen-living"
  | "bathroom"
  | "toilet"
  | "hallway"
  | "balcony"
  | "other";

export interface Room {
  id: string;
  kind: RoomKind;
  /** Optional user-given name, e.g. «Кабінет». Falls back to the kind label. */
  name?: string;
  /** Floor area, m². */
  area: number;
}

export type LayoutMode = "typical" | "custom" | "skip";

/** Apartment plan: kitchen and living room combined into one space, or separate. */
export type KitchenLayout = "combined" | "separate";

/** Kinds of work inside a room that the user can switch on or off. */
export type WorkArea = "floor" | "walls" | "ceiling" | "electrical" | "plumbing";

/** Work switched off by the user, per room id. */
export type Exclusions = Record<string, WorkArea[]>;

/** Units used in the detailed estimate. */
export type ItemUnit = "м²" | "м.п." | "шт" | "точка";

/** User edits of one estimate item. Missing fields keep the calculated value. */
export interface ItemOverride {
  quantity?: number;
  /** UAH per unit. */
  materialPrice?: number;
  /** UAH per unit. */
  labourPrice?: number;
}

/** Item edits per room id, then per item key (e.g. "floor:covering"). */
export type ItemOverrides = Record<string, Record<string, ItemOverride>>;

export interface CalculatorInput {
  propertyType: PropertyType;
  region: RegionId;
  /** Total floor area, m². For a single room, the room's area. */
  area: number;
  condition: Condition;
  repairType: RepairType;
  materialLevel: MaterialLevel;
  layoutMode: LayoutMode;
  /** Number of living rooms, used for the typical layout. */
  roomCount: number;
  /** Kitchen and living room combined or separate. Missing = separate (older estimates). */
  kitchenLayout?: KitchenLayout;
  /** For propertyType "room": which room it is. */
  roomKind?: RoomKind;
  rooms: Room[];
  /** Work the user switched off on the result page. Unknown room ids are ignored. */
  exclusions?: Exclusions;
  /** Quantities and prices the user edited in the detailed estimate. */
  itemOverrides?: ItemOverrides;
  /** Savings tips the user chose to include in the plan. */
  savings?: string[];
}

/* ------------------------------------------------------------------ */
/* Engine output                                                       */
/* ------------------------------------------------------------------ */

/**
 * Budget groups shown to the user. Each money unit belongs to exactly one group.
 * "reserve" is never part of the budget: it is shown on top of it.
 */
export type BudgetGroup =
  | "materials"
  | "labour"
  | "demolition"
  | "electrical"
  | "plumbing"
  | "additional";

/**
 * One line of the estimate. The demo engine emits one line per group;
 * a detailed engine can emit many (e.g. «Штукатурення стін, 142 м²»).
 */
export interface LineItem {
  group: BudgetGroup;
  label: string;
  quantity: number;
  unit: "м²" | "%" | "шт";
  /** UAH per unit; for "%" lines, the base the percent applies to. */
  unitPrice: number;
  /** Exact amount, UAH, never rounded. */
  amount: number;
}

export interface GroupTotal {
  group: BudgetGroup;
  /** Rounded for display; group amounts sum exactly to `budget`. */
  amount: number;
  share: number;
}

/** Budget group that receives an item's labour cost. */
export type LabourGroupId = "labour" | "demolition" | "electrical" | "plumbing";

/** One line of the detailed estimate: a concrete work with quantity and unit prices. */
export interface EstimateItem {
  /** Stable within a work, e.g. "floor:covering". */
  key: string;
  label: string;
  unit: ItemUnit;
  quantity: number;
  /** UAH per unit. */
  materialPrice: number;
  /** UAH per unit. */
  labourPrice: number;
  labourGroup: LabourGroupId;
  materialTotal: number;
  labourTotal: number;
  total: number;
  /** True when the user changed any of quantity or prices. */
  edited: boolean;
  /** Calculated values, for "restore" and comparison. */
  calculated: { quantity: number; materialPrice: number; labourPrice: number };
  /** Where each unit price came from: verified catalog, demo model or the user. */
  origin: { material: ItemPriceOrigin; labour: ItemPriceOrigin };
  /** Savings tips applied to this item. */
  appliedTips?: string[];
  /** Material level used for this item when a tip lowered it; missing = the estimate's level. */
  materialLevel?: MaterialLevel;
  /** Demo material price, kept while the item is priced from products. */
  demoMaterialPrice?: number;
}

/** One product behind a material price, as shown in «Звідки ця ціна?». Whole-estimate figures. */
export interface ProductUse {
  brand: string;
  model: string;
  name: string;
  /** Key characteristics, e.g. «Клас стійкості до миття (EN 13300): 2, Ступінь блиску: матова». */
  specs: string;
  /** One pack, e.g. «10 л». */
  pack: string;
  /** UAH per pack. */
  price: number;
  /** Consumption from the data sheet, e.g. «0,12 л/м² на шар». */
  consumption: string;
  /** Whole packs for the whole estimate. */
  packs: number;
  cost: number;
  store: string;
  storeUrl?: string;
  url: string;
  checkedAt: string;
  stale: boolean;
}

/** One material component of an item (e.g. primer of «Шпаклювання й фарбування стін»), priced from products. */
export interface MaterialUse {
  label: string;
  category: string;
  /** UAH per unit of the estimate item. */
  perUnit: number;
  /** Layers, or thickness in mm when basis is "mm". */
  layers: number;
  basis: "layer" | "mm";
  wastePercent: number;
  /** Cost of the whole packs for the whole estimate (median across equivalent products), UAH. */
  groupCost: number;
  aggregate: "single" | "median";
  count: number;
  products: ProductUse[];
}

export interface ItemPriceOrigin {
  kind: "catalog" | "demo" | "user";
  sourceName?: string;
  sourceUrl?: string;
  updatedAt?: string;
  city?: string;
  stale?: boolean;
  level?: MaterialLevel;
  /** single = one source; median = the median of several sources. */
  aggregate?: "single" | "median";
  /** Number of verified records the price is based on. */
  count?: number;
  min?: number;
  max?: number;
  /** Sources behind a catalog price, newest first. */
  sources?: { name: string; url?: string; title: string; amount: number; checkedAt: string; stale: boolean }[];
  /** Material price built from concrete products, per component. */
  materials?: MaterialUse[];
  /** Demo material price because these components have no verified products. */
  missingMaterials?: string[];
  /** Demo material price because products of these components differ in key characteristics. */
  mixedSpecs?: string[];
}

/** How much of the estimate is priced from the verified catalog. */
export interface PriceCoverage {
  /** Price parts (material or labour of an item) taken from the catalog. */
  catalogParts: number;
  /** Price parts still on demo values. */
  demoParts: number;
  /** Price parts typed in by the user. */
  userParts: number;
  /** Catalog parts older than the catalog's maxAgeDays. */
  staleParts: number;
  /** Sources used, newest first. */
  sources: { name: string; url?: string; updatedAt: string }[];
}

export interface WorkCost {
  area: WorkArea;
  included: boolean;
  /** Detailed items; exact UAH. */
  items: EstimateItem[];
  /** Sum of items, exact UAH. */
  itemsTotal: number;
  /** Additional costs for this work (share of itemsTotal), exact UAH. */
  additional: number;
  /** itemsTotal + additional, exact UAH. */
  exactTotal: number;
  /** Rounded; included works of a room sum exactly to the room amount. 0 when excluded. */
  amount: number;
  /** What this work costs when switched on (rounded on its own). Shown for excluded works. */
  fullAmount: number;
}

export interface RoomCost {
  room: Room;
  /** Rounded for display; room amounts sum exactly to `budget`. */
  amount: number;
  /** Share of the budget. */
  share: number;
  /** Works available in this room, in display order. */
  works: WorkCost[];
}

export interface Estimate {
  id: string;
  createdAt: string;
  /** Engine/catalog version that produced this estimate. */
  engineVersion: number;
  input: CalculatorInput;
  /** Area the estimate covers: the rooms' total in custom mode, otherwise the input area. */
  scopeArea: number;
  /** Base works + materials + additional costs, rounded to 1 000 UAH. */
  budget: number;
  low: number;
  high: number;
  /** Recommended contingency on top of the budget. */
  reserve: number;
  reservePercent: number;
  /** budget + reserve */
  totalWithReserve: number;
  perSquareMeter: number;
  groups: GroupTotal[];
  rooms: RoomCost[];
  lines: LineItem[];
  assumptions: string[];
  priceSource: PriceSource;
  /** Present when the estimate has detailed items. */
  priceCoverage?: PriceCoverage;
  /** Price catalog content version used; saved estimates are refreshed when it changes. */
  catalogVersion?: string;
  /** Savings tips relevant to this estimate and their effect. */
  savings?: TipResult[];
  /** Whether the region gets real prices at all, and which cities do (e.g. ["Львів"]). */
  livePrices?: { live: boolean; cities: string[] };
}

export type TipRisk = "low" | "medium" | "high";

/** A savings tip evaluated for one estimate. */
export interface TipResult {
  id: string;
  selected: boolean;
  /** Rooms the tip applies to (names resolved in the UI). */
  roomIds: string[];
  /**
   * "computed": verified prices exist on both sides, saving is real;
   * "no-prices": the tip changes priced items, but prices are demo;
   * "advice": the tip has no measurable effect in the estimate model.
   */
  status: "computed" | "no-prices" | "advice";
  /** Materials that change with the tip, with their characteristics before and after. */
  compare?: { label: string; from: string; to: string }[];
  /** Exact UAH saved, only for "computed" (incl. additional costs). */
  saving?: number;
}

export interface PriceSource {
  id: string;
  label: string;
  isDemo: boolean;
  updatedAt: string;
}
