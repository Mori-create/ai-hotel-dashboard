import { describe, expect, it } from "vitest";
import { homeFor } from "./roles";

describe("homeFor", () => {
  it("sends each role to its home", () => {
    expect(homeFor("ADMIN")).toBe("/admin");
    expect(homeFor("OWNER")).toBe("/dashboard");
    expect(homeFor("STAFF")).toBe("/dashboard");
    expect(homeFor("GUEST")).toBe("/");
  });

  it("treats a missing role as a guest", () => {
    expect(homeFor(undefined)).toBe("/");
  });
});
