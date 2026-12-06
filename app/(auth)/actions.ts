"use server";

import bcrypt from "bcryptjs";
import { AuthError } from "next-auth";
import { redirect } from "next/navigation";
import { signIn, signOut } from "@/auth";
import { db } from "@/lib/db";
import { homeFor } from "@/lib/roles";
import { safeRedirectPath } from "@/lib/safe-redirect";
import { loginSchema, registerSchema } from "@/lib/validation/auth";

export type FormState = { error?: string; fieldErrors?: Record<string, string[]> } | undefined;

export async function loginAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = loginSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  try {
    // redirect: false so we choose the destination below (signIn sets the cookie either way).
    await signIn("credentials", { email: parsed.data.email, password: parsed.data.password, redirect: false });
  } catch (error) {
    if (error instanceof AuthError) return { error: "Incorrect email or password." };
    throw error;
  }

  // Go straight to the requested page or the role's home. Redirecting back to
  // /login and relying on the proxy to forward doesn't work from a server
  // action: the router treats a redirect to the current page as a refresh.
  const user = await db.user.findUnique({
    where: { email: parsed.data.email.toLowerCase() },
    select: { role: true },
  });
  redirect(safeRedirectPath(formData.get("callbackUrl"), homeFor(user?.role)));
}

export async function registerAction(_prev: FormState, formData: FormData): Promise<FormState> {
  const parsed = registerSchema.safeParse(Object.fromEntries(formData));
  if (!parsed.success) return { fieldErrors: parsed.error.flatten().fieldErrors };

  const email = parsed.data.email.toLowerCase();
  const existing = await db.user.findUnique({ where: { email } });
  if (existing) return { fieldErrors: { email: ["An account with this email already exists."] } };

  // Self sign-up is for hotel owners listing properties. Staff are invited by
  // owners and admins are created with the seed script (later steps).
  await db.user.create({
    data: {
      name: parsed.data.name,
      email,
      passwordHash: await bcrypt.hash(parsed.data.password, 12),
      role: "OWNER",
    },
  });

  try {
    await signIn("credentials", { email, password: parsed.data.password, redirectTo: "/dashboard" });
  } catch (error) {
    if (error instanceof AuthError) return { error: "Account created, but sign-in failed. Try logging in." };
    throw error;
  }
}

export async function googleSignInAction() {
  await signIn("google", { redirectTo: "/login" });
}

export async function signOutAction() {
  await signOut({ redirectTo: "/login" });
}
