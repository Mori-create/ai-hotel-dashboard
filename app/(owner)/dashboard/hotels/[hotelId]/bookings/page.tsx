import type { Metadata } from "next";
import Form from "next/form";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Plus, Search } from "lucide-react";
import { cn } from "cn";
import { BookingStatusBadge } from "@/components/booking-status-badge";
import { NativeSelect } from "@/components/forms";
import { Button, buttonVariants } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { BOOKING_VIEWS, listBookings, parseBookingFilters, type BookingFilters, type BookingView } from "@/lib/booking-data";
import { BOOKING_SOURCE, BOOKING_STATUS } from "@/lib/bookings";
import { formatGuests, formatMoney, formatStayDate, plural } from "@/lib/format";
import { getHotelAccess } from "@/lib/hotel-access";

export const metadata: Metadata = { title: "Bookings" };
export const instant = false;

export default async function BookingsPage({ params, searchParams }: PageProps<"/dashboard/hotels/[hotelId]/bookings">) {
  const { hotelId } = await params;
  const { hotel } = await getHotelAccess(hotelId);
  const filters = parseBookingFilters(await searchParams);
  const data = await listBookings(hotel, filters);

  const base = `/dashboard/hotels/${hotelId}/bookings`;
  const href = (over: Partial<BookingFilters>) => {
    const f = { ...filters, page: 1, ...over };
    const qs = new URLSearchParams();
    if (f.view !== "upcoming") qs.set("view", f.view);
    if (f.status) qs.set("status", f.status);
    if (f.q) qs.set("q", f.q);
    if (f.page > 1) qs.set("page", String(f.page));
    const s = qs.toString();
    return s ? `${base}?${s}` : base;
  };

  return (
    <div className="grid gap-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <nav aria-label="Booking views" className="flex flex-wrap gap-1">
          {(Object.keys(BOOKING_VIEWS) as BookingView[]).map((v) => {
            const count = v in data.counts ? data.counts[v as keyof typeof data.counts] : undefined;
            return (
              <Link
                key={v}
                href={href({ view: v, status: undefined })}
                aria-current={filters.view === v ? "page" : undefined}
                className={buttonVariants({ variant: filters.view === v ? "secondary" : "ghost", size: "sm" })}
              >
                {BOOKING_VIEWS[v]}
                {count !== undefined && <span className="ml-1 tabular-nums text-muted-foreground">{count}</span>}
              </Link>
            );
          })}
        </nav>
        <Link href={`${base}/new`} className={buttonVariants()}>
          <Plus aria-hidden />
          New booking
        </Link>
      </div>

      <Form action={base} className="flex flex-wrap items-end gap-2" aria-label="Search bookings">
        {filters.view !== "upcoming" && <input type="hidden" name="view" value={filters.view} />}
        <div className="grid gap-1">
          <label htmlFor="filter-q" className="text-xs text-muted-foreground">Code, guest name or email</label>
          <Input id="filter-q" name="q" type="search" defaultValue={filters.q} className="w-64" />
        </div>
        <div className="grid gap-1">
          <label htmlFor="filter-status" className="text-xs text-muted-foreground">Status</label>
          <NativeSelect id="filter-status" name="status" defaultValue={filters.status ?? ""} className="w-40">
            <option value="">Any status</option>
            {Object.entries(BOOKING_STATUS).map(([value, s]) => (
              <option key={value} value={value}>{s.label}</option>
            ))}
          </NativeSelect>
        </div>
        <Button type="submit" variant="outline">
          <Search aria-hidden />
          Search
        </Button>
        {(filters.q || filters.status) && (
          <Link href={href({ q: undefined, status: undefined })} className={buttonVariants({ variant: "ghost" })}>Clear</Link>
        )}
      </Form>

      <p className="text-sm text-muted-foreground" role="status">
        {data.total === 0 ? "No bookings match." : `${plural(data.total, "booking")}${data.pages > 1 ? `, page ${filters.page} of ${data.pages}` : ""}.`}
      </p>

      {data.bookings.length > 0 && (
        <div className="overflow-x-auto rounded-xl ring-1 ring-foreground/10">
          <table className="w-full border-collapse text-sm" aria-label="Bookings">
            <thead>
              <tr className="bg-muted/50 text-left">
                <th scope="col" className="px-3 py-2 font-medium">Booking</th>
                <th scope="col" className="px-3 py-2 font-medium">Guest</th>
                <th scope="col" className="px-3 py-2 font-medium">Stay</th>
                <th scope="col" className="px-3 py-2 font-medium">Room</th>
                <th scope="col" className="px-3 py-2 font-medium">Status</th>
                <th scope="col" className="px-3 py-2 text-right font-medium">Total</th>
              </tr>
            </thead>
            <tbody>
              {data.bookings.map((b) => (
                <tr key={b.id} className="border-t hover:bg-muted/30">
                  <td className="px-3 py-2">
                    <Link href={`${base}/${b.id}`} className="font-mono font-medium underline-offset-4 hover:underline">{b.code}</Link>
                    <div className="text-xs text-muted-foreground">{BOOKING_SOURCE[b.source]}</div>
                  </td>
                  <td className="px-3 py-2">
                    {b.guest.firstName} {b.guest.lastName}
                    <div className="text-xs text-muted-foreground">
                      {formatGuests(b.adults, b.children)}
                    </div>
                  </td>
                  <td className={cn("px-3 py-2 whitespace-nowrap", b.checkIn.toISOString().startsWith(data.today) && "font-medium")}>
                    {formatStayDate(b.checkIn)} → {formatStayDate(b.checkOut)}
                    <div className="text-xs text-muted-foreground">{plural(b.nights, "night")}</div>
                  </td>
                  <td className="px-3 py-2">
                    {b.roomCount > 1 && `${b.roomCount} × `}{b.ratePlan.roomType.name}
                    <div className="text-xs text-muted-foreground">
                      {b.roomNumbers.length > 0 ? `Room ${b.roomNumbers.join(", ")}` : "Not assigned"} · {b.ratePlan.name}
                    </div>
                  </td>
                  <td className="px-3 py-2"><BookingStatusBadge status={b.status} /></td>
                  <td className="px-3 py-2 text-right tabular-nums">{formatMoney(b.totalAmount, b.currency, 2)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {data.pages > 1 && (
        <nav aria-label="Pages" className="flex items-center justify-end gap-1">
          {filters.page > 1 && (
            <Link href={href({ page: filters.page - 1 })} className={buttonVariants({ variant: "outline", size: "sm" })}>
              <ChevronLeft aria-hidden />
              Previous
            </Link>
          )}
          {filters.page < data.pages && (
            <Link href={href({ page: filters.page + 1 })} className={buttonVariants({ variant: "outline", size: "sm" })}>
              Next
              <ChevronRight aria-hidden />
            </Link>
          )}
        </nav>
      )}
    </div>
  );
}
