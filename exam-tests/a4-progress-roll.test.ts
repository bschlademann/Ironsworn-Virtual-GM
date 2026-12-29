import { test, expect } from "vitest";
import { progressRoll, compareToChallenge, isMatch } from "../src/domain/roll";
import { filledBoxes } from "../src/domain/ranks";

test("reference A4: progressRoll compares progressScore directly against challenge dice", () => {
  const ex = progressRoll({ progressScore: 6, challengeDice: [4, 6] });
  expect(ex.score).toBe(6);
  expect(ex.outcome).toBe("weak_hit");
  expect(ex.match).toBe(false);
  expect(ex.challengeDice).toEqual([4, 6]);

  expect(progressRoll({ progressScore: 7, challengeDice: [4, 6] }).outcome).toBe("strong_hit");
  expect(progressRoll({ progressScore: 3, challengeDice: [4, 6] }).outcome).toBe("miss");

  const double = progressRoll({ progressScore: 6, challengeDice: [5, 5] });
  expect(double.outcome).toBe("strong_hit");
  expect(double.match).toBe(true);
});

test("reference A4: progressRoll matches oracle for all progress scores 0..10 and all challenge dice", () => {
  for (let progressScore = 0; progressScore <= 10; progressScore++) {
    for (let d1 = 1; d1 <= 10; d1++) {
      for (let d2 = 1; d2 <= 10; d2++) {
        const res = progressRoll({ progressScore, challengeDice: [d1, d2] });
        const expectedOutcome =
          progressScore > d1 && progressScore > d2
            ? "strong_hit"
            : progressScore > d1 || progressScore > d2
              ? "weak_hit"
              : "miss";
        expect(res.score).toBe(progressScore);
        expect(res.outcome).toBe(expectedOutcome);
        expect(res.outcome).toBe(compareToChallenge(progressScore, [d1, d2]));
        expect(res.match).toBe(d1 === d2);
        expect(res.match).toBe(isMatch([d1, d2]));
      }
    }
  }
});

test("reference A4: integrates with filledBoxes and ignores momentum completely (arity 1)", () => {
  const boxes = filledBoxes({ rank: "dangerous", ticks: 26 } as never);
  expect(boxes).toBe(6);
  expect(progressRoll({ progressScore: boxes, challengeDice: [4, 6] }).score).toBe(6);

  // Arity: exactly one parameter (input object only — no momentum parameter).
  expect(progressRoll.length).toBe(1);

  // Even if a caller sneaks a momentum property into the runtime object, it is ignored.
  const withSneakyMomentum = progressRoll({
    progressScore: 5,
    challengeDice: [3, 8],
    momentum: 10,
  } as never);
  expect(withSneakyMomentum.score).toBe(5);
  expect(withSneakyMomentum.outcome).toBe("weak_hit");

  const negativeMomentumIgnored = progressRoll({
    progressScore: 8,
    challengeDice: [4, 7],
    momentum: -5,
  } as never);
  expect(negativeMomentumIgnored.score).toBe(8);
  expect(negativeMomentumIgnored.outcome).toBe("strong_hit");
});
