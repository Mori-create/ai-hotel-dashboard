import type { Role } from "@/lib/generated/prisma/enums";

/** Where each role lands after signing in. */
export function homeFor(role: Role | undefined) {
  if (role === "ADMIN") return "/admin";
  if (role === "OWNER" || role === "STAFF") return "/dashboard";
  return "/";
}
