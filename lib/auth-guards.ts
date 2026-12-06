import "server-only";
import { redirect } from "next/navigation";
import { auth } from "@/auth";
import type { Role } from "@/lib/generated/prisma/enums";

/** Use in server components, layouts and server actions. Redirects if not allowed. */
export async function requireRole(...roles: Role[]) {
  const session = await auth();
  if (!session?.user) redirect("/login");
  if (roles.length && !roles.includes(session.user.role)) redirect("/");
  return session.user;
}
