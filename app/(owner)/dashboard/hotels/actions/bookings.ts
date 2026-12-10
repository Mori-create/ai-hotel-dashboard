"use server";

import { randomInt } from "node:crypto";
import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/forms";
import {
  availableActions, canModify, cancellationTerms, checkAvailability, generateBookingCode, holdsRooms, quoteStay,
  STATUS_ACTIONS, type StatusAction,
} from "@/lib/bookings";
import { db } from "@/lib/db";
import { stayNights, toIsoDate, todayIn } from "@/lib/dates";
import { Prisma } from "@/lib/generated/prisma/client";
import { getHotelDeskAccess } from "@/lib/hotel-access";
import { formatMoney } from "@/lib/format";
import { changeStaySchema, newBookingSchema, paymentSchema } from "@/lib/validation/bookings";
import { formValues } from "@/lib/validation/listings";

const NO_ACCESS: ActionState = { error: "You don't have access to this hotel's bookings." };
const NOT_FOUND: ActionState = { error: "Booking not found." };

type Tx = Prisma.TransactionClient;

/** A problem to show the user; thrown inside a transaction to roll it back. */
class BookingError extends Error {
  constructor(message: string, readonly field?: string) {
    super(message);
  }
}
const toState = (e: BookingError): ActionState => (e.field ? { fieldErrors: { [e.field]: [e.message] } } : { error: e.message });

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/** The database's BookingRoom_no_overlap constraint refused a room assignment. */
function isOverlapViolation(e: unknown) {
  if (!(e instanceof Error)) return false;
  const text = `${e.message} ${JSON.stringify(e)}`;
  return text.includes("BookingRoom_no_overlap") || text.includes("23P01");
}

function revalidateBookings(hotelId: string) {
  revalidatePath(`/dashboard/hotels/${hotelId}`, "layout");
  revalidatePath("/dashboard");
}

function rateRows(tx: Tx | typeof db, roomTypeId: string, nights: Date[]) {
  return tx.dailyRate.findMany({
    where: { roomTypeId, date: { in: nights } },
    select: { date: true, price: true, unitsAvailable: true, closed: true, minStay: true },
  });
}

/**
 * Takes `rooms` units off every night. Each update only matches nights that
 * still have enough units (and are open, unless this booking already held
 * them), so two bookings racing for the last room can't both get it.
 */
async function holdNights(tx: Tx, roomTypeId: string, nights: Date[], rooms: number, held: Date[] = []) {
  const heldSet = new Set(held.map(toIsoDate));
  const kept = nights.filter((n) => heldSet.has(toIsoDate(n)));
  const fresh = nights.filter((n) => !heldSet.has(toIsoDate(n)));
  const take = { unitsAvailable: { decrement: rooms } };
  let count = 0;
  if (kept.length > 0) {
    count += (await tx.dailyRate.updateMany({ where: { roomTypeId, date: { in: kept }, unitsAvailable: { gte: rooms } }, data: take })).count;
  }
  if (fresh.length > 0) {
    count += (await tx.dailyRate.updateMany({ where: { roomTypeId, date: { in: fresh }, closed: false, unitsAvailable: { gte: rooms } }, data: take })).count;
  }
  if (count !== nights.length) throw new BookingError("Those dates just sold out. Check the calendar and try again.");
}

function releaseNights(tx: Tx, roomTypeId: string, nights: Date[], rooms: number) {
  return tx.dailyRate.updateMany({ where: { roomTypeId, date: { in: nights } }, data: { unitsAvailable: { increment: rooms } } });
}

function audit(tx: Tx, actorId: string, hotelId: string, bookingId: string, action: string, diff?: Prisma.InputJsonValue) {
  return tx.auditLog.create({ data: { actorId, hotelId, entity: "Booking", entityId: bookingId, action, diff } });
}

// ─── Create ───

export async function createBooking(hotelId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelDeskAccess(hotelId);
  if (!access) return NO_ACCESS;
  const parsed = newBookingSchema.safeParse(formValues(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const b = parsed.data;

  const today = todayIn(access.hotel.timezone);
  if (b.checkIn < today) return { fieldErrors: { checkIn: ["Check-in can't be in the past"] } };

  const plan = await db.ratePlan.findFirst({
    where: { id: b.ratePlanId, active: true, roomType: { hotelId } },
    select: { id: true, name: true, priceModifier: true, roomType: { select: { id: true, name: true, maxGuests: true } } },
  });
  if (!plan) return { fieldErrors: { ratePlanId: ["Choose a room and rate"] } };
  const capacity = plan.roomType.maxGuests * b.rooms;
  if (b.adults + b.children > capacity) {
    return { fieldErrors: { adults: [`${b.rooms} × ${plan.roomType.name} sleeps at most ${capacity}`] } };
  }

  const roomTypeId = plan.roomType.id;
  const nights = stayNights(b.checkIn, b.checkOut);
  const rates = await rateRows(db, roomTypeId, nights);
  const problem = checkAvailability(nights, rates, b.rooms);
  if (problem) return { error: problem };

  const byDate = new Map(rates.map((r) => [toIsoDate(r.date), Number(r.price)]));
  const quote = quoteStay(nights.map((n) => byDate.get(toIsoDate(n))!), Number(plan.priceModifier), b.rooms);
  const nightlyRate = Math.round((quote.perRoom / nights.length) * 100) / 100;

  let bookingId: string | undefined;
  for (let attempt = 0; attempt < 3 && !bookingId; attempt++) {
    try {
      bookingId = await db.$transaction(async (tx) => {
        await holdNights(tx, roomTypeId, nights, b.rooms);
        const guest = await tx.guest.create({
          data: { firstName: b.firstName, lastName: b.lastName, email: b.email, phone: b.phone ?? null, country: b.country ?? null },
          select: { id: true },
        });
        const booking = await tx.booking.create({
          data: {
            code: generateBookingCode(randomInt),
            hotelId, guestId: guest.id, ratePlanId: plan.id,
            checkIn: b.checkIn, checkOut: b.checkOut, adults: b.adults, children: b.children,
            status: b.status, source: b.source, totalAmount: quote.total, currency: access.hotel.currency,
            specialRequests: b.specialRequests ?? null,
            rooms: {
              createMany: {
                data: Array.from({ length: b.rooms }, () => ({ roomTypeId, checkIn: b.checkIn, checkOut: b.checkOut, nightlyRate })),
              },
            },
          },
          select: { id: true, code: true },
        });
        await audit(tx, access.user.id, hotelId, booking.id, "created", {
          code: booking.code, checkIn: toIsoDate(b.checkIn), checkOut: toIsoDate(b.checkOut), rooms: b.rooms, total: quote.total,
        });
        return booking.id;
      });
    } catch (e) {
      if (e instanceof BookingError) return toState(e);
      // A booking code collision: try again with a new code.
      if (isUniqueViolation(e) && attempt < 2) continue;
      throw e;
    }
  }

  revalidateBookings(hotelId);
  redirect(`/dashboard/hotels/${hotelId}/bookings/${bookingId}`);
}

// ─── Change dates, guests, notes ───

function findBooking(hotelId: string, bookingId: string) {
  return db.booking.findFirst({
    where: { id: bookingId, hotelId },
    include: {
      rooms: { select: { id: true, roomId: true, active: true, room: { select: { number: true } } } },
      ratePlan: { select: { refundable: true, cancellationDays: true, priceModifier: true, roomType: { select: { id: true, name: true, maxGuests: true } } } },
    },
  });
}

export async function changeStay(hotelId: string, bookingId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelDeskAccess(hotelId);
  if (!access) return NO_ACCESS;
  const booking = await findBooking(hotelId, bookingId);
  if (!booking) return NOT_FOUND;
  if (!canModify(booking.status)) return { error: "Only pending or confirmed bookings can be changed." };

  const parsed = changeStaySchema.safeParse(formValues(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const s = parsed.data;

  const today = todayIn(access.hotel.timezone);
  const datesChanged = s.checkIn.getTime() !== booking.checkIn.getTime() || s.checkOut.getTime() !== booking.checkOut.getTime();
  if (s.checkIn.getTime() !== booking.checkIn.getTime() && s.checkIn < today) {
    return { fieldErrors: { checkIn: ["Check-in can't be moved into the past"] } };
  }
  const rooms = booking.rooms.length;
  const rt = booking.ratePlan.roomType;
  if (s.adults + s.children > rt.maxGuests * rooms) {
    return { fieldErrors: { adults: [`${rooms} × ${rt.name} sleeps at most ${rt.maxGuests * rooms}`] } };
  }

  const oldNights = stayNights(booking.checkIn, booking.checkOut);
  const newNights = stayNights(s.checkIn, s.checkOut);
  let total = Number(booking.totalAmount);
  let nightlyRate: number | undefined;
  if (datesChanged) {
    const rates = await rateRows(db, rt.id, newNights);
    const problem = checkAvailability(newNights, rates, rooms, oldNights);
    if (problem) return { error: problem };
    const byDate = new Map(rates.map((r) => [toIsoDate(r.date), Number(r.price)]));
    const quote = quoteStay(newNights.map((n) => byDate.get(toIsoDate(n))!), Number(booking.ratePlan.priceModifier), rooms);
    total = quote.total;
    nightlyRate = Math.round((quote.perRoom / newNights.length) * 100) / 100;
  }

  try {
    await db.$transaction(async (tx) => {
      const { count } = await tx.booking.updateMany({
        where: { id: bookingId, status: { in: ["PENDING", "CONFIRMED"] }, updatedAt: booking.updatedAt },
        data: {
          checkIn: s.checkIn, checkOut: s.checkOut, adults: s.adults, children: s.children,
          specialRequests: s.specialRequests ?? null, totalAmount: total,
        },
      });
      if (count === 0) throw new BookingError("Someone else just changed this booking. Reload and try again.");
      if (datesChanged) {
        await releaseNights(tx, rt.id, oldNights, rooms);
        await holdNights(tx, rt.id, newNights, rooms, oldNights);
        await tx.bookingRoom.updateMany({ where: { bookingId }, data: { checkIn: s.checkIn, checkOut: s.checkOut, nightlyRate } });
      }
      await audit(tx, access.user.id, hotelId, bookingId, "updated", {
        ...(datesChanged && {
          from: { checkIn: toIsoDate(booking.checkIn), checkOut: toIsoDate(booking.checkOut), total: Number(booking.totalAmount) },
          to: { checkIn: toIsoDate(s.checkIn), checkOut: toIsoDate(s.checkOut), total },
        }),
        guests: { adults: s.adults, children: s.children },
      });
    });
  } catch (e) {
    if (e instanceof BookingError) return toState(e);
    if (isOverlapViolation(e)) {
      return { error: "An assigned room is booked by another stay on the new dates. Unassign the room first, then change the dates." };
    }
    throw e;
  }

  revalidateBookings(hotelId);
  const money = (n: number) => formatMoney(n, booking.currency);
  return {
    ok: datesChanged && total !== Number(booking.totalAmount)
      ? `Saved. The total changed from ${money(Number(booking.totalAmount))} to ${money(total)}.`
      : "Saved.",
    at: Date.now(),
  };
}

// ─── Status ───

export async function changeBookingStatus(hotelId: string, bookingId: string, action: StatusAction): Promise<ActionState> {
  const access = await getHotelDeskAccess(hotelId);
  if (!access) return NO_ACCESS;
  if (!(action in STATUS_ACTIONS)) return { error: "Unknown action." };
  const booking = await findBooking(hotelId, bookingId);
  if (!booking) return NOT_FOUND;

  const today = todayIn(access.hotel.timezone);
  if (!availableActions(booking, today).includes(action)) {
    return { error: "That isn't possible for this booking right now. Reload to see its current status." };
  }
  const { from, to } = STATUS_ACTIONS[action];
  const activeRooms = booking.rooms.filter((r) => r.active);
  const roomIds = activeRooms.flatMap((r) => (r.roomId ? [r.roomId] : []));
  if (action === "check_in" && roomIds.length < activeRooms.length) {
    return { error: "Assign a room to every room on the booking before checking in." };
  }
  const refund = action === "cancel" && cancellationTerms(booking.ratePlan, booking.checkIn, today).free;

  try {
    await db.$transaction(async (tx) => {
      const { count } = await tx.booking.updateMany({
        where: { id: bookingId, status: { in: from } },
        data: { status: to, ...(action === "cancel" && { cancelledAt: new Date() }) },
      });
      if (count === 0) throw new BookingError("Someone else just changed this booking. Reload and try again.");

      let refunded = 0;
      if (action === "cancel" || action === "no_show") {
        await tx.bookingRoom.updateMany({ where: { bookingId }, data: { active: false } });
        if (activeRooms.length > 0) {
          await releaseNights(tx, booking.ratePlan.roomType.id, stayNights(booking.checkIn, booking.checkOut), activeRooms.length);
        }
        if (refund) refunded = (await tx.payment.updateMany({ where: { bookingId, status: "PAID" }, data: { status: "REFUNDED" } })).count;
      } else if (action === "check_in") {
        await tx.room.updateMany({ where: { id: { in: roomIds } }, data: { status: "OCCUPIED" } });
      } else if (action === "check_out") {
        await tx.room.updateMany({ where: { id: { in: roomIds }, status: "OCCUPIED" }, data: { status: "AVAILABLE" } });
      }
      await audit(tx, access.user.id, hotelId, bookingId, "status_changed", { from: booking.status, to, ...(refunded > 0 && { refundedPayments: refunded }) });
    });
  } catch (e) {
    if (e instanceof BookingError) return toState(e);
    throw e;
  }

  revalidateBookings(hotelId);
  return { ok: `${STATUS_ACTIONS[action].label}: done.`, at: Date.now() };
}

// ─── Room assignment ───

function findBookingRoom(hotelId: string, bookingRoomId: string) {
  return db.bookingRoom.findFirst({
    where: { id: bookingRoomId, booking: { hotelId } },
    select: {
      id: true, roomId: true, roomTypeId: true, active: true, checkIn: true, checkOut: true, bookingId: true,
      booking: { select: { status: true } },
      room: { select: { number: true } },
    },
  });
}

export async function assignRoom(hotelId: string, bookingRoomId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelDeskAccess(hotelId);
  if (!access) return NO_ACCESS;
  const br = await findBookingRoom(hotelId, bookingRoomId);
  if (!br) return NOT_FOUND;
  const status = br.booking.status;
  if (!br.active || !holdsRooms(status) || status === "CHECKED_OUT") return { error: "Rooms can only be assigned to current or upcoming stays." };

  const roomId = String(formData.get("roomId") ?? "");
  const room = await db.room.findFirst({ where: { id: roomId, hotelId, roomTypeId: br.roomTypeId }, select: { id: true, number: true, status: true } });
  if (!room) return { fieldErrors: { roomId: ["Choose a room"] } };
  if (room.status === "MAINTENANCE") return { fieldErrors: { roomId: [`Room ${room.number} is under maintenance`] } };

  try {
    await db.$transaction(async (tx) => {
      await tx.bookingRoom.update({ where: { id: br.id }, data: { roomId: room.id } });
      // Moving a guest who's already in: the old room frees up, the new one is occupied.
      if (status === "CHECKED_IN") {
        if (br.roomId) await tx.room.update({ where: { id: br.roomId }, data: { status: "AVAILABLE" } });
        await tx.room.update({ where: { id: room.id }, data: { status: "OCCUPIED" } });
      }
      await audit(tx, access.user.id, hotelId, br.bookingId, "room_assigned", { room: room.number, ...(br.room && { previous: br.room.number }) });
    });
  } catch (e) {
    if (isOverlapViolation(e)) return { fieldErrors: { roomId: [`Room ${room.number} is already booked for some of these nights`] } };
    throw e;
  }

  revalidateBookings(hotelId);
  return { ok: `Assigned room ${room.number}.`, at: Date.now() };
}

export async function unassignRoom(hotelId: string, bookingRoomId: string): Promise<ActionState> {
  const access = await getHotelDeskAccess(hotelId);
  if (!access) return NO_ACCESS;
  const br = await findBookingRoom(hotelId, bookingRoomId);
  if (!br || !br.room) return NOT_FOUND;
  if (!canModify(br.booking.status)) return { error: "Only rooms on pending or confirmed bookings can be unassigned." };

  await db.$transaction(async (tx) => {
    await tx.bookingRoom.update({ where: { id: br.id }, data: { roomId: null } });
    await audit(tx, access.user.id, hotelId, br.bookingId, "room_unassigned", { room: br.room!.number });
  });
  revalidateBookings(hotelId);
  return { ok: `Unassigned room ${br.room.number}.`, at: Date.now() };
}

// ─── Payments ───

export async function recordPayment(hotelId: string, bookingId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelDeskAccess(hotelId);
  if (!access) return NO_ACCESS;
  const booking = await db.booking.findFirst({ where: { id: bookingId, hotelId }, select: { id: true, currency: true } });
  if (!booking) return NOT_FOUND;
  const parsed = paymentSchema.safeParse(formValues(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const { amount, method } = parsed.data;

  await db.$transaction(async (tx) => {
    await tx.payment.create({ data: { bookingId, amount, method, currency: booking.currency, status: "PAID", paidAt: new Date() } });
    await audit(tx, access.user.id, hotelId, bookingId, "payment_recorded", { amount, method });
  });
  revalidateBookings(hotelId);
  return { ok: `Recorded ${formatMoney(amount, booking.currency)}.`, at: Date.now() };
}
