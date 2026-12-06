"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/forms";
import { db } from "@/lib/db";
import { addDays, utcToday } from "@/lib/dates";
import { Prisma } from "@/lib/generated/prisma/client";
import { getHotelEditAccess } from "@/lib/hotel-access";
import { parseRoomNumbers, percentToModifier } from "@/lib/listings";
import { formValues, newRoomTypeSchema, ratePlanSchema, roomTypeSchema, type RoomTypeInput } from "@/lib/validation/listings";

const NO_ACCESS: ActionState = { error: "You don't have permission to change this hotel." };
/** Nightly rates are published this far ahead for a new room type. */
const RATE_HORIZON_DAYS = 365;

type Tx = Prisma.TransactionClient;

function revalidateHotel(hotelId: string) {
  revalidatePath(`/dashboard/hotels/${hotelId}`, "layout");
  revalidatePath("/dashboard");
}

/** Only room-category amenities can be attached to a room type. */
async function roomAmenityIds(ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db.amenity.findMany({ where: { id: { in: ids }, category: "room" }, select: { id: true } });
  return rows.map((r) => r.id);
}

function roomTypeData(r: RoomTypeInput) {
  return {
    name: r.name,
    description: r.description ?? null,
    maxGuests: r.maxGuests,
    bedConfig: r.bedConfig,
    sizeSqm: r.sizeSqm ?? null,
    baseRate: r.baseRate,
    minRate: r.minRate,
    maxRate: r.maxRate,
  };
}

/** The room type, if it belongs to this hotel (ids come from the client). */
function findRoomType(hotelId: string, roomTypeId: string) {
  return db.roomType.findFirst({ where: { id: roomTypeId, hotelId }, select: { id: true, name: true } });
}

const isUniqueViolation = (e: unknown) => e instanceof Prisma.PrismaClientKnownRequestError && e.code === "P2002";

/**
 * Adds physical rooms to a room type and makes them sellable: totalUnits goes
 * up, and so do units available on every published night from today.
 */
async function addRoomsTx(tx: Tx, hotelId: string, roomTypeId: string, numbers: string[]) {
  const taken = await tx.room.findMany({ where: { hotelId, number: { in: numbers } }, select: { number: true } });
  if (taken.length > 0) return { error: `Room ${taken.map((r) => r.number).join(", ")} already exists in this hotel.` };

  await tx.room.createMany({ data: numbers.map((number) => ({ hotelId, roomTypeId, number, floor: guessFloor(number) })) });
  await tx.roomType.update({ where: { id: roomTypeId }, data: { totalUnits: { increment: numbers.length } } });
  await tx.dailyRate.updateMany({
    where: { roomTypeId, date: { gte: utcToday() } },
    data: { unitsAvailable: { increment: numbers.length } },
  });
  return null;
}

/** "305" → 3, "1204" → 12; null when the number doesn't say. */
function guessFloor(number: string) {
  return /^\d{3,4}$/.test(number) ? Number(number.slice(0, -2)) : null;
}

export async function createRoomType(hotelId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  const parsed = newRoomTypeSchema.safeParse(formValues(formData, ["amenityIds"]));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  let numbers: string[] = [];
  if (parsed.data.roomNumbers) {
    const rooms = parseRoomNumbers(parsed.data.roomNumbers);
    if ("error" in rooms) return { fieldErrors: { roomNumbers: [rooms.error] } };
    numbers = rooms.numbers;
  }
  const amenityIds = await roomAmenityIds(parsed.data.amenityIds);
  const today = utcToday();

  let roomTypeId: string;
  try {
    const result = await db.$transaction(async (tx) => {
      const rt = await tx.roomType.create({
        data: {
          ...roomTypeData(parsed.data),
          hotelId,
          totalUnits: 0,
          amenities: { create: amenityIds.map((amenityId) => ({ amenityId })) },
          // Every room type needs at least one rate plan to be bookable.
          ratePlans: { create: { name: "Standard rate", refundable: true, cancellationDays: 2 } },
          dailyRates: {
            createMany: {
              data: Array.from({ length: RATE_HORIZON_DAYS }, (_, i) => ({
                date: addDays(today, i),
                price: parsed.data.baseRate,
                unitsAvailable: 0,
              })),
            },
          },
        },
        select: { id: true },
      });
      if (numbers.length > 0) {
        const failed = await addRoomsTx(tx, hotelId, rt.id, numbers);
        if (failed) throw new RoomsError(failed.error);
      }
      await tx.auditLog.create({ data: { actorId: access.user.id, hotelId, entity: "RoomType", entityId: rt.id, action: "created" } });
      return rt;
    }, { timeout: 20_000 });
    roomTypeId = result.id;
  } catch (e) {
    if (e instanceof RoomsError) return { fieldErrors: { roomNumbers: [e.message] } };
    if (isUniqueViolation(e)) return { fieldErrors: { name: ["This hotel already has a room type with that name."] } };
    throw e;
  }

  revalidateHotel(hotelId);
  redirect(`/dashboard/hotels/${hotelId}/rooms/${roomTypeId}`);
}

class RoomsError extends Error {}

export async function updateRoomType(hotelId: string, roomTypeId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  if (!(await findRoomType(hotelId, roomTypeId))) return { error: "Room type not found." };
  const parsed = roomTypeSchema.safeParse(formValues(formData, ["amenityIds"]));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const amenityIds = await roomAmenityIds(parsed.data.amenityIds);
  try {
    await db.$transaction([
      db.roomType.update({ where: { id: roomTypeId }, data: roomTypeData(parsed.data) }),
      db.roomTypeAmenity.deleteMany({ where: { roomTypeId } }),
      db.roomTypeAmenity.createMany({ data: amenityIds.map((amenityId) => ({ roomTypeId, amenityId })) }),
      db.auditLog.create({ data: { actorId: access.user.id, hotelId, entity: "RoomType", entityId: roomTypeId, action: "updated" } }),
    ]);
  } catch (e) {
    if (isUniqueViolation(e)) return { fieldErrors: { name: ["This hotel already has a room type with that name."] } };
    throw e;
  }

  revalidateHotel(hotelId);
  return { ok: "Saved.", at: Date.now() };
}

export async function deleteRoomType(hotelId: string, roomTypeId: string): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  const rt = await findRoomType(hotelId, roomTypeId);
  if (!rt) return { error: "Room type not found." };
  if ((await db.bookingRoom.count({ where: { roomTypeId } })) > 0) {
    return { error: "This room type has bookings, so it can't be deleted." };
  }

  await db.$transaction([
    db.roomType.delete({ where: { id: roomTypeId } }),
    db.auditLog.create({ data: { actorId: access.user.id, hotelId, entity: "RoomType", entityId: roomTypeId, action: "deleted", diff: { name: rt.name } } }),
  ]);
  revalidateHotel(hotelId);
  redirect(`/dashboard/hotels/${hotelId}/rooms`);
}

// ─── Physical rooms ───

export async function addRooms(hotelId: string, roomTypeId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  if (!(await findRoomType(hotelId, roomTypeId))) return { error: "Room type not found." };

  const rooms = parseRoomNumbers(String(formData.get("roomNumbers") ?? ""));
  if ("error" in rooms) return { fieldErrors: { roomNumbers: [rooms.error] } };

  try {
    const failed = await db.$transaction(async (tx) => {
      const failed = await addRoomsTx(tx, hotelId, roomTypeId, rooms.numbers);
      if (!failed) {
        await tx.auditLog.create({
          data: { actorId: access.user.id, hotelId, entity: "RoomType", entityId: roomTypeId, action: "rooms_added", diff: { rooms: rooms.numbers } },
        });
      }
      return failed;
    });
    if (failed) return { fieldErrors: { roomNumbers: [failed.error] } };
  } catch (e) {
    if (isUniqueViolation(e)) return { fieldErrors: { roomNumbers: ["One of those rooms was just added by someone else."] } };
    throw e;
  }

  revalidateHotel(hotelId);
  const n = rooms.numbers.length;
  return { ok: `Added ${n} room${n === 1 ? "" : "s"}.`, at: Date.now() };
}

export async function removeRoom(hotelId: string, roomId: string): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  const room = await db.room.findFirst({ where: { id: roomId, hotelId }, select: { id: true, number: true, roomTypeId: true } });
  if (!room) return { error: "Room not found." };

  const today = utcToday();
  const upcoming = await db.bookingRoom.count({ where: { roomId, active: true, checkOut: { gt: today } } });
  if (upcoming > 0) return { error: `Room ${room.number} has current or upcoming stays assigned. Move them first.` };

  await db.$transaction([
    db.room.delete({ where: { id: roomId } }),
    db.roomType.update({ where: { id: room.roomTypeId }, data: { totalUnits: { decrement: 1 } } }),
    // One fewer sellable unit from today (never below zero; a night that's
    // already full stays at zero).
    db.dailyRate.updateMany({
      where: { roomTypeId: room.roomTypeId, date: { gte: today }, unitsAvailable: { gt: 0 } },
      data: { unitsAvailable: { decrement: 1 } },
    }),
    db.auditLog.create({
      data: { actorId: access.user.id, hotelId, entity: "Room", entityId: roomId, action: "deleted", diff: { number: room.number } },
    }),
  ]);
  revalidateHotel(hotelId);
  return { ok: `Removed room ${room.number}.`, at: Date.now() };
}

export async function setRoomStatus(hotelId: string, roomId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  const status = formData.get("status");
  // OCCUPIED is set by check-in (step 4), not by hand.
  if (status !== "AVAILABLE" && status !== "MAINTENANCE") return { error: "Choose available or maintenance." };

  const { count } = await db.room.updateMany({ where: { id: roomId, hotelId, status: { not: "OCCUPIED" } }, data: { status } });
  if (count === 0) return { error: "This room is occupied or no longer exists." };

  revalidateHotel(hotelId);
  return { ok: "Updated.", at: Date.now() };
}

// ─── Rate plans ───

function ratePlanData(formData: FormData) {
  const parsed = ratePlanSchema.safeParse(formValues(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors } as const;
  const p = parsed.data;
  return {
    data: {
      name: p.name,
      description: p.description ?? null,
      refundable: p.refundable,
      cancellationDays: p.refundable ? (p.cancellationDays ?? null) : null,
      mealPlan: p.mealPlan,
      priceModifier: percentToModifier(p.adjustmentPercent),
      active: p.active,
    },
  } as const;
}

export async function createRatePlan(hotelId: string, roomTypeId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  if (!(await findRoomType(hotelId, roomTypeId))) return { error: "Room type not found." };
  const result = ratePlanData(formData);
  if ("fieldErrors" in result) return { fieldErrors: result.fieldErrors };

  try {
    await db.ratePlan.create({ data: { ...result.data, roomTypeId } });
  } catch (e) {
    if (isUniqueViolation(e)) return { fieldErrors: { name: ["This room type already has a rate plan with that name."] } };
    throw e;
  }
  revalidateHotel(hotelId);
  return { ok: "Rate plan added.", at: Date.now() };
}

export async function updateRatePlan(hotelId: string, ratePlanId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  const result = ratePlanData(formData);
  if ("fieldErrors" in result) return { fieldErrors: result.fieldErrors };

  try {
    const { count } = await db.ratePlan.updateMany({ where: { id: ratePlanId, roomType: { hotelId } }, data: result.data });
    if (count === 0) return { error: "Rate plan not found." };
  } catch (e) {
    if (isUniqueViolation(e)) return { fieldErrors: { name: ["This room type already has a rate plan with that name."] } };
    throw e;
  }
  revalidateHotel(hotelId);
  return { ok: "Saved.", at: Date.now() };
}

export async function deleteRatePlan(hotelId: string, ratePlanId: string): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  const plan = await db.ratePlan.findFirst({
    where: { id: ratePlanId, roomType: { hotelId } },
    select: { id: true, roomTypeId: true, _count: { select: { bookings: true } } },
  });
  if (!plan) return { error: "Rate plan not found." };
  if (plan._count.bookings > 0) return { error: "This rate plan has bookings. Untick “Bookable” to retire it instead." };
  if ((await db.ratePlan.count({ where: { roomTypeId: plan.roomTypeId } })) <= 1) {
    return { error: "A room type needs at least one rate plan." };
  }

  await db.ratePlan.delete({ where: { id: ratePlanId } });
  revalidateHotel(hotelId);
  return { ok: "Rate plan deleted.", at: Date.now() };
}
