import { test, expect } from "vitest";
import { OutcomeSchema, compareToChallenge, isMatch, actionRoll } from "../src/domain/roll";

// Independent reference oracle from the rulebook (p. 8–10): ties go to the challenge.
function oracleOutcome(score: number, dice: readonly [number, number]): "strong_hit" | "weak_hit" | "miss" {
  const [d1, d2] = dice;
  if (score > d1 && score > d2) return "strong_hit";
  if (score > d1 || score > d2) return "weak_hit";
  return "miss";
}

test("reference A3: OutcomeSchema enumerates strong_hit, weak_hit, miss only", () => {
  for (const o of ["strong_hit", "weak_hit", "miss"]) {
    expect(OutcomeSchema.safeParse(o).success).toBe(true);
  }
  for (const bad of ["hit", "critical", "STRONG_HIT", "", null, 1]) {
    expect(OutcomeSchema.safeParse(bad).success).toBe(false);
  }
});

test("reference A3: compareToChallenge matches rulebook for all scores 0..12 and all challenge dice 1..10", () => {
  for (let score = 0; score <= 12; score++) {
    for (let d1 = 1; d1 <= 10; d1++) {
      for (let d2 = 1; d2 <= 10; d2++) {
        expect(compareToChallenge(score, [d1, d2])).toBe(oracleOutcome(score, [d1, d2]));
      }
    }
  }
});

test("reference A3: isMatch detects doubles independently of outcome", () => {
  for (let d1 = 1; d1 <= 10; d1++) {
    for (let d2 = 1; d2 <= 10; d2++) {
      expect(isMatch([d1, d2])).toBe(d1 === d2);
    }
  }
});

test("reference A3: actionRoll computes min(10, die + stat + adds), ties to challenge, match flag", () => {
  // Rulebook p. 9 example: action die 3 + iron 2 + adds 1 = 6 vs [4, 8] -> weak hit.
  const example = actionRoll({ actionDie: 3, stat: 2, adds: 1, challengeDice: [4, 8] });
  expect(example.score).toBe(6);
  expect(example.outcome).toBe("weak_hit");
  expect(example.match).toBe(false);
  expect(example.challengeDice).toEqual([4, 8]);

  // Score cap at 10 (10 is NOT higher than a 10 challenge die).
  const capped = actionRoll({ actionDie: 6, stat: 3, adds: 5, challengeDice: [9, 10] });
  expect(capped.score).toBe(10);
  expect(capped.outcome).toBe("weak_hit");

  const cappedVsTens = actionRoll({ actionDie: 10, stat: 4, adds: 2, challengeDice: [10, 10] });
  expect(cappedVsTens.score).toBe(10);
  expect(cappedVsTens.outcome).toBe("miss");
  expect(cappedVsTens.match).toBe(true);

  // adds defaults to 0.
  const noAdds = actionRoll({ actionDie: 3, stat: 2, challengeDice: [4, 8] });
  expect(noAdds.score).toBe(5);
  expect(noAdds.outcome).toBe(compareToChallenge(5, [4, 8]));

  // Negative adds (e.g. negative momentum penalty) reduce score.
  const penalized = actionRoll({ actionDie: 6, stat: 3, adds: -4, challengeDice: [4, 5] });
  expect(penalized.score).toBe(5);
  expect(penalized.outcome).toBe("weak_hit");

  // Match can coincide with strong hit or miss.
  expect(actionRoll({ actionDie: 4, stat: 5, challengeDice: [7, 7] })).toMatchObject({
    score: 9,
    outcome: "strong_hit",
    match: true,
  });
  expect(actionRoll({ actionDie: 3, stat: 2, challengeDice: [5, 5] })).toMatchObject({
    score: 5,
    outcome: "miss",
    match: true,
  });
});

test("reference A3: actionRoll agrees with compareToChallenge across a broad deterministic matrix and does not mutate dice", () => {
  const diceSamples: Array<[number, number]> = [
    [1, 1], [1, 10], [5, 5], [5, 6], [7, 7], [10, 10], [2, 9], [8, 3],
  ];
  for (const actionDie of [1, 3, 6, 10]) {
    for (const stat of [1, 2, 3, 4]) {
      for (const adds of [0, 1, -2]) {
        for (const pair of diceSamples) {
          const dice: [number, number] = [pair[0], pair[1]];
          const snapshot = [dice[0], dice[1]];
          const res = actionRoll({ actionDie, stat, adds, challengeDice: dice });
          const expectedScore = Math.min(10, actionDie + stat + adds);
          expect(res.score).toBe(expectedScore);
          expect(res.outcome).toBe(oracleOutcome(expectedScore, pair));
          expect(res.match).toBe(pair[0] === pair[1]);
          expect(dice).toEqual(snapshot);
        }
      }
    }
  }
});
