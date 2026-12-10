import "server-only";
import { notFound } from "next/navigation";
import { cache } from "react";
import { requireRole } from "@/lib/auth-guards";
import { db } from "@/lib/db";
import { hotelAccessWhere } from "@/lib/hotels";
import { canEditHotel, canManageHotel } from "@/lib/listings";

async function loadHotelAccess(hotelId: string) {
  const user = await requireRole("OWNER", "STAFF", "ADMIN");
  const hotel = await db.hotel.findFirst({
    where: { id: hotelId, ...hotelAccessWhere(user) },
    select: {
      id: true, name: true, slug: true, status: true, currency: true, timezone: true, ownerId: true,
      members: { where: { userId: user.id }, select: { role: true } },
    },
  });
  if (!hotel) return null;
  const memberRole = hotel.members[0]?.role;
  return {
    user,
    hotel,
    canEdit: canEditHotel(user.role, memberRole),
    canManage: canManageHotel(user.role, memberRole),
  };
}

/**
 * For hotel pages: the signed-in user's access to this hotel, or a 404 if they
 * can't see it (so hotel ids don't leak). Cached per request, so the layout and
 * page share one lookup.
 */
export const getHotelAccess = cache(async (hotelId: string) => {
  const access = await loadHotelAccess(hotelId);
  if (!access) notFound();
  return access;
});

/** For server actions: access if the user may edit this hotel, otherwise null. */
export async function getHotelEditAccess(hotelId: string) {
  const access = await loadHotelAccess(hotelId);
  return access?.canEdit ? access : null;
}

/**
 * For booking server actions: access for anyone who works at this hotel,
 * including front desk staff (who can't change the listing), otherwise null.
 */
export async function getHotelDeskAccess(hotelId: string) {
  return loadHotelAccess(hotelId);
}
