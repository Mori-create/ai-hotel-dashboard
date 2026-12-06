import type { Metadata } from "next";
import { Check, Circle } from "lucide-react";
import { ActionForm } from "@/components/forms";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/hotel-access";
import { getAmenityOptions, getTimeZones } from "@/lib/listing-data";
import { deleteHotel, submitHotelForReview, updateHotel } from "../actions/hotel";
import { HotelForm } from "../hotel-form";

export const metadata: Metadata = { title: "Hotel profile" };
export const instant = false;

export default async function HotelProfilePage({ params }: PageProps<"/dashboard/hotels/[hotelId]">) {
  const { hotelId } = await params;
  const { hotel: h, canEdit, canManage } = await getHotelAccess(hotelId);

  const [hotel, amenities] = await Promise.all([
    db.hotel.findUniqueOrThrow({
      where: { id: hotelId },
      include: {
        amenities: { select: { amenityId: true } },
        roomTypes: { select: { totalUnits: true } },
        _count: { select: { images: true, bookings: true } },
      },
    }),
    getAmenityOptions(),
  ]);

  const checklist = [
    { done: Boolean(hotel.description), label: "Description" },
    { done: hotel.roomTypes.some((r) => r.totalUnits > 0), label: "A room type with rooms" },
    { done: hotel._count.images > 0, label: "At least one photo" },
  ];

  return (
    <div className="grid gap-6 lg:grid-cols-[1fr_18rem]">
      <HotelForm
        action={updateHotel.bind(null, hotelId)}
        values={{
          name: hotel.name,
          description: hotel.description ?? "",
          starRating: hotel.starRating ? String(hotel.starRating) : "",
          address: hotel.address,
          city: hotel.city,
          country: hotel.country,
          latitude: hotel.latitude?.toString() ?? "",
          longitude: hotel.longitude?.toString() ?? "",
          timezone: hotel.timezone,
          currency: hotel.currency,
          checkInTime: hotel.checkInTime,
          checkOutTime: hotel.checkOutTime,
          amenityIds: hotel.amenities.map((a) => a.amenityId),
        }}
        amenities={amenities.hotel}
        timezones={getTimeZones()}
        submitLabel="Save changes"
        disabled={!canEdit}
      />

      <aside className="grid content-start gap-4">
        <Card>
          <CardHeader>
            <CardTitle>Listing</CardTitle>
            <CardDescription>
              {h.status === "DRAFT" && "Only you and your team can see this hotel until an admin approves it."}
              {h.status === "PENDING_REVIEW" && "Submitted. An admin will review it before it goes live."}
              {h.status === "ACTIVE" && "Live: guests can find and book this hotel."}
              {h.status === "SUSPENDED" && "Suspended by an admin. Guests can't book it."}
            </CardDescription>
          </CardHeader>
          <CardContent className="grid gap-4">
            <ul className="grid gap-1.5 text-sm">
              {checklist.map((c) => (
                <li key={c.label} className="flex items-center gap-2">
                  {c.done ? <Check className="size-4 text-primary" aria-label="Done" /> : <Circle className="size-4 text-muted-foreground" aria-label="To do" />}
                  {c.label}
                </li>
              ))}
            </ul>
            {canManage && h.status === "DRAFT" && (
              <ActionForm action={submitHotelForReview.bind(null, hotelId)} submitLabel="Submit for review" pendingLabel="Submitting…" footerClassName="flex-col items-start" />
            )}
          </CardContent>
        </Card>

        {canManage && h.status === "DRAFT" && hotel._count.bookings === 0 && (
          <Card>
            <CardHeader>
              <CardTitle>Delete hotel</CardTitle>
              <CardDescription>Removes this draft, its rooms, rates and photos. This can&apos;t be undone.</CardDescription>
            </CardHeader>
            <CardContent>
              <ActionForm
                action={deleteHotel.bind(null, hotelId)}
                submitLabel="Delete hotel"
                pendingLabel="Deleting…"
                submitVariant="destructive"
                confirm={`Delete ${h.name}? This can't be undone.`}
                footerClassName="flex-col items-start"
              />
            </CardContent>
          </Card>
        )}
      </aside>
    </div>
  );
}
