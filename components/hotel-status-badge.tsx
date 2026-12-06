import { Badge } from "@/components/ui/badge";
import type { HotelStatus } from "@/lib/generated/prisma/enums";

const statuses: Record<HotelStatus, { label: string; variant: "default" | "secondary" | "outline" | "destructive" }> = {
  ACTIVE: { label: "Live", variant: "default" },
  PENDING_REVIEW: { label: "Awaiting approval", variant: "secondary" },
  DRAFT: { label: "Draft", variant: "outline" },
  SUSPENDED: { label: "Suspended", variant: "destructive" },
};

export function HotelStatusBadge({ status }: { status: HotelStatus }) {
  const s = statuses[status];
  return <Badge variant={s.variant}>{s.label}</Badge>;
}
