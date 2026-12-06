import NextAuth from "next-auth";
import { NextResponse } from "next/server";
import { authConfig } from "@/auth.config";
import { homeFor } from "@/lib/roles";

const { auth } = NextAuth(authConfig);

// Optimistic route protection based on the JWT session (no DB call).
// Real authorization is enforced again on the server with lib/auth-guards.ts.
export const proxy = auth((req) => {
  const { pathname } = req.nextUrl;
  const user = req.auth?.user;

  const isAuthPage = pathname === "/login" || pathname === "/register";
  const isAdminArea = pathname.startsWith("/admin");
  const isDashboard = pathname.startsWith("/dashboard");

  if (isAuthPage && user) {
    return NextResponse.redirect(new URL(homeFor(user.role), req.url));
  }

  if ((isAdminArea || isDashboard) && !user) {
    const login = new URL("/login", req.url);
    login.searchParams.set("callbackUrl", pathname);
    return NextResponse.redirect(login);
  }

  if (isAdminArea && user?.role !== "ADMIN") {
    return NextResponse.redirect(new URL(homeFor(user?.role), req.url));
  }

  if (isDashboard && user?.role === "GUEST") {
    return NextResponse.redirect(new URL("/", req.url));
  }

  return NextResponse.next();
});

export const config = {
  matcher: ["/admin/:path*", "/dashboard/:path*", "/login", "/register"],
};
