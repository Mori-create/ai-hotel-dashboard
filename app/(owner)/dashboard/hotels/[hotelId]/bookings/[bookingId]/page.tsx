import type { Metadata } from "next";
import Link from "next/link";
import { notFound } from "next/navigation";
import { ArrowLeft } from "lucide-react";
import { BookingStatusBadge } from "@/components/booking-status-badge";
import { ActionForm, Field, NativeSelect, Textarea } from "@/components/forms";
import { Badge } from "@/components/ui/badge";
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { getBooking } from "@/lib/booking-data";
import {
  actionBlockedReason, amountPaid, availableActions, BOOKING_SOURCE, BOOKING_STATUS, canModify, cancellationTerms, holdsRooms, STATUS_ACTIONS,
  type StatusAction,
} from "@/lib/bookings";
import { stayNights, toIsoDate } from "@/lib/dates";
import { formatGuests, formatMoney, formatStayDate, plural } from "@/lib/format";
import { getHotelAccess } from "@/lib/hotel-access";
import { MEAL_PLANS } from "@/lib/validation/listings";
import { PAYMENT_METHODS } from "@/lib/validation/bookings";
import { assignRoom, changeBookingStatus, changeStay, recordPayment, unassignRoom } from "../../../actions/bookings";

export const metadata: Metadata = { title: "Booking" };
export const instant = false;

const dateTime = new Intl.DateTimeFormat("en-US", { dateStyle: "medium", timeStyle: "short", timeZone: "UTC" });

const HISTORY_LABELS: Record<string, string> = {
  created: "Booking created",
  updated: "Stay details changed",
  status_changed: "Status changed",
  room_assigned: "Room assigned",
  room_unassigned: "Room unassigned",
  payment_recorded: "Payment recorded",
};

export default async function BookingPage({ params }: PageProps<"/dashboard/hotels/[hotelId]/bookings/[bookingId]">) {
  const { hotelId, bookingId } = await params;
  const { hotel } = await getHotelAccess(hotelId);
  const data = await getBooking(hotel, bookingId);
  if (!data) notFound();
  const { booking: b, today, history, freeRooms } = data;

  const money = (n: number) => formatMoney(n, b.currency, 2);
  const nights = stayNights(b.checkIn, b.checkOut).length;
  const actions = availableActions(b, today);
  const blocked = (["check_in", "no_show"] as StatusAction[])
    .filter((a) => STATUS_ACTIONS[a].from.includes(b.status) && !actions.includes(a))
    .map((a) => actionBlockedReason(a, b, today))
    .filter(Boolean);
  const terms = cancellationTerms(b.ratePlan, b.checkIn, today);
  const total = Number(b.totalAmount);
  const paid = amountPaid(b.payments.map((p) => ({ amount: Number(p.amount), status: p.status })));
  const roomsAssignable = holdsRooms(b.status) && b.status !== "CHECKED_OUT";

  return (
    <div className="grid gap-6">
      <div>
        <Link href={`/dashboard/hotels/${hotelId}/bookings`} className="inline-flex items-center gap-1 text-sm text-muted-foreground hover:text-foreground">
          <ArrowLeft className="size-4" aria-hidden />
          All bookings
        </Link>
        <div className="mt-2 flex flex-wrap items-center gap-3">
          <h2 className="font-mono text-xl font-semibold">{b.code}</h2>
          <BookingStatusBadge status={b.status} />
          <Badge variant="outline">{BOOKING_SOURCE[b.source]}</Badge>
        </div>
        <p className="mt-1 text-sm text-muted-foreground">
          Booked {dateTime.format(b.createdAt)} UTC{b.cancelledAt && ` · cancelled ${dateTime.format(b.cancelledAt)} UTC`}
        </p>
      </div>

      {(actions.length > 0 || blocked.length > 0) && (
        <section aria-label="Status actions" className="flex flex-wrap items-start gap-2">
          {actions.map((a) => (
            <ActionForm
              key={a}
              action={changeBookingStatus.bind(null, hotelId, b.id, a)}
              submitLabel={STATUS_ACTIONS[a].label}
              pendingLabel="…"
              submitVariant={a === "cancel" || a === "no_show" ? "outline" : "default"}
              confirm={
                a === "cancel"
                  ? `Cancel ${b.code}? ${terms.free ? "Paid amounts will be marked refunded." : `${terms.label}: payments are kept.`}`
                  : a === "no_show" ? `Mark ${b.code} as a no-show? The rooms are released.` : undefined
              }
              className="gap-0"
            />
          ))}
          {blocked.map((reason) => (
            <p key={reason} className="self-center text-sm text-muted-foreground">{reason}</p>
          ))}
        </section>
      )}

      <div className="grid gap-4 lg:grid-cols-3">
        <Card size="sm">
          <CardHeader><CardTitle>Stay</CardTitle></CardHeader>
          <CardContent className="grid gap-1 text-sm">
            <p className="font-medium">{formatStayDate(b.checkIn, true)} → {formatStayDate(b.checkOut, true)}</p>
            <p>{plural(nights, "night")} · {formatGuests(b.adults, b.children)}</p>
            <p>{b.rooms.length > 1 && `${b.rooms.length} × `}{b.ratePlan.roomType.name}</p>
            <p className="text-muted-foreground">{b.ratePlan.name} · {MEAL_PLANS[b.ratePlan.mealPlan]}</p>
            {b.specialRequests && <p className="mt-2 rounded-md bg-muted px-2 py-1">“{b.specialRequests}”</p>}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader><CardTitle>Guest</CardTitle></CardHeader>
          <CardContent className="grid gap-1 text-sm">
            <p className="font-medium">{b.guest.firstName} {b.guest.lastName}</p>
            <p><a href={`mailto:${b.guest.email}`} className="underline-offset-4 hover:underline">{b.guest.email}</a></p>
            {b.guest.phone && <p>{b.guest.phone}</p>}
            {b.guest.country && <p className="text-muted-foreground">{b.guest.country}</p>}
          </CardContent>
        </Card>
        <Card size="sm">
          <CardHeader><CardTitle>Money</CardTitle></CardHeader>
          <CardContent className="grid gap-1 text-sm">
            <p className="flex justify-between"><span>Total</span><span className="font-medium tabular-nums">{money(total)}</span></p>
            <p className="flex justify-between"><span>Paid</span><span className="tabular-nums">{money(paid)}</span></p>
            {holdsRooms(b.status) && (
              <p className="flex justify-between"><span>Balance due</span><span className="font-medium tabular-nums">{money(Math.max(0, total - paid))}</span></p>
            )}
            <p className="mt-2 text-muted-foreground">{terms.label}</p>
          </CardContent>
        </Card>
      </div>

      <section className="grid gap-3" aria-labelledby="rooms-heading">
        <h3 id="rooms-heading" className="font-medium">Rooms</h3>
        <ul className="grid gap-2">
          {b.rooms.map((r, i) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-lg border px-3 py-2" aria-label={`Room ${i + 1} of ${b.rooms.length}`}>
              <span className="text-sm text-muted-foreground">
                {b.rooms.length > 1 && `${i + 1}. `}{b.ratePlan.roomType.name} · {money(Number(r.nightlyRate))}/night
              </span>
              {r.room ? (
                <Badge>Room {r.room.number}</Badge>
              ) : (
                <Badge variant="outline">Not assigned</Badge>
              )}
              {roomsAssignable && r.active && freeRooms.length === 0 && !r.room && (
                <span className="ml-auto text-sm text-muted-foreground">No room of this type is free for the whole stay.</span>
              )}
              {roomsAssignable && r.active && freeRooms.length > 0 && (
                <ActionForm
                  action={assignRoom.bind(null, hotelId, r.id)}
                  submitLabel={r.room ? "Move" : "Assign"}
                  pendingLabel="…"
                  submitVariant="outline"
                  className="ml-auto flex items-start gap-2"
                  footerClassName="gap-2"
                  aria-label={`Assign room ${i + 1}`}
                >
                  <Field name="roomId" label="Room" htmlFor={`room-${r.id}`} className="flex items-center gap-2 [&>label]:sr-only">
                    <NativeSelect id={`room-${r.id}`} name="roomId" required defaultValue="" className="w-48">
                      <option value="" disabled>Choose a free room…</option>
                      {freeRooms.map((room) => (
                        <option key={room.id} value={room.id}>Room {room.number}</option>
                      ))}
                    </NativeSelect>
                  </Field>
                </ActionForm>
              )}
              {r.room && canModify(b.status) && (
                <ActionForm
                  action={unassignRoom.bind(null, hotelId, r.id)}
                  submitLabel="Unassign"
                  pendingLabel="…"
                  submitVariant="ghost"
                  className="gap-0"
                />
              )}
            </li>
          ))}
        </ul>
      </section>

      {canModify(b.status) && (
        <section aria-labelledby="change-heading">
          <Card size="sm" className="max-w-3xl">
            <CardHeader>
              <CardTitle id="change-heading">Change stay</CardTitle>
              <CardDescription>New dates are repriced at today&apos;s calendar rates and must have rooms available.</CardDescription>
            </CardHeader>
            <CardContent>
              <ActionForm action={changeStay.bind(null, hotelId, b.id)} submitLabel="Save changes" aria-label="Change stay">
                <div className="grid gap-4 sm:grid-cols-4">
                  <Field name="checkIn" htmlFor="booking-checkIn" label="Check-in">
                    <Input id="booking-checkIn" name="checkIn" type="date" defaultValue={toIsoDate(b.checkIn)} required />
                  </Field>
                  <Field name="checkOut" htmlFor="booking-checkOut" label="Check-out">
                    <Input id="booking-checkOut" name="checkOut" type="date" defaultValue={toIsoDate(b.checkOut)} required />
                  </Field>
                  <Field name="adults" htmlFor="booking-adults" label="Adults">
                    <Input id="booking-adults" name="adults" type="number" min={1} max={50} defaultValue={b.adults} required />
                  </Field>
                  <Field name="children" htmlFor="booking-children" label="Children">
                    <Input id="booking-children" name="children" type="number" min={0} max={50} defaultValue={b.children} required />
                  </Field>
                </div>
                <Field name="specialRequests" htmlFor="booking-specialRequests" label="Special requests">
                  <Textarea id="booking-specialRequests" name="specialRequests" rows={2} maxLength={1000} defaultValue={b.specialRequests ?? ""} />
                </Field>
              </ActionForm>
            </CardContent>
          </Card>
        </section>
      )}

      <section className="grid gap-3" aria-labelledby="payments-heading">
        <h3 id="payments-heading" className="font-medium">Payments</h3>
        {b.payments.length === 0 ? (
          <p className="text-sm text-muted-foreground">No payments yet.</p>
        ) : (
          <table className="w-full max-w-3xl text-sm" aria-label="Payments">
            <tbody>
              {b.payments.map((p) => (
                <tr key={p.id} className="border-t first:border-t-0">
                  <td className="py-1.5 pr-3">{dateTime.format(p.paidAt ?? p.createdAt)}</td>
                  <td className="py-1.5 pr-3">{PAYMENT_METHODS[p.method]}</td>
                  <td className="py-1.5 pr-3"><Badge variant={p.status === "PAID" ? "secondary" : "outline"}>{p.status.toLowerCase()}</Badge></td>
                  <td className="py-1.5 text-right tabular-nums">{money(Number(p.amount))}</td>
                </tr>
              ))}
            </tbody>
          </table>
        )}
        {/* Keyed by the total so the suggested amount follows a changed stay. */}
        <ActionForm key={total} action={recordPayment.bind(null, hotelId, b.id)} submitLabel="Record payment" submitVariant="outline" resetOnSuccess className="max-w-3xl" footerClassName="sm:col-span-3" aria-label="Record payment">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field name="amount" htmlFor="booking-amount" label={`Amount (${b.currency})`}>
              <Input id="booking-amount" name="amount" type="number" min={0.01} step="0.01" required defaultValue={holdsRooms(b.status) && total > paid ? (total - paid).toFixed(2) : undefined} />
            </Field>
            <Field name="method" htmlFor="booking-method" label="Method">
              <NativeSelect id="booking-method" name="method" defaultValue="CARD">
                {Object.entries(PAYMENT_METHODS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </NativeSelect>
            </Field>
          </div>
        </ActionForm>
      </section>

      <section className="grid gap-2" aria-labelledby="history-heading">
        <h3 id="history-heading" className="font-medium">History</h3>
        {history.length === 0 ? (
          <p className="text-sm text-muted-foreground">No changes recorded in the dashboard.</p>
        ) : (
          <ol className="grid max-w-3xl gap-1 text-sm">
            {history.map((h) => (
              <li key={h.id} className="flex flex-wrap gap-x-2">
                <span className="text-muted-foreground tabular-nums">{dateTime.format(h.createdAt)}</span>
                <span>{describe(h.action, h.diff)}</span>
                <span className="text-muted-foreground">by {h.actor?.name ?? h.actor?.email ?? "someone"}</span>
              </li>
            ))}
          </ol>
        )}
      </section>
    </div>
  );
}

function describe(action: string, diff: unknown) {
  const d = (diff ?? {}) as Record<string, unknown>;
  const label = HISTORY_LABELS[action] ?? action;
  if (action === "status_changed" && typeof d.to === "string" && d.to in BOOKING_STATUS) {
    return `${label} to ${BOOKING_STATUS[d.to as keyof typeof BOOKING_STATUS].label.toLowerCase()}`;
  }
  if ((action === "room_assigned" || action === "room_unassigned") && d.room) return `${label}: ${String(d.room)}`;
  if (action === "updated" && d.to && typeof d.to === "object") {
    const to = d.to as { checkIn: string; checkOut: string };
    return `${label}: ${to.checkIn} to ${to.checkOut}`;
  }
  return label;
}
