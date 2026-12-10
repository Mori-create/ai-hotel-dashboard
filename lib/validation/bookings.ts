import { z } from "zod";
import { daysBetween, parseIsoDate } from "@/lib/dates";

const blankToUndefined = (v: unknown) => (typeof v === "string" && v.trim() === "" ? undefined : v);
const optionalText = (max: number) => z.preprocess(blankToUndefined, z.string().trim().max(max).optional());
const int = (min: number, max: number, label: string) =>
  z.coerce.number({ error: `Enter ${label.toLowerCase()}` }).int(`${label} must be a whole number`).min(min, `${label} must be at least ${min}`).max(max, `${label} must be at most ${max}`);
const isoDate = (label: string) =>
  z.string({ error: `Enter ${label.toLowerCase()}` }).refine((v) => parseIsoDate(v) !== null, `${label} must be a valid date`).transform((v) => parseIsoDate(v)!);

export const MAX_STAY_NIGHTS = 60;
export const MAX_ROOMS_PER_BOOKING = 10;

const stayFields = z.object({
  checkIn: isoDate("Check-in"),
  checkOut: isoDate("Check-out"),
  adults: int(1, 50, "Adults"),
  children: int(0, 50, "Children"),
  specialRequests: optionalText(1000),
});

const stayRules = <T extends { checkIn: Date; checkOut: Date }>(s: z.ZodType<T>) =>
  s
    .refine((b) => b.checkOut > b.checkIn, { message: "Check-out must be after check-in", path: ["checkOut"] })
    .refine((b) => daysBetween(b.checkIn, b.checkOut) <= MAX_STAY_NIGHTS, {
      message: `Stays can be at most ${MAX_STAY_NIGHTS} nights`,
      path: ["checkOut"],
    });

export const newBookingSchema = stayRules(
  stayFields.extend({
    ratePlanId: z.string({ error: "Choose a room and rate" }).min(1, "Choose a room and rate"),
    rooms: int(1, MAX_ROOMS_PER_BOOKING, "Rooms"),
    firstName: z.string().trim().min(1, "Enter the guest's first name").max(80),
    lastName: z.string().trim().min(1, "Enter the guest's last name").max(80),
    email: z.string().trim().toLowerCase().email("Enter a valid email address").max(200),
    phone: optionalText(40),
    country: z.preprocess(
      blankToUndefined,
      z.string().trim().toUpperCase().regex(/^[A-Z]{2}$/, "Use the 2-letter country code, e.g. AU").optional(),
    ),
    source: z.enum(["DIRECT", "OTA", "WALK_IN"], { error: "Choose where the booking came from" }),
    status: z.enum(["PENDING", "CONFIRMED"], { error: "Choose a status" }),
  }),
);
export type NewBookingInput = z.infer<typeof newBookingSchema>;

export const changeStaySchema = stayRules(stayFields);
export type ChangeStayInput = z.infer<typeof changeStaySchema>;

export const PAYMENT_METHODS = {
  CARD: "Card",
  CASH: "Cash",
  BANK_TRANSFER: "Bank transfer",
  OTA_COLLECT: "Collected by OTA",
} as const;

export const paymentSchema = z.object({
  amount: z.coerce
    .number({ error: "Enter the amount" })
    .positive("Amount must be more than 0")
    .max(99_999_999, "Amount is too large")
    .refine((n) => Math.abs(n * 100 - Math.round(n * 100)) < 1e-6, "Amount can have at most 2 decimals"),
  method: z.enum(["CARD", "CASH", "BANK_TRANSFER", "OTA_COLLECT"], { error: "Choose a payment method" }),
});
