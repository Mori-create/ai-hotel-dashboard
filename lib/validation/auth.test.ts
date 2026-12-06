import { describe, expect, it } from "vitest";
import { loginSchema, registerSchema } from "./auth";

describe("loginSchema", () => {
  it("accepts an email and any non-empty password", () => {
    expect(loginSchema.safeParse({ email: "a@example.com", password: "x" }).success).toBe(true);
  });

  it("rejects a bad email or empty password with field messages", () => {
    const result = loginSchema.safeParse({ email: "nope", password: "" });
    expect(result.success).toBe(false);
    const errors = result.error!.flatten().fieldErrors;
    expect(errors.email?.[0]).toBe("Enter a valid email");
    expect(errors.password?.[0]).toBe("Enter your password");
  });
});

describe("registerSchema", () => {
  const valid = { name: "Maya Fernando", email: "maya@example.com", password: "long-enough" };

  it("accepts valid input and trims the name", () => {
    const result = registerSchema.safeParse({ ...valid, name: "  Maya Fernando  " });
    expect(result.success && result.data.name).toBe("Maya Fernando");
  });

  it.each([
    ["short name", { name: "M" }, "name"],
    ["whitespace-only name", { name: "   " }, "name"],
    ["invalid email", { email: "maya@" }, "email"],
    ["short password", { password: "1234567" }, "password"],
    // bcrypt ignores bytes past 72, so longer passwords are rejected rather than silently truncated
    ["password over 72 chars", { password: "x".repeat(73) }, "password"],
  ])("rejects %s", (_label, override, field) => {
    const result = registerSchema.safeParse({ ...valid, ...override });
    expect(result.success).toBe(false);
    expect(result.error!.flatten().fieldErrors).toHaveProperty(field);
  });
});
