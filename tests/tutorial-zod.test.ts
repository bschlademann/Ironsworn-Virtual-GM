import { describe, expect, test } from "vitest";
import { z } from "zod";

const DieSchema = z.number().int().min(1).max(6);
const RankSchema = z.enum([
  "troublesome",
  "dangerous",
  "formidable",
  "extreme",
  "epic",
]);
const TrackSchema = z.object({
  rank: RankSchema.nullable(),
  ticks: z.number().int().min(0).max(40),
});

describe("zod schema tutorial tests", () => {
  test("T2-C1 — DieSchema.parse(3) parses as 3", () => {
    expect(DieSchema.parse(3)).toBe(3);
  });

  test("T2-C2 — DieSchema.parse(7) throws", () => {
    expect(() => DieSchema.parse(7)).toThrow();
  });

  test("T2-C3 — DieSchema.parse(2.5) throws", () => {
    expect(() => DieSchema.parse(2.5)).toThrow();
  });

  test("T2-C4 — DieSchema.safeParse(7) rejects with code:'too_big'", () => {
    const result = DieSchema.safeParse(7);
    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues).toHaveLength(1);
      expect(result.error.issues[0]).toMatchObject({
        code: "too_big",
        maximum: 6,
        path: [],
      });
    }
  });

  test("DieSchema.safeParse(0) rejects with code:'too_small'", () => {
    const result = DieSchema.safeParse(0);
    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues).toHaveLength(1);
      expect(result.error.issues[0]).toMatchObject({
        code: "too_small",
        minimum: 1,
        path: [],
      });
    }
  });

  test("DieSchema.safeParse(2.5) rejects with code:'invalid_type'", () => {
    const result = DieSchema.safeParse(2.5);
    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues).toHaveLength(1);
      expect(result.error.issues[0]).toMatchObject({
        code: "invalid_type",
        expected: "int",
        path: [],
      });
    }
  });

  test("DieSchema.safeParse('3') rejects with code:'invalid_type'", () => {
    const result = DieSchema.safeParse("3");
    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues).toHaveLength(1);
      expect(result.error.issues[0]).toMatchObject({
        code: "invalid_type",
        expected: "number",
        path: [],
      });
    }
  });

  test("T2-C5 — expect(DieSchema.safeParse(4)) succeeds", () => {
    expect(DieSchema.safeParse(4).success).toBe(true);
  });

  test('T2-C6 — RankSchema accepts "troublesome"', () => {
    expect(RankSchema.parse("troublesome")).toBe("troublesome");
  });

  test('T2-C7 — RankSchema rejects "lethal"', () => {
    expect(() => RankSchema.parse("lethal")).toThrow();
  });

  test('RankSchema rejects "lethal" with code: "invalid_value"', () => {
    const result = RankSchema.safeParse("lethal");
    expect(result.success).toBe(false);

    if (!result.success) {
      expect(result.error.issues.length).toBe(1);
      expect(result.error.issues[0]).toMatchObject({
        code: "invalid_value",
        values: ["troublesome", "dangerous", "formidable", "extreme", "epic"],
        path: [],
      });
    }
  });

  test('T2-C8 — TrackSchema accepts both { rank: "dangerous", ticks: 12 } and { rank: null, ticks: 0 }', () => {
    expect(
      TrackSchema.safeParse({ rank: "dangerous", ticks: 12 }).success,
    ).toBe(true);
    expect(TrackSchema.safeParse({ rank: null, ticks: 0 }).success).toBe(true);
  });

  test('T2-C9 — TrackSchema rejects both { rank: "dangerous", ticks: 41 } and { rank: "dangerous" } (missing field)', () => {
    expect(
      TrackSchema.safeParse({ rank: "dangerous", ticks: 41 }).success,
    ).toBe(false);
    expect(TrackSchema.safeParse({ rank: "dangerous" }).success).toBe(false);
  });

  test("T2-C10 — z.infer derives Track type from TrackSchema", () => {
    type Track = z.infer<typeof TrackSchema>;
    const t: Track = TrackSchema.parse({ rank: null, ticks: 4 });
    expect(t.ticks).toBe(4);
  });
});
