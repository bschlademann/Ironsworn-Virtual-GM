import { test, expect } from "vitest";
import {
  ChallengeRankSchema,
  TICKS_PER_BOX,
  TRACK_BOXES,
  MAX_TICKS,
  filledBoxes,
  markProgress,
} from "../src/domain/ranks";
import { deepFreeze } from "./helpers";

test("reference A2: ChallengeRankSchema accepts the five Ironsworn ranks and nothing else", () => {
  const ranks = ["troublesome", "dangerous", "formidable", "extreme", "epic"] as const;
  for (const rank of ranks) {
    expect(ChallengeRankSchema.parse(rank)).toBe(rank);
    expect(ChallengeRankSchema.safeParse(rank).success).toBe(true);
  }
  for (const bad of ["lethal", "easy", "Troublesome", "", null, undefined, 1, {}]) {
    expect(ChallengeRankSchema.safeParse(bad).success).toBe(false);
  }
  expect(() => ChallengeRankSchema.parse("lethal")).toThrow();
});

test("reference A2: track constants match rulebook progress tracks (10 boxes, 4 ticks each)", () => {
  expect(TICKS_PER_BOX).toBe(4);
  expect(TRACK_BOXES).toBe(10);
  expect(MAX_TICKS).toBe(40);
});

test("reference A2: markProgress increments match rulebook p. 100 (12, 8, 4, 2, 1) and Bond 1", () => {
  const expectedIncrements: Array<[string | null, number]> = [
    ["troublesome", 12],
    ["dangerous", 8],
    ["formidable", 4],
    ["extreme", 2],
    ["epic", 1],
    [null, 1],
  ];

  for (const [rank, inc] of expectedIncrements) {
    const start = { rank, ticks: 0 } as { rank: typeof rank; ticks: number };
    const next = markProgress(start as never);
    expect(next.ticks).toBe(inc);
    expect(next.rank).toBe(rank);
    expect(next).not.toBe(start);

    // Also verify non-zero starting offsets.
    const startAt3 = { rank, ticks: 3 } as never;
    expect(markProgress(startAt3).ticks).toBe(Math.min(40, 3 + inc));
    expect(markProgress(startAt3).rank).toBe(rank);
  }
});

test("reference A2: markProgress clamps at MAX_TICKS (40), never exceeds it, never goes negative", () => {
  expect(markProgress({ rank: "troublesome", ticks: 37 } as never).ticks).toBe(40);
  expect(markProgress({ rank: "troublesome", ticks: 29 } as never).ticks).toBe(40);
  expect(markProgress({ rank: "dangerous", ticks: 35 } as never).ticks).toBe(40);
  expect(markProgress({ rank: "epic", ticks: 39 } as never).ticks).toBe(40);
  expect(markProgress({ rank: null, ticks: 40 } as never).ticks).toBe(40);
  expect(markProgress({ rank: null, ticks: 40 } as never).rank).toBe(null);
});

test("reference A2: markProgress never mutates input and filledBoxes counts full 4-tick boxes", () => {
  const original = deepFreeze({ rank: "dangerous" as const, ticks: 7 });
  const next = markProgress(original as never);
  expect(original.ticks).toBe(7);
  expect(next.ticks).toBe(15);
  expect(next).not.toBe(original);

  expect(filledBoxes({ rank: "dangerous", ticks: 0 } as never)).toBe(0);
  expect(filledBoxes({ rank: "dangerous", ticks: 3 } as never)).toBe(0);
  expect(filledBoxes({ rank: "dangerous", ticks: 4 } as never)).toBe(1);
  expect(filledBoxes({ rank: "dangerous", ticks: 15 } as never)).toBe(3);
  expect(filledBoxes({ rank: null, ticks: 40 } as never)).toBe(10);
  expect(filledBoxes({ rank: "epic", ticks: 39 } as never)).toBe(9);
});
