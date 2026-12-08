import type { CalculatorInput } from "./types";
import { PROPERTY_TYPES, ROOM_KINDS, labelOf } from "./options";

const uah = new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 0 });
const nbsp = " ";

/** 1 234 000 ₴ */
export const formatUAH = (n: number) => `${uah.format(n)}${nbsp}₴`;

/** 1,2 млн ₴ / 850 тис. ₴ */
export function formatUAHShort(n: number): string {
  if (n >= 1_000_000) {
    return `${new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 2 }).format(n / 1_000_000)}${nbsp}млн${nbsp}₴`;
  }
  return `${uah.format(Math.round(n / 1000))}${nbsp}тис.${nbsp}₴`;
}

export const formatArea = (n: number) =>
  `${new Intl.NumberFormat("uk-UA", { maximumFractionDigits: 1 }).format(n)}${nbsp}м²`;

export const formatPercent = (share: number) => {
  const p = share * 100;
  return p > 0 && p < 1 ? "<1%" : `${Math.round(p)}%`;
};

export const formatDate = (iso: string) =>
  new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long", year: "numeric" }).format(new Date(iso));

export const formatDateTime = (iso: string) =>
  new Intl.DateTimeFormat("uk-UA", { day: "numeric", month: "long", hour: "2-digit", minute: "2-digit" }).format(
    new Date(iso),
  );

/** «Квартира, 54 м²» / «Кухня, 9 м²» */
export function estimateTitle(input: CalculatorInput): string {
  const name =
    input.propertyType === "room" && input.roomKind
      ? labelOf(ROOM_KINDS, input.roomKind)
      : labelOf(PROPERTY_TYPES, input.propertyType);
  return `${name}, ${formatArea(input.area)}`;
}
