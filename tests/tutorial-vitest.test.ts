import { describe, expect, test } from "vitest";

describe("Vitest basics", () => {
  test("1 + 1 = 2", () => {
    expect(1 + 1).toBe(2);
  });

  test("0.4 * 10 = 4", () => {
    expect(0.4 * 10).toBe(4);
  });

  test("each i is >= 0 and <= 4", () => {
    for (let i = 0; i <= 4; i++) {
      expect(i).toBeGreaterThanOrEqual(0);
      expect(i).toBeLessThanOrEqual(4);
    }
  });

  test("1 is 1", () => {
    expect(1).toBe(1);
  });

  test("throw error", () => {
    expect(() => {
      throw new Error("nope");
    }).toThrow("nope");
  });
});
