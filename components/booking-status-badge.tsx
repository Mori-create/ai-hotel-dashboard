import { Badge } from "@/components/ui/badge";
import { BOOKING_STATUS } from "@/lib/bookings";
import type { BookingStatus } from "@/lib/generated/prisma/enums";

export function BookingStatusBadge({ status }: { status: BookingStatus }) {
  const s = BOOKING_STATUS[status];
  return <Badge variant={s.variant}>{s.label}</Badge>;
}
