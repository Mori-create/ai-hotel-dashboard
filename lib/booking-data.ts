import "server-only";
import { db } from "@/lib/db";
import { addDays, stayNights, toIsoDate, todayIn } from "@/lib/dates";
import type { Prisma } from "@/lib/generated/prisma/client";
import type { BookingStatus } from "@/lib/generated/prisma/enums";
import { BOOKING_STATUS } from "@/lib/bookings";

export const BOOKINGS_PAGE_SIZE = 25;

export const BOOKING_VIEWS = {
  upcoming: "Upcoming",
  arrivals: "Arrivals today",
  departures: "Departures today",
  in_house: "In house",
  all: "All",
} as const;
export type BookingView = keyof typeof BOOKING_VIEWS;

type Search = Record<string, string | string[] | undefined>;
const one = (v: string | string[] | undefined) => (typeof v === "string" ? v : undefined);

/** Reads the bookings list filters from the URL, ignoring anything invalid. */
export function parseBookingFilters(sp: Search) {
  const view = one(sp.view);
  const status = one(sp.status);
  const page = Number(one(sp.page));
  return {
    view: (view && view in BOOKING_VIEWS ? view : "upcoming") as BookingView,
    status: (status && status in BOOKING_STATUS ? status : undefined) as BookingStatus | undefined,
    q: one(sp.q)?.trim().slice(0, 100) || undefined,
    page: Number.isInteger(page) && page > 1 ? page : 1,
  };
}
export type BookingFilters = ReturnType<typeof parseBookingFilters>;

function viewWhere(view: BookingView, today: Date): Prisma.BookingWhereInput {
  switch (view) {
    case "arrivals":
      return { checkIn: today, status: { in: ["PENDING", "CONFIRMED", "CHECKED_IN"] } };
    case "departures":
      return { checkOut: today, status: { in: ["CHECKED_IN", "CHECKED_OUT"] } };
    case "in_house":
      return { status: "CHECKED_IN" };
    case "upcoming":
      return { checkIn: { gte: today } };
    case "all":
      return {};
  }
}

/** One page of a hotel's bookings, plus today's front desk counts. */
export async function listBookings(hotel: { id: string; timezone: string }, f: BookingFilters) {
  const today = todayIn(hotel.timezone);
  const where: Prisma.BookingWhereInput = {
    hotelId: hotel.id,
    ...viewWhere(f.view, today),
    ...(f.status && { status: f.status }),
    ...(f.q && {
      OR: [
        { code: { contains: f.q, mode: "insensitive" } },
        { guest: { email: { contains: f.q, mode: "insensitive" } } },
        { guest: { firstName: { contains: f.q, mode: "insensitive" } } },
        { guest: { lastName: { contains: f.q, mode: "insensitive" } } },
      ],
    }),
  };
  const countFor = (view: BookingView) => db.booking.count({ where: { hotelId: hotel.id, ...viewWhere(view, today) } });

  const [rows, total, arrivals, departures, inHouse] = await Promise.all([
    db.booking.findMany({
      where,
      orderBy: f.view === "all" ? [{ checkIn: "desc" }, { createdAt: "desc" }] : [{ checkIn: "asc" }, { createdAt: "asc" }],
      skip: (f.page - 1) * BOOKINGS_PAGE_SIZE,
      take: BOOKINGS_PAGE_SIZE,
      select: {
        id: true, code: true, checkIn: true, checkOut: true, adults: true, children: true, status: true, source: true,
        totalAmount: true, currency: true,
        guest: { select: { firstName: true, lastName: true } },
        ratePlan: { select: { name: true, roomType: { select: { name: true } } } },
        rooms: { select: { room: { select: { number: true } }, active: true } },
      },
    }),
    db.booking.count({ where }),
    countFor("arrivals"),
    countFor("departures"),
    countFor("in_house"),
  ]);

  return {
    today: toIsoDate(today),
    total,
    pages: Math.max(1, Math.ceil(total / BOOKINGS_PAGE_SIZE)),
    counts: { arrivals, departures, in_house: inHouse },
    bookings: rows.map((b) => ({
      ...b,
      totalAmount: Number(b.totalAmount),
      nights: stayNights(b.checkIn, b.checkOut).length,
      roomCount: b.rooms.length,
      roomNumbers: b.rooms.flatMap((r) => (r.room ? [r.room.number] : [])),
    })),
  };
}

/** Everything the booking page shows, or null if it isn't this hotel's booking. */
export async function getBooking(hotel: { id: string; timezone: string }, bookingId: string) {
  const booking = await db.booking.findFirst({
    where: { id: bookingId, hotelId: hotel.id },
    include: {
      guest: true,
      ratePlan: { include: { roomType: { select: { id: true, name: true, maxGuests: true } } } },
      rooms: { orderBy: { id: "asc" }, include: { room: { select: { id: true, number: true, status: true } } } },
      payments: { orderBy: { createdAt: "asc" } },
    },
  });
  if (!booking) return null;

  const [history, rooms, busy] = await Promise.all([
    db.auditLog.findMany({
      where: { entity: "Booking", entityId: booking.id },
      orderBy: { createdAt: "desc" },
      take: 50,
      select: { id: true, action: true, diff: true, createdAt: true, actor: { select: { name: true, email: true } } },
    }),
    db.room.findMany({
      where: { roomTypeId: booking.ratePlan.roomType.id },
      orderBy: [{ floor: "asc" }, { number: "asc" }],
      select: { id: true, number: true, status: true },
    }),
    // Rooms of this type already taken by other stays overlapping these dates.
    db.bookingRoom.findMany({
      where: {
        roomTypeId: booking.ratePlan.roomType.id,
        active: true,
        roomId: { not: null },
        bookingId: { not: booking.id },
        checkIn: { lt: booking.checkOut },
        checkOut: { gt: booking.checkIn },
      },
      select: { roomId: true },
    }),
  ]);
  const taken = new Set(busy.map((b) => b.roomId));
  const assignedHere = new Set(booking.rooms.map((r) => r.roomId));

  return {
    booking,
    today: todayIn(hotel.timezone),
    history,
    /** Rooms that could be assigned: same type, free for the whole stay, not under maintenance. */
    freeRooms: rooms.filter((r) => !taken.has(r.id) && !assignedHere.has(r.id) && r.status !== "MAINTENANCE"),
  };
}

/** Room types and their bookable rate plans, for the new booking form. */
export async function getBookingOptions(hotel: { id: string; timezone: string }) {
  const roomTypes = await db.roomType.findMany({
    where: { hotelId: hotel.id },
    orderBy: { baseRate: "asc" },
    select: {
      id: true, name: true, maxGuests: true, totalUnits: true,
      ratePlans: { where: { active: true }, orderBy: { name: "asc" }, select: { id: true, name: true, refundable: true, mealPlan: true } },
    },
  });
  const today = todayIn(hotel.timezone);
  return {
    roomTypes: roomTypes.filter((rt) => rt.ratePlans.length > 0 && rt.totalUnits > 0),
    today: toIsoDate(today),
    tomorrow: toIsoDate(addDays(today, 1)),
  };
}
