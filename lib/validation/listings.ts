import { z } from "zod";
import { parseIsoDate } from "@/lib/dates";

// Form fields arrive as strings; empty optional fields are "".
const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalText = (max: number) => z.preprocess(blankToUndefined, z.string().trim().max(max).optional());
const optionalInt = (min: number, max: number, label: string) =>
  z.preprocess(
    blankToUndefined,
    z.coerce.number({ error: `${label} must be a number` }).int(`${label} must be a whole number`).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`).optional(),
  );
const requiredInt = (min: number, max: number, label: string) =>
  z.coerce.number({ error: `Enter ${label.toLowerCase()}` }).int(`${label} must be a whole number`).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`);
const money = (label: string) =>
  z.coerce
    .number({ error: `Enter ${label.toLowerCase()}` })
    .min(0, `${label} can't be negative`)
    .max(99_999_999, `${label} is too large`)
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, `${label} can have at most 2 decimals`);
/** Checkbox: present ("on") when ticked, missing otherwise. */
const checkbox = z.preprocess((v) => v === "on" || v === "true", z.boolean());
const time = (label: string) => z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/, `${label} must be a time like 15:00`);
const isoDate = (label: string) =>
  z.string().refine((v) => parseIsoDate(v) !== null, `${label} must be a valid date`).transform((v) => parseIsoDate(v)!);

const isTimeZone = (tz: string) => {
  try {
    new Intl.DateTimeFormat("en-US", { timeZone: tz });
    return true;
  } catch {
    return false;
  }
};

export const CURRENCIES = ["USD", "EUR", "GBP", "AUD", "NZD", "CAD", "JPY", "SGD", "IDR", "THB"] as const;

export const hotelSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(100),
    description: optionalText(4000),
    starRating: optionalInt(1, 5, "Star rating"),
    address: z.string().trim().min(3, "Enter the street address").max(200),
    city: z.string().trim().min(2, "Enter the city").max(100),
    country: z
      .string()
      .trim()
      .toUpperCase()
      .regex(/^[A-Z]{2}$/, "Use the 2-letter country code, e.g. AU"),
    latitude: z.preprocess(blankToUndefined, z.coerce.number({ error: "Latitude must be a number" }).min(-90).max(90).optional()),
    longitude: z.preprocess(blankToUndefined, z.coerce.number({ error: "Longitude must be a number" }).min(-180).max(180).optional()),
    timezone: z.string().refine(isTimeZone, "Choose a time zone"),
    currency: z.enum(CURRENCIES, { error: "Choose a currency" }),
    checkInTime: time("Check-in"),
    checkOutTime: time("Check-out"),
    amenityIds: z.array(z.string()).max(100).default([]),
  })
  .refine((h) => (h.latitude === undefined) === (h.longitude === undefined), {
    message: "Enter both latitude and longitude, or neither",
    path: ["longitude"],
  });
export type HotelInput = z.infer<typeof hotelSchema>;

const roomTypeFields = z.object({
  name: z.string().trim().min(2, "Name must be at least 2 characters").max(80),
  description: optionalText(2000),
  maxGuests: requiredInt(1, 20, "Max guests"),
  bedConfig: z.string().trim().min(1, "Describe the beds, e.g. 1 King").max(80),
  sizeSqm: optionalInt(1, 2000, "Size"),
  baseRate: money("Base rate"),
  minRate: money("Minimum rate"),
  maxRate: money("Maximum rate"),
  amenityIds: z.array(z.string()).max(100).default([]),
});

const rateBounds = <T extends { baseRate: number; minRate: number; maxRate: number }>(s: z.ZodType<T>) =>
  s
    .refine((r) => r.minRate <= r.baseRate, { message: "Must be at or below the base rate", path: ["minRate"] })
    .refine((r) => r.baseRate <= r.maxRate, { message: "Must be at or above the base rate", path: ["maxRate"] });

export const roomTypeSchema = rateBounds(roomTypeFields);
/** Creating a room type can also add its physical rooms. */
export const newRoomTypeSchema = rateBounds(roomTypeFields.extend({ roomNumbers: optionalText(1000) }));
export type RoomTypeInput = z.infer<typeof roomTypeSchema>;

export const MEAL_PLANS = {
  ROOM_ONLY: "Room only",
  BREAKFAST: "Breakfast included",
  HALF_BOARD: "Half board",
  FULL_BOARD: "Full board",
} as const;

export const ratePlanSchema = z
  .object({
    name: z.string().trim().min(2, "Name must be at least 2 characters").max(60),
    description: optionalText(500),
    refundable: checkbox,
    cancellationDays: optionalInt(0, 365, "Free cancellation days"),
    mealPlan: z.enum(["ROOM_ONLY", "BREAKFAST", "HALF_BOARD", "FULL_BOARD"], { error: "Choose a meal plan" }),
    adjustmentPercent: z.coerce
      .number({ error: "Enter a percentage, e.g. -10 or 0" })
      .min(-90, "Can't be below -90%")
      .max(200, "Can't be above +200%"),
    active: checkbox,
  })
  .refine((p) => p.refundable || p.cancellationDays === undefined, {
    message: "Non-refundable rates have no free cancellation; leave this empty",
    path: ["cancellationDays"],
  });
export type RatePlanInput = z.infer<typeof ratePlanSchema>;

export const MAX_CALENDAR_RANGE_DAYS = 366;

export const calendarUpdateSchema = z
  .object({
    roomTypeIds: z.array(z.string()).min(1, "Choose at least one room type"),
    from: isoDate("Start date"),
    to: isoDate("End date"),
    weekdays: z.array(z.coerce.number().int().min(0).max(6)).min(1, "Choose at least one day of the week"),
    price: z.preprocess(blankToUndefined, money("Price").optional()),
    minStay: optionalInt(1, 30, "Minimum stay"),
    availability: z.enum(["keep", "open", "close"]),
  })
  .refine((c) => c.to >= c.from, { message: "End date must be on or after the start date", path: ["to"] })
  .refine((c) => (c.to.getTime() - c.from.getTime()) / 86_400_000 < MAX_CALENDAR_RANGE_DAYS, {
    message: `Choose at most ${MAX_CALENDAR_RANGE_DAYS} days at a time`,
    path: ["to"],
  })
  .refine((c) => c.price !== undefined || c.minStay !== undefined || c.availability !== "keep", {
    message: "Nothing to change: set a price, a minimum stay, or open/close the dates",
    path: ["price"],
  });
export type CalendarUpdateInput = z.infer<typeof calendarUpdateSchema>;

export const photoAltSchema = z.object({ alt: optionalText(200) });

/** Turns FormData into a plain object; `arrays` lists fields that can repeat (checkboxes). */
export function formValues(formData: FormData, arrays: string[] = []) {
  const values: Record<string, unknown> = {};
  for (const key of arrays) values[key] = [];
  for (const [key, value] of formData.entries()) {
    if (key.startsWith("$ACTION")) continue;
    if (arrays.includes(key)) (values[key] as unknown[]).push(value);
    else values[key] = value;
  }
  return values;
}
