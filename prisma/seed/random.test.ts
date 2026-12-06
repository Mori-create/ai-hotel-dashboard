import { describe, expect, it } from "vitest";
import { createRandom } from "./random";

// The demo dataset relies on this generator being deterministic for a given seed.
describe("createRandom", () => {
  it("produces the same sequence for the same seed", () => {
    const a = createRandom(42);
    const b = createRandom(42);
    expect(Array.from({ length: 20 }, a.next)).toEqual(Array.from({ length: 20 }, b.next));
  });

  it("produces different sequences for different seeds", () => {
    expect(createRandom(1).next()).not.toBe(createRandom(2).next());
  });

  it("keeps values in range", () => {
    const r = createRandom(7);
    for (let i = 0; i < 2000; i++) {
      const x = r.next();
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
      const n = r.int(3, 5);
      expect(n).toBeGreaterThanOrEqual(3);
      expect(n).toBeLessThanOrEqual(5);
      expect(Number.isInteger(n)).toBe(true);
    }
  });

  it("sample returns k distinct items from the input", () => {
    const r = createRandom(9);
    const items = ["a", "b", "c", "d", "e"];
    const picked = r.sample(items, 3);
    expect(picked).toHaveLength(3);
    expect(new Set(picked).size).toBe(3);
    picked.forEach((p) => expect(items).toContain(p));
  });

  it("weighted follows the weights roughly", () => {
    const r = createRandom(11);
    let heavy = 0;
    const runs = 10_000;
    for (let i = 0; i < runs; i++) if (r.weighted([["heavy", 9], ["light", 1]] as const) === "heavy") heavy++;
    expect(heavy / runs).toBeGreaterThan(0.87);
    expect(heavy / runs).toBeLessThan(0.93);
  });

  it("exp has roughly the requested mean", () => {
    const r = createRandom(13);
    let sum = 0;
    const runs = 20_000;
    for (let i = 0; i < runs; i++) sum += r.exp(3);
    expect(sum / runs).toBeGreaterThan(2.85);
    expect(sum / runs).toBeLessThan(3.15);
  });
});
