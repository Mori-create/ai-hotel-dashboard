import "server-only";
import { db } from "@/lib/db";
import type { Prisma } from "@/lib/generated/prisma/client";

type AuditEntry = {
  actorId: string;
  hotelId: string | null;
  entity: string;
  entityId: string;
  action: string;
  diff?: Prisma.InputJsonValue;
};

/** Records who changed what. Pass `tx` to write inside a transaction. */
export function audit(entry: AuditEntry, tx: Pick<typeof db, "auditLog"> = db) {
  return tx.auditLog.create({ data: entry });
}
