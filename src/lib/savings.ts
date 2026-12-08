/**
 * «Розумна економія»: a fixed base of practical tips, filtered to the estimate,
 * with effects on estimate items.
 *
 * Honesty rules:
 * - A tip is shown only if it fits the rooms, works and parameters of the estimate.
 * - A saving is computed only when every price involved is verified (catalog)
 *   or typed in by the user. On demo prices the tip is shown without a sum.
 * - Tips without a measurable effect in the model are shown as advice, without a sum.
 */
import { ITEM_BY_KEY, findMaterialPriceAtLevel, findPrice, type PriceBook } from "./price-catalog";
import { materialsAtLevel, priceMaterials } from "./materials";
import type {
  CalculatorInput,
  Condition,
  EstimateItem,
  MaterialLevel,
  PropertyType,
  RepairType,
  Room,
  RoomKind,
  TipResult,
  TipRisk,
  WorkArea,
} from "./types";

type Effect =
  | { type: "remove"; items: string[] }
  | { type: "scale"; items: { key: string; factor: number }[] }
  | { type: "levelDown"; items: string[]; from: MaterialLevel[]; to: MaterialLevel }
  | { type: "replacePart"; from: string; to: string; share: number }
  | { type: "dropRoom" };

export interface SavingsTip {
  id: string;
  /** Short name of the tip. */
  title: string;
  /** What to change. */
  change: string;
  /** Why it saves money. */
  why: string;
  /** Possible downsides. */
  downsides: string;
  risk: TipRisk;
  /** Room kinds the tip is about. Omit for the whole property. */
  rooms?: RoomKind[];
  /** At least one of these items must be in the room (and switched on). */
  needItems?: string[];
  repairTypes?: RepairType[];
  conditions?: Condition[];
  levels?: MaterialLevel[];
  propertyTypes?: PropertyType[];
  /** Effect on estimate items. Omit for advice without a measurable effect. */
  effect?: Effect;
}

const DRY: RoomKind[] = ["living", "bedroom", "kids", "hallway", "other"];
const QUIET_DRY: RoomKind[] = ["living", "bedroom", "kids", "other"];
/** Rooms with a kitchen: a kitchen-living room is one room with both zones, so each tip appears once for it. */
const KITCHENS: RoomKind[] = ["kitchen", "kitchen-living"];

/** The tip base. Order = display priority among tips of the same kind. */
export const SAVINGS_TIPS: SavingsTip[] = [
  {
    id: "bath-tile-wet-zone",
    title: "Плитка у ванній — лише в мокрій зоні",
    change: "Облицювати плиткою стіни біля ванни чи душу на висоту до 2 м, а решту стін пофарбувати вологостійкою фарбою.",
    why: "Плитка й робота з нею — одна з найдорожчих позицій ванної. Половину площі можна закрити фарбою, яка коштує в рази менше.",
    downsides: "Фарба гірше витримує удари й часте миття. Виглядає менш «готельно». Потрібна добра витяжка.",
    risk: "medium",
    rooms: ["bathroom"],
    needItems: ["walls:tiles"],
    effect: { type: "replacePart", from: "walls:tiles", to: "walls:paint", share: 0.5 },
  },
  {
    id: "toilet-tile-partial",
    title: "У туалеті — плитка лише за унітазом",
    change: "Плитка на підлозі та на стіні за унітазом, інші стіни — вологостійка фарба.",
    why: "У туалеті мало мокрих зон, тож більшість плитки там суто декоративна.",
    downsides: "Інший вигляд, ніж повністю обкладене приміщення. Фарбу частіше доведеться оновлювати.",
    risk: "low",
    rooms: ["toilet"],
    needItems: ["walls:tiles"],
    effect: { type: "replacePart", from: "walls:tiles", to: "walls:paint", share: 0.6 },
  },
  {
    id: "tile-standard-level",
    title: "Плитка стандартного класу",
    change: "Обрати плитку збалансованого класу й поширеного формату (наприклад, 30×60) замість преміальної чи великоформатної.",
    why: "Сама плитка дешевша, а поширені формати простіше й швидше класти.",
    downsides: "Менший вибір рідкісних фактур і кольорів.",
    risk: "low",
    rooms: ["bathroom", "toilet", ...KITCHENS],
    needItems: ["walls:tiles", "floor:tile", "walls:backsplash"],
    levels: ["premium"],
    effect: { type: "levelDown", items: ["walls:tiles", "floor:tile", "walls:backsplash"], from: ["premium"], to: "standard" },
  },
  {
    id: "floor-covering-level",
    title: "Підлога в спальнях — збалансованого класу",
    change: "У спальнях і дитячій покласти покриття збалансованого класу замість преміального. У коридорі та на кухні лишити зносостійке.",
    why: "У спальнях підлога зношується найменше, тож переплата за преміальний клас там окупається найгірше.",
    downsides: "Трохи менша зносостійкість і вибір декорів.",
    risk: "low",
    rooms: ["bedroom", "kids"],
    needItems: ["floor:covering"],
    levels: ["premium"],
    effect: { type: "levelDown", items: ["floor:covering"], from: ["premium"], to: "standard" },
  },
  {
    id: "wall-paint-level",
    title: "Простіша фарба в житлових кімнатах",
    change: "Миючу преміальну фарбу лишити для коридору й кухні, а в спальнях і вітальні взяти економну якісну фарбу.",
    why: "Стіни в кімнатах рідко миють, тож дорога зносостійка фарба там переважно зайва.",
    downsides: "Сліди складніше відмити. Може знадобитися на один шар більше.",
    risk: "low",
    rooms: QUIET_DRY,
    needItems: ["walls:paint"],
    levels: ["standard", "premium"],
    effect: { type: "levelDown", items: ["walls:paint"], from: ["standard", "premium"], to: "economy" },
  },
  {
    id: "ceiling-paint-economy",
    title: "Економна фарба для стелі",
    change: "Для стелі взяти просту білу матову фарбу економ-класу.",
    why: "Стелю не торкаються й не миють, тож зносостійкість там не потрібна.",
    downsides: "Біла економна фарба може слабше перекривати — іноді потрібен ще шар.",
    risk: "low",
    needItems: ["ceiling:paint"],
    levels: ["standard", "premium"],
    effect: { type: "levelDown", items: ["ceiling:paint"], from: ["standard", "premium"], to: "economy" },
  },
  {
    id: "skirting-simple",
    title: "Простий плінтус",
    change: "Взяти пластиковий чи МДФ плінтус з кабель-каналом замість дизайнерського або дерев'яного.",
    why: "Плінтус займає багато погонних метрів, тож різниця в ціні помітна. До того ж у кабель-канал можна сховати дроти.",
    downsides: "Менш виразний вигляд. Дешевий пластик може жовтіти з часом.",
    risk: "low",
    rooms: [...DRY, "kitchen-living"],
    needItems: ["floor:skirting"],
    levels: ["standard", "premium"],
    effect: { type: "levelDown", items: ["floor:skirting"], from: ["standard", "premium"], to: "economy" },
  },
  {
    id: "fixtures-mid-range",
    title: "Сантехніка середнього класу",
    change: "Обрати змішувачі й прилади середнього класу з гарантією та сервісом в Україні замість преміальних.",
    why: "Ціна преміальної сантехніки часто складається з дизайну й бренду, а не надійності.",
    downsides: "Менший вибір дизайнерських моделей.",
    risk: "low",
    rooms: ["bathroom", "toilet", ...KITCHENS],
    needItems: ["plumbing:fixtures"],
    levels: ["premium"],
    effect: { type: "levelDown", items: ["plumbing:fixtures"], from: ["premium"], to: "standard" },
  },
  {
    id: "ceiling-no-full-putty",
    title: "Без повного шпаклювання рівної стелі",
    change: "Якщо стеля рівна (перевірте довгим правилом), обійтися ґрунтуванням і локальним шпаклюванням швів перед фарбуванням.",
    why: "Повне шпаклювання — це кілька шарів і шліфування. На рівній плиті перекриття воно часто зайве.",
    downsides: "Під бічним світлом можуть проступати дрібні нерівності.",
    risk: "medium",
    conditions: ["shell", "good"],
    needItems: ["ceiling:putty"],
    effect: { type: "scale", items: [{ key: "ceiling:putty", factor: 0.3 }] },
  },
  {
    id: "screed-only-where-needed",
    title: "Стяжка лише там, де основа нерівна",
    change: "Перевірити старі підлоги рівнем. Де перепад до 3 мм на 2 м — не робити нову стяжку, а вирівняти окремі місця.",
    why: "Стяжка — це матеріал, робота й час на висихання. Якщо основа рівна, вона нічого не додає.",
    downsides: "Якщо основа насправді погана, покриття може «грати» чи скрипіти. Без перевірки рівнем не варто.",
    risk: "medium",
    rooms: DRY,
    conditions: ["needs-full", "needs-cosmetic", "good"],
    needItems: ["floor:screed"],
    effect: { type: "remove", items: ["floor:screed"] },
  },
  {
    id: "keep-good-plaster",
    title: "Не збивати міцну стару штукатурку",
    change: "Простукати стіни: якщо штукатурка тримається й не гуде — лишити її та підправити місцями.",
    why: "Повне збивання й нове штукатурення — брудна, довга й дорога робота.",
    downsides: "Залишаються старі нерівності. Під плитку стіни все одно мають бути рівними.",
    risk: "medium",
    rooms: DRY,
    conditions: ["needs-full", "needs-cosmetic"],
    needItems: ["walls:plaster"],
    effect: {
      type: "scale",
      items: [
        { key: "walls:plaster", factor: 0.4 },
        { key: "walls:demolition", factor: 0.3 },
      ],
    },
  },
  {
    id: "diy-demolition",
    title: "Демонтаж власними силами",
    change: "Самостійно зняти шпалери, старий плінтус, ламінат чи лінолеум у житлових кімнатах.",
    why: "Це проста робота, за яку бригади беруть окрему плату.",
    downsides: "Пил, сміття й вивіз — на вас. Не чіпайте електрику, сантехніку та стіни, які можуть бути несучими.",
    risk: "medium",
    rooms: DRY,
    needItems: ["floor:demolition", "walls:demolition", "ceiling:demolition"],
    effect: { type: "remove", items: ["floor:demolition", "walls:demolition", "ceiling:demolition"] },
  },
  {
    id: "plan-sockets",
    title: "Розетки — за планом меблів",
    change: "Спершу намалювати розстановку меблів і техніки, а потім розставити розетки рівно під неї.",
    why: "Без плану розеток часто ставлять «про запас» у непотрібних місцях — це зайві точки й кабель.",
    downsides: "Якщо пізніше переставите меблі, нову розетку додати складніше й дорожче.",
    risk: "low",
    needItems: ["electrical:points"],
    effect: { type: "scale", items: [{ key: "electrical:points", factor: 0.85 }] },
  },
  {
    id: "balcony-later",
    title: "Балкон — пізніше або простіше",
    change: "Відкласти ремонт балкона або обмежитися фарбуванням і простою підлогою.",
    why: "Балкон рідко впливає на комфорт щодня, а відкласти його можна без шкоди для решти ремонту.",
    downsides: "Повернутися до нього пізніше — окремі пил і клопоти.",
    risk: "low",
    rooms: ["balcony"],
    effect: { type: "dropRoom" },
  },
  {
    id: "buy-rough-materials",
    title: "Чорнові матеріали — за списком майстра",
    change: "Попросити майстра список чорнових матеріалів (суміші, ґрунт, профілі) і купити самостійно в будівельному магазині або базі.",
    why: "Так видно реальні ціни й не доводиться переплачувати націнку посередника.",
    downsides: "Доставка й підйом — на вас. Якщо чогось забракне, роботи стоятимуть.",
    risk: "low",
    repairTypes: ["capital", "full"],
  },
  {
    id: "compare-estimates",
    title: "Три кошториси від різних бригад",
    change: "Попросити детальні кошториси щонайменше у трьох бригад і порівняти їх позиції з цим розрахунком.",
    why: "Ціни на одну й ту саму роботу можуть суттєво відрізнятися. Детальний кошторис показує, за що саме ви платите.",
    downsides: "Займає час. Найдешевший кошторис — не завжди найкращий.",
    risk: "low",
  },
  {
    id: "one-team-adjacent",
    title: "Суміжні роботи — одній бригаді",
    change: "Доручити стяжку, плитку й сантехнічні підключення одній бригаді, а не трьом окремим майстрам.",
    why: "Менше виїздів і простоїв між етапами. Легше домовитися про пакетну ціну й зрозуміло, хто відповідає за результат.",
    downsides: "Залежність від однієї бригади. Важливо перевірити відгуки й попередні роботи.",
    risk: "low",
    rooms: ["bathroom", ...KITCHENS, "toilet"],
    repairTypes: ["capital", "full"],
  },
  {
    id: "phased-repair",
    title: "Поетапний ремонт",
    change: "Спершу зробити кухню, санвузол і електрику, а житлові кімнати — косметично пізніше.",
    why: "Найважливіше й найбрудніше робиться одразу, а витрати на кімнати розтягуються в часі.",
    downsides: "Довше жити в ремонті. Двічі пил і перестановка меблів.",
    risk: "medium",
    rooms: QUIET_DRY,
    repairTypes: ["capital", "full"],
    propertyTypes: ["apartment", "house"],
  },
  {
    id: "off-season",
    title: "Купувати оздоблення заздалегідь і на акціях",
    change: "Обрати плитку, підлогу й сантехніку на початку ремонту та стежити за знижками до моменту укладання.",
    why: "Оздоблювальні матеріали регулярно бувають на акціях, а завчасний вибір рятує від дорогих покупок поспіхом.",
    downsides: "Потрібне місце для зберігання. Ризик, що партія плитки закінчиться — беріть із запасом 10% одразу.",
    risk: "low",
    repairTypes: ["capital", "full"],
  },
  {
    id: "keep-plumbing-places",
    title: "Не переносити сантехніку без потреби",
    change: "Залишити ванну, унітаз і мийку на старих місцях, якщо планування влаштовує.",
    why: "Перенесення стояків і каналізації — це довгі труби, ухили, підняття підлоги та ризики протікань.",
    downsides: "Менше свободи в плануванні санвузла чи кухні.",
    risk: "low",
    rooms: ["bathroom", "toilet", ...KITCHENS],
    needItems: ["plumbing:pipes"],
    conditions: ["needs-full", "needs-cosmetic", "good"],
  },
];

/** What not to cut. Shown filtered to the estimate. */
export interface DoNotSave {
  id: string;
  title: string;
  why: string;
  /** Show only when one of these is in the estimate. Omit = always. */
  whenItems?: string[];
  whenRooms?: RoomKind[];
}

export const DO_NOT_SAVE: DoNotSave[] = [
  {
    id: "electric",
    title: "Електрика: кабель, автомати, ПЗВ",
    why: "Мідний кабель правильного перерізу, автомати й пристрій захисного відключення бережуть від пожежі та ураження струмом. Переробка після оздоблення — це штроби й нова фарба.",
    whenItems: ["electrical:cable", "electrical:points"],
  },
  {
    id: "waterproofing",
    title: "Гідроізоляція в мокрих зонах",
    why: "Одне протікання до сусідів знизу коштує дорожче за гідроізоляцію всієї ванної.",
    whenRooms: ["bathroom", "toilet", ...KITCHENS],
  },
  {
    id: "pipes",
    title: "Труби й фітинги",
    why: "Вони ховаються в стіні чи підлозі на десятиліття. Дешевий фітинг, що протік, — це розбита плитка.",
    whenItems: ["plumbing:pipes"],
  },
  {
    id: "base",
    title: "Основа під плитку й підлогу",
    why: "Кривий чи слабкий шар під оздобленням не виправити потім без демонтажу всього, що зверху.",
    whenItems: ["floor:screed", "walls:plaster", "floor:tile", "walls:tiles"],
  },
  {
    id: "ventilation",
    title: "Витяжка у ванній і на кухні",
    why: "Без доброго провітрювання з'являються цвіль і запах, а фарба та шви псуються швидше.",
    whenRooms: ["bathroom", "toilet", ...KITCHENS],
  },
  {
    id: "hidden-work",
    title: "Майстри на прихованих роботах",
    why: "Електрику, сантехніку й гідроізоляцію після закриття не видно. Перевіряйте досвід бригади, фотографуйте все до закриття.",
  },
  {
    id: "reserve",
    title: "Резерв на непередбачене",
    why: "Під час ремонту майже завжди щось з'являється. Без резерву економія закінчується зупинкою робіт.",
  },
];

/* ------------------------------------------------------------------ */
/* Evaluation                                                          */
/* ------------------------------------------------------------------ */

type RoomItems = Record<WorkArea, EstimateItem[]>;

interface Ctx {
  input: CalculatorInput;
  rooms: Room[];
  items: RoomItems[];
  isOff: (roomId: string, area: WorkArea) => boolean;
  book: PriceBook;
  now: Date;
  additionalPercent: number;
  /** Re-prices product-based materials after quantities or levels change (whole packs). */
  reprice?: (items: RoomItems[]) => void;
}

const areaOf = (key: string) => key.split(":")[0] as WorkArea;
const itemIn = (ri: RoomItems, key: string) => ri[areaOf(key)]?.find((it) => it.key === key);
const verified = (o: { kind: string }) => o.kind === "catalog" || o.kind === "user";
/** Both price parts that exist are verified (catalog or the user's own). */
const pricedForReal = (it: EstimateItem) =>
  verified(it.origin.labour) && (!ITEM_BY_KEY[it.key]?.material || verified(it.origin.material));

function retotal(it: EstimateItem): void {
  it.materialTotal = it.quantity * it.materialPrice;
  it.labourTotal = it.quantity * it.labourPrice;
  it.total = it.materialTotal + it.labourTotal;
}
const mark = (it: EstimateItem, id: string) => (it.appliedTips = [...(it.appliedTips ?? []), id]);

/** Rooms where the tip fits, by kind, parameters and present items. */
function fitsParams(tip: SavingsTip, input: CalculatorInput): boolean {
  if (tip.repairTypes && !tip.repairTypes.includes(input.repairType)) return false;
  if (tip.conditions && !tip.conditions.includes(input.condition)) return false;
  if (tip.levels && !tip.levels.includes(input.materialLevel)) return false;
  if (tip.propertyTypes && !tip.propertyTypes.includes(input.propertyType)) return false;
  return true;
}

function matchingRooms(tip: SavingsTip, ctx: Ctx): number[] {
  const out: number[] = [];
  ctx.rooms.forEach((room, i) => {
    if (tip.rooms && !tip.rooms.includes(room.kind)) return;
    if (tip.needItems) {
      const has = tip.needItems.some((k) => {
        const it = itemIn(ctx.items[i], k);
        return it && it.quantity > 0 && !ctx.isOff(room.id, areaOf(k));
      });
      if (!has) return;
    }
    if (tip.effect?.type === "dropRoom" && WORK_AREAS.every((a) => ctx.isOff(room.id, a))) return;
    out.push(i);
  });
  return out;
}
const WORK_AREAS: WorkArea[] = ["floor", "walls", "ceiling", "electrical", "plumbing"];

/** A planned change to one item, checked for verified prices. */
type Change = {
  roomIndex: number;
  apply: () => void;
  computable: boolean;
  /** Materials whose characteristics change (never presented as equivalent). */
  compare?: { label: string; from: string; to: string }[];
};

function plan(tip: SavingsTip, roomIndexes: number[], ctx: Ctx): Change[] {
  const e = tip.effect;
  if (!e) return [];
  const changes: Change[] = [];
  for (const i of roomIndexes) {
    const ri = ctx.items[i];
    const room = ctx.rooms[i];
    const live = (key: string) => {
      const it = itemIn(ri, key);
      // The user's own edits win: such items are left as typed.
      return it && it.quantity > 0 && !it.edited && !ctx.isOff(room.id, areaOf(key)) ? it : undefined;
    };
    switch (e.type) {
      case "remove":
        for (const k of e.items) {
          const it = live(k);
          if (it) changes.push({ roomIndex: i, computable: pricedForReal(it), apply: () => ((it.quantity = 0), retotal(it), mark(it, tip.id)) });
        }
        break;
      case "scale":
        for (const { key, factor } of e.items) {
          const it = live(key);
          if (it) {
            changes.push({
              roomIndex: i,
              computable: pricedForReal(it),
              apply: () => ((it.quantity = Math.round(it.quantity * factor * 10) / 10), retotal(it), mark(it, tip.id)),
            });
          }
        }
        break;
      case "dropRoom":
        for (const a of WORK_AREAS) {
          if (ctx.isOff(room.id, a)) continue;
          for (const it of ri[a] ?? []) {
            if (it.quantity > 0 && !it.edited) {
              changes.push({ roomIndex: i, computable: pricedForReal(it), apply: () => ((it.quantity = 0), retotal(it), mark(it, tip.id)) });
            }
          }
        }
        break;
      case "levelDown":
        for (const k of e.items) {
          const it = live(k);
          if (!it || !e.from.includes(ctx.input.materialLevel)) continue;
          const current = it.origin.material;
          if (current.materials) {
            // Priced from products: the cheaper class must be fully covered by products of that level.
            const alt = materialsAtLevel(ctx.book, ctx.input, k, it.unit, e.to, ctx.now, true);
            const computable =
              current.kind === "catalog" && (it.materialLevel ?? ctx.input.materialLevel) === ctx.input.materialLevel && !!alt;
            // Only materials whose key characteristics change are listed (same specs = a cheaper equivalent).
            const compare = (alt ?? [])
              .map((a) => ({
                label: a.label,
                from: current.materials!.find((m) => m.label === a.label)?.products[0]?.specs ?? "",
                to: a.specs,
              }))
              .filter((c) => c.from !== c.to);
            changes.push({
              roomIndex: i,
              computable,
              compare,
              apply: () => {
                it.materialLevel = e.to;
                mark(it, tip.id);
              },
            });
            continue;
          }
          // Like for like: the current price must be the catalog price for this exact level.
          const alt = findMaterialPriceAtLevel(ctx.book, k, ctx.input.region, e.to, ctx.now);
          const computable =
            current.kind === "catalog" && current.level === ctx.input.materialLevel && !!alt && alt.value < it.materialPrice;
          changes.push({
            roomIndex: i,
            computable,
            apply: () => {
              if (!alt) return;
              it.materialPrice = alt.value;
              it.origin = { ...it.origin, material: alt.origin };
              retotal(it);
              mark(it, tip.id);
            },
          });
        }
        break;
      case "replacePart": {
        const from = live(e.from);
        if (!from) break;
        const existingTarget = ri[areaOf(e.from)].find((x) => x.key === e.to);
        if (existingTarget?.edited) break;
        const def = ITEM_BY_KEY[e.to];
        const mat = def?.material ? findPrice(ctx.book, e.to, "materialPrice", ctx.input.region, ctx.input.materialLevel, ctx.now) : null;
        const lab = findPrice(ctx.book, e.to, "labourPrice", ctx.input.region, ctx.input.materialLevel, ctx.now);
        // Materials may also come from products (priced by reprice after the change).
        const fromProducts = def?.material && !mat ? !!materialsAtLevel(ctx.book, ctx.input, e.to, def.unit, ctx.input.materialLevel, ctx.now, false) : false;
        const computable = pricedForReal(from) && !!lab && (!def?.material || !!mat || fromProducts);
        changes.push({
          roomIndex: i,
          computable,
          apply: () => {
            if (!lab || !def) return;
            const moved = Math.round(from.quantity * e.share * 10) / 10;
            from.quantity = Math.round((from.quantity - moved) * 10) / 10;
            retotal(from);
            mark(from, tip.id);
            const list = ri[areaOf(e.from)];
            const existing = list.find((x) => x.key === e.to);
            const target: EstimateItem = existing ?? {
              key: e.to,
              label: `${def.label} (замість частини плитки)`,
              unit: def.unit,
              quantity: 0,
              materialPrice: mat?.value ?? 0,
              labourPrice: lab.value,
              labourGroup: "labour",
              materialTotal: 0,
              labourTotal: 0,
              total: 0,
              edited: false,
              calculated: { quantity: 0, materialPrice: mat?.value ?? 0, labourPrice: lab.value },
              origin: { material: mat?.origin ?? (fromProducts ? { kind: "demo" } : lab.origin), labour: lab.origin },
            };
            target.quantity = Math.round((target.quantity + moved) * 10) / 10;
            retotal(target);
            mark(target, tip.id);
            if (!existing) list.push(target);
          },
        });
        break;
      }
    }
  }
  return changes;
}

/** What a tip would save, measured on a copy of the items (prices re-computed, whole packs). */
function measureOnCopy(tip: SavingsTip, idx: number[], ctx: Ctx, before: number): number {
  const copy = ctx.items.map((ri) => Object.fromEntries(WORK_AREAS.map((a) => [a, (ri[a] ?? []).map((it) => ({ ...it }))])) as RoomItems);
  for (const c of plan(tip, idx, { ...ctx, items: copy })) c.apply();
  ctx.reprice?.(copy);
  return before - exactOf(copy, ctx.additionalPercent);
}

/** Distinct material changes of a tip, by component. */
function compareOf(changes: Change[]): { compare?: TipResult["compare"] } {
  const map = new Map<string, NonNullable<TipResult["compare"]>[number]>();
  for (const c of changes) for (const x of c.compare ?? []) if (!map.has(x.label)) map.set(x.label, x);
  return map.size ? { compare: [...map.values()] } : {};
}

const exactOf = (items: RoomItems[], pct: number) =>
  items.reduce((s, ri) => s + WORK_AREAS.reduce((w, a) => w + (ri[a] ?? []).reduce((x, it) => x + it.total, 0), 0), 0) * (1 + pct);

/**
 * Evaluates every tip for the estimate and applies the selected, computable ones
 * to `items` in place. Returns relevant tips only.
 */
export function evaluateSavings(
  input: CalculatorInput,
  rooms: Room[],
  items: RoomItems[],
  isOff: (roomId: string, area: WorkArea) => boolean,
  book: PriceBook,
  now: Date,
  additionalPercent: number,
): TipResult[] {
  const ctx: Ctx = {
    input,
    rooms,
    items,
    isOff,
    book,
    now,
    additionalPercent,
    reprice: (its) => priceMaterials(input, rooms, its, isOff, book, now),
  };
  const selected = new Set(input.savings ?? []);
  const results: TipResult[] = [];

  for (const tip of SAVINGS_TIPS) {
    if (!fitsParams(tip, input)) continue;
    const idx = matchingRooms(tip, ctx);
    const roomScoped = Boolean(tip.rooms || tip.needItems || tip.effect);
    if (roomScoped && idx.length === 0) continue;

    if (!tip.effect) {
      results.push({ id: tip.id, selected: selected.has(tip.id), roomIds: idx.map((i) => rooms[i].id), status: "advice" });
      continue;
    }
    const changes = plan(tip, idx, ctx);
    if (!changes.length) continue;
    const computable = changes.every((c) => c.computable);
    let saving: number | undefined;
    if (computable) {
      const before = exactOf(items, additionalPercent);
      // A cheaper class of products must really be cheaper for this estimate (whole packs included).
      const productLevel = changes.some((c) => c.compare !== undefined);
      const worthIt = !productLevel || measureOnCopy(tip, idx, ctx, before) > 0;
      if (selected.has(tip.id) && worthIt) {
        for (const c of changes) c.apply();
        ctx.reprice?.(items);
        saving = before - exactOf(items, additionalPercent);
      } else {
        // Measure on a copy, so unselected tips still show what they would save.
        saving = measureOnCopy(tip, idx, ctx, before);
      }
    }
    results.push({
      id: tip.id,
      selected: selected.has(tip.id),
      roomIds: [...new Set(changes.map((c) => rooms[c.roomIndex].id))],
      status: computable ? "computed" : "no-prices",
      ...(saving !== undefined ? { saving: Math.max(0, saving) } : {}),
      ...compareOf(changes),
    });
  }
  return results;
}

/** Do-not-save notes relevant to the estimate. */
export function relevantDoNotSave(rooms: Room[], itemKeys: Set<string>): DoNotSave[] {
  return DO_NOT_SAVE.filter((d) => {
    if (d.whenRooms && !rooms.some((r) => d.whenRooms!.includes(r.kind))) return false;
    if (d.whenItems && !d.whenItems.some((k) => itemKeys.has(k))) return false;
    return true;
  });
}

export const TIP_BY_ID: Record<string, SavingsTip> = Object.fromEntries(SAVINGS_TIPS.map((t) => [t.id, t]));
