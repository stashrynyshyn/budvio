/** Zod schemas for each calculator step and for a full input. Messages are shown to the user. */
import { z } from "zod";
import type { CalculatorInput, Condition, PropertyType, RepairType } from "./types";

/** Any failure on a choice field (missing, empty, unknown value) reads as "choose X". */
const choose = (what: string) => ({ errorMap: () => ({ message: `Оберіть ${what}` }) });

export const ROOM_AREA_MIN = 1;
export const ROOM_AREA_MAX = 200;

export const AREA_LIMITS: Record<PropertyType, { min: number; max: number }> = {
  apartment: { min: 10, max: 1000 },
  house: { min: 20, max: 1000 },
  room: { min: 2, max: 200 },
};

const PROPERTY = ["apartment", "house", "room"] as const;
const REGION = [
  "unspecified", "kyiv", "kyiv-oblast", "lviv", "odesa", "dnipro", "kharkiv",
  "zaporizhzhia", "vinnytsia", "ivano-frankivsk", "other",
] as const;
const CONDITION = ["shell", "needs-full", "needs-cosmetic", "good"] as const;
const REPAIR = ["cosmetic", "capital", "full"] as const;
const MATERIAL = ["economy", "standard", "premium"] as const;
const ROOM_KIND = ["living", "bedroom", "kids", "kitchen", "kitchen-living", "bathroom", "toilet", "hallway", "balcony", "other"] as const;
const KITCHEN_LAYOUT = ["combined", "separate"] as const;

export const step1Schema = z.object({
  propertyType: z.enum(PROPERTY, choose("тип житла")),
  region: z.enum(REGION, choose("регіон")),
});

export const areaSchema = (propertyType: PropertyType = "apartment") => {
  const { min, max } = AREA_LIMITS[propertyType];
  return z
    .number({ required_error: "Вкажіть площу", invalid_type_error: "Вкажіть площу числом, наприклад 54" })
    .min(min, `Площа має бути не менше ${min} м²`)
    .max(max, `Площа має бути не більше ${max} м²`);
};

export const step2Schema = (propertyType: PropertyType = "apartment") =>
  z.object({
    area: areaSchema(propertyType),
    condition: z.enum(CONDITION, choose("стан житла")),
  });

/** Cosmetic repair is impossible on bare walls: there is nothing to refresh. */
export function isRepairAllowed(repair: RepairType, condition: Condition | undefined): boolean {
  return !(repair === "cosmetic" && condition === "shell");
}

export const step3Schema = (condition?: Condition) =>
  z
    .object({
      repairType: z.enum(REPAIR, choose("тип ремонту")),
      materialLevel: z.enum(MATERIAL, choose("рівень матеріалів")),
    })
    .superRefine((v, ctx) => {
      if (!isRepairAllowed(v.repairType, condition)) {
        ctx.addIssue({
          code: "custom",
          path: ["repairType"],
          message: "Для житла без ремонту косметичного ремонту замало. Оберіть капітальний або ремонт із нуля.",
        });
      }
    });

export const roomSchema = z.object({
  id: z.string(),
  kind: z.enum(ROOM_KIND),
  name: z.string().max(40, "Назва — до 40 символів").optional(),
  area: z
    .number({ required_error: "Вкажіть площу кімнати", invalid_type_error: "Вкажіть площу кімнати числом" })
    .min(ROOM_AREA_MIN, `Не менше ${ROOM_AREA_MIN} м²`)
    .max(ROOM_AREA_MAX, `Не більше ${ROOM_AREA_MAX} м²`),
});

export const step4Schema = z
  .object({
    layoutMode: z.enum(["typical", "custom", "skip"]),
    roomCount: z.number().int().min(1).max(4),
    kitchenLayout: z.enum(KITCHEN_LAYOUT),
    rooms: z.array(roomSchema).max(30, "Не більше 30 приміщень"),
  })
  .superRefine((v, ctx) => {
    if (v.layoutMode === "custom" && v.rooms.length === 0) {
      ctx.addIssue({ code: "custom", path: ["rooms"], message: "Додайте хоча б одне приміщення або оберіть інший варіант" });
    }
  });

export const singleRoomSchema = z.object({
  roomKind: z.enum(ROOM_KIND, choose("приміщення")),
});

/** Full input, as stored and as passed to the engine. */
export const inputSchema = z.object({
  propertyType: z.enum(PROPERTY),
  region: z.enum(REGION),
  area: z.number().finite().positive(),
  condition: z.enum(CONDITION),
  repairType: z.enum(REPAIR),
  materialLevel: z.enum(MATERIAL),
  layoutMode: z.enum(["typical", "custom", "skip"]),
  roomCount: z.number().int().min(1).max(4),
  kitchenLayout: z.enum(KITCHEN_LAYOUT).optional(),
  roomKind: z.enum(ROOM_KIND).optional(),
  rooms: z.array(roomSchema),
  exclusions: z
    .record(z.string(), z.array(z.enum(["floor", "walls", "ceiling", "electrical", "plumbing"])))
    .optional(),
  itemOverrides: z
    .record(
      z.string(),
      z.record(
        z.string(),
        z.object({
          quantity: z.number().finite().min(0).max(10_000).optional(),
          materialPrice: z.number().finite().min(0).max(1_000_000).optional(),
          labourPrice: z.number().finite().min(0).max(1_000_000).optional(),
        }),
      ),
    )
    .optional(),
  /** Selected savings tips (ids). Unknown ids are ignored by the engine. */
  savings: z.array(z.string().min(1).max(64)).max(40).optional(),
});

/** Returns human-readable problems; empty array means the input is valid. */
export function validateInput(input: CalculatorInput): string[] {
  const parsed = inputSchema.safeParse(input);
  if (!parsed.success) return parsed.error.issues.map((i) => `${i.path.join(".")}: ${i.message}`);
  const issues: string[] = [];
  const { min, max } = AREA_LIMITS[input.propertyType];
  if (input.area < min || input.area > max) issues.push(`Площа поза межами ${min}–${max} м²`);
  if (!isRepairAllowed(input.repairType, input.condition)) issues.push("Косметичний ремонт неможливий для житла без ремонту");
  if (input.propertyType === "room" && !input.roomKind) issues.push("Не вказано приміщення");
  if (input.propertyType !== "room" && input.layoutMode === "custom" && input.rooms.length === 0) {
    issues.push("Немає приміщень");
  }
  return issues;
}

export type Step1Values = z.infer<typeof step1Schema>;
export type Step2Values = z.infer<ReturnType<typeof step2Schema>>;
export type Step3Values = z.infer<ReturnType<typeof step3Schema>>;
export type Step4Values = z.infer<typeof step4Schema>;
export type SingleRoomValues = z.infer<typeof singleRoomSchema>;
