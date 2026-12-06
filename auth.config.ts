import type { NextAuthConfig } from "next-auth";
import type { Role } from "@/lib/generated/prisma/enums";

// Shared, database-free Auth.js config. The proxy uses only this file so it
// never loads Prisma; auth.ts adds the adapter and providers on top.
export const authConfig = {
  // Credentials sign-in requires JWT sessions. The role travels in the token so
  // the proxy can make routing decisions without a database call.
  session: { strategy: "jwt" },
  pages: { signIn: "/login" },
  providers: [],
  callbacks: {
    jwt({ token, user }) {
      if (user) {
        token.id = user.id as string;
        token.role = (user as { role?: Role }).role ?? "GUEST";
      }
      return token;
    },
    session({ session, token }) {
      session.user.id = token.id;
      session.user.role = token.role;
      return session;
    },
  },
} satisfies NextAuthConfig;
