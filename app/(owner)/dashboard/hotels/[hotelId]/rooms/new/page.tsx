import type { Metadata } from "next";
import { redirect } from "next/navigation";
import { getHotelAccess } from "@/lib/hotel-access";
import { getAmenityOptions } from "@/lib/listing-data";
import { createRoomType } from "../../../actions/rooms";
import { RoomTypeForm } from "../forms";

export const metadata: Metadata = { title: "New room type" };
export const instant = false;

export default async function NewRoomTypePage({ params }: PageProps<"/dashboard/hotels/[hotelId]/rooms/new">) {
  const { hotelId } = await params;
  const { hotel, canEdit } = await getHotelAccess(hotelId);
  if (!canEdit) redirect(`/dashboard/hotels/${hotelId}/rooms`);
  const amenities = await getAmenityOptions();

  return (
    <div className="grid max-w-3xl gap-4">
      <div>
        <h2 className="text-lg font-semibold">New room type</h2>
        <p className="text-sm text-muted-foreground">
          Nightly rates for the next 12 months are published at the base rate, with a &ldquo;Standard rate&rdquo; plan. You can change both afterwards.
        </p>
      </div>
      <RoomTypeForm
        action={createRoomType.bind(null, hotelId)}
        values={{ name: "", description: "", maxGuests: "2", bedConfig: "", sizeSqm: "", baseRate: "", minRate: "", maxRate: "", amenityIds: [] }}
        amenities={amenities.room}
        currency={hotel.currency}
        isNew
      />
    </div>
  );
}
