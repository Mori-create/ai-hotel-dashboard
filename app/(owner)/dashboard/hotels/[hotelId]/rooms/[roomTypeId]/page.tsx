import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft, Trash2 } from "lucide-react";
import { ActionForm, Field } from "@/components/forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { db } from "@/lib/db";
import { getHotelAccess } from "@/lib/hotel-access";
import { getAmenityOptions } from "@/lib/listing-data";
import { modifierToPercent } from "@/lib/listings";
import {
  addRooms, createRatePlan, deleteRatePlan, deleteRoomType, removeRoom, setRoomStatus, updateRatePlan, updateRoomType,
} from "../../../actions/rooms";
import { newRatePlan, RatePlanForm, RoomTypeForm } from "../forms";

export const metadata: Metadata = { title: "Room type" };
export const instant = false;

const roomStatus = {
  AVAILABLE: { label: "Available", variant: "secondary" },
  OCCUPIED: { label: "Occupied", variant: "default" },
  MAINTENANCE: { label: "Maintenance", variant: "destructive" },
} as const;

export default async function RoomTypePage({ params }: PageProps<"/dashboard/hotels/[hotelId]/rooms/[roomTypeId]">) {
  const { hotelId, roomTypeId } = await params;
  const { hotel, canEdit } = await getHotelAccess(hotelId);

  const [rt, amenities] = await Promise.all([
    db.roomType.findFirst({
      where: { id: roomTypeId, hotelId },
      include: {
        amenities: { select: { amenityId: true } },
        rooms: { orderBy: [{ floor: "asc" }, { number: "asc" }] },
        ratePlans: { orderBy: [{ active: "desc" }, { name: "asc" }], include: { _count: { select: { bookings: true } } } },
        _count: { select: { bookingRooms: true } },
      },
    }),
    getAmenityOptions(),
  ]);
  if (!rt) notFound();

  return (
    <div className="grid gap-8">
      <div>
        <Link href={`/dashboard/hotels/${hotelId}/rooms`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          All room types
        </Link>
        <h2 className="mt-2 text-xl font-semibold">{rt.name}</h2>
      </div>

      <section className="grid max-w-3xl gap-3" aria-labelledby="details-heading">
        <h3 id="details-heading" className="font-medium">Details</h3>
        <RoomTypeForm
          action={updateRoomType.bind(null, hotelId, roomTypeId)}
          values={{
            name: rt.name,
            description: rt.description ?? "",
            maxGuests: String(rt.maxGuests),
            bedConfig: rt.bedConfig,
            sizeSqm: rt.sizeSqm ? String(rt.sizeSqm) : "",
            baseRate: rt.baseRate.toString(),
            minRate: rt.minRate.toString(),
            maxRate: rt.maxRate.toString(),
            amenityIds: rt.amenities.map((a) => a.amenityId),
          }}
          amenities={amenities.room}
          currency={hotel.currency}
          disabled={!canEdit}
        />
      </section>

      <section className="grid gap-3" aria-labelledby="rooms-heading">
        <div>
          <h3 id="rooms-heading" className="font-medium">Rooms ({rt.rooms.length})</h3>
          <p className="text-sm text-muted-foreground">
            Physical rooms of this type. Each one adds a sellable unit to every night on the calendar.
          </p>
        </div>
        {rt.rooms.length > 0 && (
          <ul className="grid gap-2 sm:grid-cols-2 lg:grid-cols-3">
            {rt.rooms.map((room) => {
              const s = roomStatus[room.status];
              const next = room.status === "MAINTENANCE" ? "AVAILABLE" : "MAINTENANCE";
              return (
                <li key={room.id} className="flex items-center gap-2 rounded-lg border px-3 py-2" aria-label={`Room ${room.number}`}>
                  <span className="font-medium tabular-nums">{room.number}</span>
                  {room.floor !== null && <span className="text-xs text-muted-foreground">floor {room.floor}</span>}
                  <Badge variant={s.variant} className="ml-auto">{s.label}</Badge>
                  {canEdit && room.status !== "OCCUPIED" && (
                    <>
                      <ActionForm action={setRoomStatus.bind(null, hotelId, room.id)} submitLabel={next === "MAINTENANCE" ? "Set maintenance" : "Set available"} pendingLabel="…" submitVariant="ghost" className="gap-0" footerClassName="gap-1">
                        <input type="hidden" name="status" value={next} />
                      </ActionForm>
                      <ActionForm
                        action={removeRoom.bind(null, hotelId, room.id)}
                        submitLabel="Remove"
                        pendingLabel="…"
                        submitVariant="ghost"
                        confirm={`Remove room ${room.number}?`}
                        className="gap-0"
                        footerClassName="gap-1"
                      />
                    </>
                  )}
                </li>
              );
            })}
          </ul>
        )}
        {canEdit && (
          <ActionForm action={addRooms.bind(null, hotelId, roomTypeId)} submitLabel="Add rooms" submitVariant="outline" resetOnSuccess className="max-w-xl" aria-label="Add rooms">
            <Field name="roomNumbers" label="Add rooms" hint="e.g. 301-305, 310">
              <Input id="roomNumbers" name="roomNumbers" required placeholder="301-305" />
            </Field>
          </ActionForm>
        )}
      </section>

      <section className="grid gap-3" aria-labelledby="plans-heading">
        <div>
          <h3 id="plans-heading" className="font-medium">Rate plans</h3>
          <p className="text-sm text-muted-foreground">
            What guests choose between when booking. Each plan&apos;s price is the calendar price adjusted by its percentage.
          </p>
        </div>
        {rt.ratePlans.map((p) => (
          <Card key={p.id} size="sm">
            <CardContent className="grid gap-3">
              <RatePlanForm
                action={updateRatePlan.bind(null, hotelId, p.id)}
                idPrefix={p.id}
                submitLabel="Save plan"
                disabled={!canEdit}
                values={{
                  name: p.name,
                  description: p.description ?? "",
                  refundable: p.refundable,
                  cancellationDays: p.cancellationDays?.toString() ?? "",
                  mealPlan: p.mealPlan,
                  adjustmentPercent: String(modifierToPercent(Number(p.priceModifier))),
                  active: p.active,
                }}
              />
              {canEdit && p._count.bookings === 0 && rt.ratePlans.length > 1 && (
                <ActionForm action={deleteRatePlan.bind(null, hotelId, p.id)} submitLabel={`Delete ${p.name}`} pendingLabel="Deleting…" submitVariant="ghost" confirm={`Delete the ${p.name} rate plan?`} />
              )}
            </CardContent>
          </Card>
        ))}
        {canEdit && (
          <Card size="sm">
            <CardHeader>
              <CardTitle>New rate plan</CardTitle>
            </CardHeader>
            <CardContent>
              <RatePlanForm action={createRatePlan.bind(null, hotelId, roomTypeId)} idPrefix="new" submitLabel="Add rate plan" values={newRatePlan} resetOnSuccess />
            </CardContent>
          </Card>
        )}
      </section>

      {canEdit && (
        <section aria-labelledby="delete-heading">
          <Card size="sm" className="max-w-xl">
            <CardHeader>
              <CardTitle id="delete-heading" className="flex items-center gap-2"><Trash2 className="size-4" aria-hidden />Delete room type</CardTitle>
              <CardDescription>
                {rt._count.bookingRooms > 0
                  ? "This room type has bookings, so it can't be deleted. Close its dates on the calendar to stop selling it."
                  : "Deletes the room type with its rooms, rate plans and calendar."}
              </CardDescription>
            </CardHeader>
            {rt._count.bookingRooms === 0 && (
              <CardContent>
                <ActionForm action={deleteRoomType.bind(null, hotelId, roomTypeId)} submitLabel="Delete room type" pendingLabel="Deleting…" submitVariant="destructive" confirm={`Delete ${rt.name}? This can't be undone.`} />
              </CardContent>
            )}
          </Card>
        </section>
      )}
    </div>
  );
}
