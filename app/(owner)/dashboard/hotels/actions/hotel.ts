"use server";

import { revalidatePath } from "next/cache";
import { redirect } from "next/navigation";
import type { ActionState } from "@/components/forms";
import { audit } from "@/lib/audit";
import { requireRole } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { getHotelEditAccess } from "@/lib/hotel-access";
import { slugify } from "@/lib/listings";
import { deletePhotos, isStorageConfigured, photoPathFromUrl } from "@/lib/storage";
import { formValues, hotelSchema, type HotelInput } from "@/lib/validation/listings";

const NO_ACCESS: ActionState = { error: "You don't have permission to change this hotel." };

/** Only amenities from the hotel-level categories can be attached to a hotel. */
async function hotelAmenityIds(ids: string[]) {
  if (ids.length === 0) return [];
  const rows = await db.amenity.findMany({ where: { id: { in: ids }, category: { not: "room" } }, select: { id: true } });
  return rows.map((r) => r.id);
}

function hotelData(h: HotelInput) {
  return {
    name: h.name,
    description: h.description ?? null,
    starRating: h.starRating ?? null,
    address: h.address,
    city: h.city,
    country: h.country,
    latitude: h.latitude ?? null,
    longitude: h.longitude ?? null,
    timezone: h.timezone,
    currency: h.currency,
    checkInTime: h.checkInTime,
    checkOutTime: h.checkOutTime,
  };
}

async function uniqueSlug(base: string) {
  const taken = new Set(
    (await db.hotel.findMany({ where: { slug: { startsWith: base } }, select: { slug: true } })).map((h) => h.slug),
  );
  if (!taken.has(base)) return base;
  for (let n = 2; ; n++) if (!taken.has(`${base}-${n}`)) return `${base}-${n}`;
}

export async function createHotel(_prev: ActionState, formData: FormData): Promise<ActionState> {
  const user = await requireRole("OWNER");
  const parsed = hotelSchema.safeParse(formValues(formData, ["amenityIds"]));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const amenityIds = await hotelAmenityIds(parsed.data.amenityIds);
  const slug = await uniqueSlug(slugify(parsed.data.name, parsed.data.city));

  const hotel = await db.$transaction(async (tx) => {
    const hotel = await tx.hotel.create({
      data: {
        ...hotelData(parsed.data),
        slug,
        ownerId: user.id,
        status: "DRAFT",
        members: { create: { userId: user.id, role: "OWNER" } },
        amenities: { create: amenityIds.map((amenityId) => ({ amenityId })) },
      },
      select: { id: true },
    });
    await audit({ actorId: user.id, hotelId: hotel.id, entity: "Hotel", entityId: hotel.id, action: "created" }, tx);
    return hotel;
  });

  revalidatePath("/dashboard");
  redirect(`/dashboard/hotels/${hotel.id}/rooms`);
}

export async function updateHotel(hotelId: string, _prev: ActionState, formData: FormData): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access) return NO_ACCESS;
  const parsed = hotelSchema.safeParse(formValues(formData, ["amenityIds"]));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const amenityIds = await hotelAmenityIds(parsed.data.amenityIds);
  await db.$transaction([
    db.hotel.update({ where: { id: hotelId }, data: hotelData(parsed.data) }),
    db.hotelAmenity.deleteMany({ where: { hotelId } }),
    db.hotelAmenity.createMany({ data: amenityIds.map((amenityId) => ({ hotelId, amenityId })) }),
    db.auditLog.create({ data: { actorId: access.user.id, hotelId, entity: "Hotel", entityId: hotelId, action: "updated" } }),
  ]);

  revalidatePath("/dashboard", "layout");
  return { ok: "Saved.", at: Date.now() };
}

export async function submitHotelForReview(hotelId: string): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access?.canManage) return { error: "Only the hotel's owner can submit it for review." };
  if (access.hotel.status !== "DRAFT") return { error: "Only draft hotels can be submitted." };

  const sellable = await db.roomType.count({ where: { hotelId, totalUnits: { gt: 0 } } });
  if (sellable === 0) return { error: "Add at least one room type with rooms before submitting." };

  await db.$transaction([
    db.hotel.update({ where: { id: hotelId }, data: { status: "PENDING_REVIEW" } }),
    db.auditLog.create({
      data: { actorId: access.user.id, hotelId, entity: "Hotel", entityId: hotelId, action: "status_changed", diff: { from: "DRAFT", to: "PENDING_REVIEW" } },
    }),
  ]);
  revalidatePath("/dashboard", "layout");
  return { ok: "Submitted. An admin will review it.", at: Date.now() };
}

export async function deleteHotel(hotelId: string): Promise<ActionState> {
  const access = await getHotelEditAccess(hotelId);
  if (!access?.canManage) return { error: "Only the hotel's owner can delete it." };
  if (access.hotel.status !== "DRAFT") return { error: "Only draft hotels can be deleted." };
  if ((await db.booking.count({ where: { hotelId } })) > 0) return { error: "This hotel has bookings, so it can't be deleted." };

  const images = await db.hotelImage.findMany({ where: { hotelId }, select: { url: true } });
  const paths = images.map((i) => photoPathFromUrl(i.url)).filter((p): p is string => p !== null);
  if (paths.length > 0 && isStorageConfigured()) await deletePhotos(paths);

  await db.hotel.delete({ where: { id: hotelId } });
  await audit({ actorId: access.user.id, hotelId: null, entity: "Hotel", entityId: hotelId, action: "deleted", diff: { name: access.hotel.name } });

  revalidatePath("/dashboard", "layout");
  redirect("/dashboard");
}
