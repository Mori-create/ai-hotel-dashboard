"use server";

import { revalidatePath } from "next/cache";
import type { ActionState } from "@/components/forms";
import { db } from "@/lib/db";
import { expandDates, toIsoDate, utcToday } from "@/lib/dates";
import { getHotelEditAccess } from "@/lib/hotel-access";
import { calendarUpdateSchema, formValues } from "@/lib/validation/listings";

/**
 * Bulk-edits nightly rates: price, minimum stay and open/closed for the chosen
 * room types, dates and weekdays. Nights without a published rate yet are
 * created, with units available worked out from the stays already booked.
 */
export async function updateCalendar(hotelId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return { error: "You don't have permission to change this hotel." };
  const parsed = calendarUpdateSchema.safeParse(formValues(formData, ["roomTypeIds", "weekdays"]));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };
  const { from, to, weekdays, price, minStay, availability } = parsed.data;
  if (from < utcToday()) return { fieldErrors: { from: ["Past nights can't be changed"] } };

  const roomTypes = await db.roomType.findMany({
    where: { hotelId, id: { in: parsed.data.roomTypeIds } },
    select: { id: true, baseRate: true, totalUnits: true },
  });
  if (roomTypes.length === 0) return { fieldErrors: { roomTypeIds: ["Choose at least one room type"] } };

  const dates = expandDates(from, to, weekdays);
  if (dates.length === 0) return { fieldErrors: { weekdays: ["None of the chosen weekdays fall in that date range"] } };

  const changes = {
    ...(price !== undefined && { price }),
    ...(minStay !== undefined && { minStay }),
    ...(availability !== "keep" && { closed: availability === "close" }),
  };

  // Stays already booked per room type per night, for nights not published yet.
  const stays = await db.bookingRoom.findMany({
    where: { roomTypeId: { in: roomTypes.map((r) => r.id) }, active: true, checkIn: { lte: to }, checkOut: { gt: from } },
    select: { roomTypeId: true, checkIn: true, checkOut: true },
  });
  const booked = (roomTypeId: string, night: Date) =>
    stays.filter((s) => s.roomTypeId === roomTypeId && s.checkIn <= night && s.checkOut > night).length;

  await db.$transaction(
    async (tx) => {
      for (const rt of roomTypes) {
        const existing = await tx.dailyRate.findMany({
          where: { roomTypeId: rt.id, date: { in: dates } },
          select: { date: true },
        });
        await tx.dailyRate.updateMany({ where: { roomTypeId: rt.id, date: { in: dates } }, data: changes });

        const have = new Set(existing.map((r) => toIsoDate(r.date)));
        const missing = dates.filter((d) => !have.has(toIsoDate(d)));
        if (missing.length > 0) {
          await tx.dailyRate.createMany({
            data: missing.map((date) => ({
              roomTypeId: rt.id,
              date,
              price: price ?? rt.baseRate,
              minStay: minStay ?? 1,
              closed: availability === "close",
              unitsAvailable: Math.max(0, rt.totalUnits - booked(rt.id, date)),
            })),
            skipDuplicates: true,
          });
        }
      }
      await tx.auditLog.create({
        data: {
          actorId: access.user.id,
          hotelId,
          entity: "DailyRate",
          entityId: hotelId,
          action: "bulk_updated",
          diff: { roomTypeIds: roomTypes.map((r) => r.id), from: toIsoDate(from), to: toIsoDate(to), weekdays, changes },
        },
      });
    },
    { timeout: 30_000 },
  );

  revalidatePath(`/dashboard/hotels/${hotelId}/calendar`);
  const nights = dates.length * roomTypes.length;
  return {
    ok: `Updated ${nights} night${nights === 1 ? "" : "s"} (${toIsoDate(dates[0])} to ${toIsoDate(dates[dates.length - 1])}).`,
    at: Date.now(),
  };
}
