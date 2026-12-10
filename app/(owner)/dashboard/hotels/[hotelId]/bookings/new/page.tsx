import type { Metadata } from "next";
import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { getBookingOptions } from "@/lib/booking-data";
import { getHotelAccess } from "@/lib/hotel-access";
import { createBooking } from "../../../actions/bookings";
import { NewBookingForm } from "./new-booking-form";

export const metadata: Metadata = { title: "New booking" };
export const instant = false;

export default async function NewBookingPage({ params }: PageProps<"/dashboard/hotels/[hotelId]/bookings/new">) {
  const { hotelId } = await params;
  const { hotel } = await getHotelAccess(hotelId);
  const options = await getBookingOptions(hotel);

  return (
    <div className="grid max-w-3xl gap-6">
      <div>
        <Link href={`/dashboard/hotels/${hotelId}/bookings`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          All bookings
        </Link>
        <h2 className="mt-2 text-xl font-semibold">New booking</h2>
      </div>
      {options.roomTypes.length === 0 ? (
        <p className="text-muted-foreground">
          There&apos;s nothing to book yet. Add a room type with rooms and a bookable rate plan on the{" "}
          <Link href={`/dashboard/hotels/${hotelId}/rooms`} className="underline underline-offset-4">Rooms &amp; rates</Link> tab.
        </p>
      ) : (
        <NewBookingForm action={createBooking.bind(null, hotelId)} roomTypes={options.roomTypes} today={options.today} tomorrow={options.tomorrow} />
      )}
    </div>
  );
}
