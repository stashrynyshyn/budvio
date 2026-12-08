/** User-facing labels and hints for every choice in the calculator. */
import type {
  BudgetGroup,
  Condition,
  KitchenLayout,
  MaterialLevel,
  PropertyType,
  RegionId,
  RepairType,
  Room,
  RoomKind,
  WorkArea,
} from "./types";

export interface Option<T extends string> {
  value: T;
  label: string;
  hint: string;
}

export const PROPERTY_TYPES: Option<PropertyType>[] = [
  { value: "apartment", label: "Квартира", hint: "Уся квартира: кімнати, кухня, санвузол, коридор" },
  { value: "house", label: "Приватний будинок", hint: "Будинок або таунхаус, усі приміщення" },
  { value: "room", label: "Одна кімната", hint: "Тільки одне приміщення: кухня, ванна чи спальня" },
];

export const REGIONS: { value: RegionId; label: string }[] = [
  { value: "unspecified", label: "Не вказувати" },
  { value: "kyiv", label: "Київ" },
  { value: "kyiv-oblast", label: "Київська область" },
  { value: "lviv", label: "Львів і область" },
  { value: "odesa", label: "Одеса і область" },
  { value: "dnipro", label: "Дніпро і область" },
  { value: "kharkiv", label: "Харків і область" },
  { value: "zaporizhzhia", label: "Запоріжжя і область" },
  { value: "vinnytsia", label: "Вінниця і область" },
  { value: "ivano-frankivsk", label: "Івано-Франківськ і область" },
  { value: "other", label: "Інший регіон" },
];

export const CONDITIONS: Option<Condition>[] = [
  { value: "shell", label: "Без ремонту", hint: "Голі стіни після будівельників, оздоблення немає" },
  { value: "needs-full", label: "Старий ремонт", hint: "Треба знімати старе й міняти проводку чи труби" },
  { value: "needs-cosmetic", label: "Потребує оновлення", hint: "Стіни й комунікації в порядку, оздоблення застаріло" },
  { value: "good", label: "Добрий стан", hint: "Достатньо освіжити окремі поверхні" },
];

export const REPAIR_TYPES: Option<RepairType>[] = [
  {
    value: "cosmetic",
    label: "Косметичний",
    hint: "Фарбування, шпалери, нова підлога. Стіни й комунікації не чіпаємо.",
  },
  {
    value: "capital",
    label: "Капітальний",
    hint: "Знімаємо старе, вирівнюємо стіни, міняємо проводку й труби.",
  },
  {
    value: "full",
    label: "Ремонт із нуля",
    hint: "Усе від голих стін: стяжка, штукатурка, усі комунікації й оздоблення.",
  },
];

export const MATERIAL_LEVELS: Option<MaterialLevel>[] = [
  { value: "economy", label: "Економні", hint: "Надійні базові матеріали без переплати за бренд" },
  { value: "standard", label: "Збалансовані", hint: "Добра якість за розумні гроші. Обирають найчастіше" },
  { value: "premium", label: "Преміальні", hint: "Дизайнерські, довговічні, з вищими вимогами до монтажу" },
];

export const ROOM_KINDS: { value: RoomKind; label: string }[] = [
  { value: "living", label: "Вітальня" },
  { value: "bedroom", label: "Спальня" },
  { value: "kids", label: "Дитяча" },
  { value: "kitchen", label: "Кухня" },
  { value: "kitchen-living", label: "Кухня-вітальня" },
  { value: "bathroom", label: "Ванна кімната" },
  { value: "toilet", label: "Туалет" },
  { value: "hallway", label: "Коридор" },
  { value: "balcony", label: "Балкон" },
  { value: "other", label: "Інше приміщення" },
];

/** Room kinds offered when the whole job is one room. */
export const SINGLE_ROOM_KINDS: RoomKind[] = ["kitchen", "kitchen-living", "bathroom", "bedroom", "living", "kids", "hallway"];

export const KITCHEN_LAYOUTS: Option<KitchenLayout>[] = [
  {
    value: "combined",
    label: "Кухня-вітальня",
    hint: "Об'єднаний простір. Рахуємо одним приміщенням: підлога, стеля й стіни — без дублювання.",
  },
  { value: "separate", label: "Кухня та вітальня окремо", hint: "Дві окремі кімнати з власними стінами й дверима." },
];

export const GROUP_LABELS: Record<BudgetGroup, { label: string; hint: string }> = {
  materials: { label: "Матеріали", hint: "Суміші, плитка, підлога, фарба, кабель, труби" },
  labour: { label: "Робота майстрів", hint: "Вирівнювання стін, стяжка, плитка, фарбування, стелі" },
  demolition: { label: "Демонтаж", hint: "Зняття старого оздоблення та сантехніки" },
  electrical: { label: "Електрика", hint: "Проводка, розетки, вимикачі, щиток" },
  plumbing: { label: "Сантехніка", hint: "Труби, підключення, встановлення приладів" },
  additional: { label: "Додаткові витрати", hint: "Вивіз сміття, доставка й підйом матеріалів, витратні матеріали" },
};

/** Plain-language description of the works in each group. Shown only when the group is in the estimate. */
export const GROUP_WORKS: Record<BudgetGroup, string> = {
  materials: "Чорнові й оздоблювальні матеріали для всіх робіт нижче",
  labour: "Підготовка й вирівнювання стін, стяжка підлоги, укладання плитки й підлоги, фарбування, стелі",
  demolition: "Зняття старих покриттів, плитки й сантехніки",
  electrical: "Заміна чи прокладання проводки, нові розетки, вимикачі та світильники",
  plumbing: "Розведення труб, встановлення ванни, унітазу, раковини й змішувачів",
  additional: "Вивіз будівельного сміття, доставка й підйом матеріалів, витратні матеріали",
};

/** Things the model does not price. Every item here is genuinely absent from the calculation. */
export const NOT_INCLUDED = [
  "Меблі та кухонний гарнітур",
  "Побутова техніка",
  "Міжкімнатні та вхідні двері, вікна",
  "Дизайн-проєкт і технічний нагляд",
  "Опалення, вентиляція, кондиціонування, тепла підлога",
  "Перепланування та його погодження",
];

export function labelOf<T extends string>(list: { value: T; label: string }[], value: T): string {
  return list.find((o) => o.value === value)?.label ?? value;
}

export const roomName = (room: Room) => room.name?.trim() || labelOf(ROOM_KINDS, room.kind);

/** Works inside a room, in plain words. */
export const WORK_LABELS: Record<WorkArea, { label: string; hint: string }> = {
  floor: { label: "Підлога", hint: "Стяжка, покриття, плінтуси" },
  walls: { label: "Стіни", hint: "Вирівнювання, фарбування, шпалери чи плитка" },
  ceiling: { label: "Стеля", hint: "Шпаклювання й фарбування" },
  electrical: { label: "Електрика", hint: "Проводка, розетки, вимикачі, світильники" },
  plumbing: { label: "Сантехніка", hint: "Труби, ванна чи душ, унітаз, раковина, змішувачі" },
};
