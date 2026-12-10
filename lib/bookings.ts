// Pure booking rules (no DB), so they can be unit tested.
import { daysBetween, toIsoDate } from "@/lib/dates";
import type { BookingSource, BookingStatus } from "@/lib/generated/prisma/enums";

export const BOOKING_STATUS: Record<BookingStatus, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  PENDING: { label: "Pending", variant: "outline" },
  CONFIRMED: { label: "Confirmed", variant: "secondary" },
  CHECKED_IN: { label: "Checked in", variant: "default" },
  CHECKED_OUT: { label: "Checked out", variant: "outline" },
  CANCELLED: { label: "Cancelled", variant: "destructive" },
  NO_SHOW: { label: "No-show", variant: "destructive" },
};

export const BOOKING_SOURCE: Record<BookingSource, string> = {
  DIRECT: "Direct",
  OTA: "Online travel agency",
  WALK_IN: "Walk-in",
};

/** Cancelled and no-show bookings don't hold rooms. */
export function holdsRooms(status: BookingStatus) {
  return status !== "CANCELLED" && status !== "NO_SHOW";
}

/** Dates, guests and notes can change until the guest arrives. */
export function canModify(status: BookingStatus) {
  return status === "PENDING" || status === "CONFIRMED";
}

export type StatusAction = "confirm" | "check_in" | "check_out" | "cancel" | "no_show";

export const STATUS_ACTIONS: Record<StatusAction, { label: string; from: BookingStatus[]; to: BookingStatus }> = {
  confirm: { label: "Confirm", from: ["PENDING"], to: "CONFIRMED" },
  check_in: { label: "Check in", from: ["CONFIRMED"], to: "CHECKED_IN" },
  check_out: { label: "Check out", from: ["CHECKED_IN"], to: "CHECKED_OUT" },
  cancel: { label: "Cancel booking", from: ["PENDING", "CONFIRMED"], to: "CANCELLED" },
  no_show: { label: "Mark no-show", from: ["PENDING", "CONFIRMED"], to: "NO_SHOW" },
};

/**
 * Status changes allowed right now. `today` is the hotel's local date. Guests
 * can check in from the arrival date until the night before checkout; a
 * no-show can only be marked once the arrival date has come.
 */
export function availableActions(b: { status: BookingStatus; checkIn: Date; checkOut: Date }, today: Date): StatusAction[] {
  return (Object.keys(STATUS_ACTIONS) as StatusAction[]).filter((action) => {
    if (!STATUS_ACTIONS[action].from.includes(b.status)) return false;
    if (action === "check_in") return b.checkIn <= today && today < b.checkOut;
    if (action === "no_show") return b.checkIn <= today;
    return true;
  });
}

/** Why an action isn't offered, for actions that depend on the date. */
export function actionBlockedReason(action: StatusAction, b: { checkIn: Date; checkOut: Date }, today: Date) {
  if (action === "check_in" && today < b.checkIn) return `Check-in opens on the arrival date, ${toIsoDate(b.checkIn)}.`;
  if (action === "check_in" && today >= b.checkOut) return "The stay has already ended.";
  if (action === "no_show" && today < b.checkIn) return "A no-show can only be marked from the arrival date.";
  return null;
}

const round2 = (n: number) => Math.round(n * 100) / 100;

/**
 * Price of a stay: each night's calendar price adjusted by the rate plan,
 * rounded to cents, times the number of rooms.
 */
export function quoteStay(nightPrices: number[], priceModifier: number, rooms: number) {
  const nightly = nightPrices.map((p) => round2(p * priceModifier));
  const perRoom = round2(nightly.reduce((a, b) => a + b, 0));
  return { nightly, perRoom, total: round2(perRoom * rooms) };
}

export type NightRate = { date: Date; unitsAvailable: number; closed: boolean; minStay: number };

/**
 * Checks that `rooms` rooms can be sold for every night. `held` are nights this
 * booking already holds (when changing dates): their units are counted as
 * free, and a stop-sell added later doesn't take them away. Returns a message
 * for the first problem found, or null.
 */
export function checkAvailability(nights: Date[], rates: NightRate[], rooms: number, held: Date[] = []) {
  const byDate = new Map(rates.map((r) => [toIsoDate(r.date), r]));
  const heldSet = new Set(held.map(toIsoDate));
  const list = (dates: Date[]) => dates.map(toIsoDate).join(", ");

  const missing = nights.filter((n) => !byDate.has(toIsoDate(n)));
  if (missing.length > 0) return `No rates are published for ${list(missing)}.`;

  const closed = nights.filter((n) => byDate.get(toIsoDate(n))!.closed && !heldSet.has(toIsoDate(n)));
  if (closed.length > 0) return `Closed for sale on ${list(closed)}.`;

  const full = nights.filter((n) => {
    const iso = toIsoDate(n);
    return byDate.get(iso)!.unitsAvailable + (heldSet.has(iso) ? rooms : 0) < rooms;
  });
  if (full.length > 0) return `Not enough rooms left on ${list(full)}.`;

  const minStay = byDate.get(toIsoDate(nights[0]))!.minStay;
  if (nights.length < minStay) return `Stays arriving ${toIsoDate(nights[0])} need at least ${minStay} nights.`;
  return null;
}

/**
 * Whether cancelling now is free under the rate plan: refundable plans allow
 * it up to `cancellationDays` days before check-in.
 */
export function cancellationTerms(plan: { refundable: boolean; cancellationDays: number | null }, checkIn: Date, today: Date) {
  if (!plan.refundable) return { free: false, label: "Non-refundable" };
  if (plan.cancellationDays === null) return { free: false, label: "Refundable, but no free cancellation" };
  const free = daysBetween(today, checkIn) >= plan.cancellationDays;
  return {
    free,
    label: plan.cancellationDays === 0
      ? "Free cancellation until arrival"
      : `Free cancellation until ${plan.cancellationDays} day${plan.cancellationDays === 1 ? "" : "s"} before arrival`,
  };
}

const CODE_CHARS = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789";

/** A human-friendly booking code like "HB-7K3M9Q" (no 0/O or 1/I). `randomInt(n)` returns 0..n-1. */
export function generateBookingCode(randomInt: (n: number) => number) {
  let code = "HB-";
  for (let i = 0; i < 6; i++) code += CODE_CHARS[randomInt(CODE_CHARS.length)];
  return code;
}

/** Amount paid so far, from a booking's payments. */
export function amountPaid(payments: { amount: number; status: string }[]) {
  return round2(payments.filter((p) => p.status === "PAID").reduce((a, p) => a + p.amount, 0));
}
