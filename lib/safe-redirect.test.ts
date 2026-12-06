import { describe, expect, it } from "vitest";
import { safeRedirectPath } from "./safe-redirect";

describe("safeRedirectPath", () => {
  it.each([
    ["/dashboard", "/dashboard"],
    ["/admin", "/admin"],
    ["/dashboard?tab=bookings#today", "/dashboard?tab=bookings#today"],
    ["/dashboard/../admin", "/admin"],
  ])("keeps same-site path %s", (input, expected) => {
    expect(safeRedirectPath(input)).toBe(expected);
  });

  it.each([
    ["protocol-relative", "//evil.com"],
    ["backslash trick", "/\\evil.com"],
    ["absolute URL", "https://evil.com/dashboard"],
    ["javascript URL", "javascript:alert(1)"],
    ["tab-smuggled slash", "/\t/evil.com"],
    ["newline-smuggled slash", "/\n/evil.com"],
    ["relative path", "dashboard"],
    ["empty string", ""],
  ])("rejects %s", (_label, input) => {
    expect(safeRedirectPath(input)).toBe("/login");
  });

  it("rejects non-strings and honours a custom fallback", () => {
    expect(safeRedirectPath(null)).toBe("/login");
    expect(safeRedirectPath(undefined, "/")).toBe("/");
    expect(safeRedirectPath(42, "/home")).toBe("/home");
  });
});
