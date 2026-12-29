import { test, expect } from "vitest";
import { createMomentum, adjustMomentum, burnMomentum, actionDieCancelled } from "../src/domain/momentum";
import { deepFreeze } from "./helpers";

test("reference A5: createMomentum computes starting +2, max, reset from debility count", () => {
  expect(createMomentum()).toEqual({ current: 2, max: 10, reset: 2 });
  expect(createMomentum(0)).toEqual({ current: 2, max: 10, reset: 2 });
  expect(createMomentum(1)).toEqual({ current: 2, max: 9, reset: 1 });
  expect(createMomentum(2)).toEqual({ current: 2, max: 8, reset: 0 });
  expect(createMomentum(3)).toEqual({ current: 2, max: 7, reset: 0 });
  expect(createMomentum(5)).toEqual({ current: 2, max: 5, reset: 0 });
  // If max drops below starting 2, current is capped at max.
  expect(createMomentum(9)).toEqual({ current: 1, max: 1, reset: 0 });
});

test("reference A5: adjustMomentum clamps to [-6, max], flags setback only at -6 with further loss", () => {
  const base = deepFreeze({ current: 8, max: 10, reset: 2 });
  const high = adjustMomentum(base, 5);
  expect(high).toEqual({ current: 10, max: 10, reset: 2, setback: false });
  expect(high).not.toBe(base);
  expect(base.current).toBe(8);

  // Moving from above -6 down to -6 is NOT yet a setback.
  const toMin = adjustMomentum({ current: -4, max: 10, reset: 2 }, -5);
  expect(toMin).toEqual({ current: -6, max: 10, reset: 2, setback: false });

  // Already at -6 and losing more -> Face a Setback (current stays -6).
  for (const delta of [-1, -2, -10]) {
    const setback = adjustMomentum({ current: -6, max: 10, reset: 2 }, delta);
    expect(setback.current).toBe(-6);
    expect(setback.setback).toBe(true);
  }

  // At -6 with delta 0 or positive -> NOT a setback.
  expect(adjustMomentum({ current: -6, max: 10, reset: 2 }, 0).setback).toBe(false);
  const recover = adjustMomentum({ current: -6, max: 10, reset: 2 }, 2);
  expect(recover).toEqual({ current: -4, max: 10, reset: 2, setback: false });

  // max and reset are copied unchanged, never recalculated from debilities.
  const customMax = adjustMomentum({ current: 1, max: 9, reset: 1 }, 10);
  expect(customMax).toEqual({ current: 9, max: 9, reset: 1, setback: false });
});

test("reference A5: burnMomentum cancels dice strictly below current, resets current, rejects current <= 0", () => {
  // Rulebook example: current 6 vs dice [5, 8] cancels only 5.
  const exampleState = deepFreeze({ current: 6, max: 10, reset: 2 });
  const example = burnMomentum(exampleState, [5, 8]);
  expect(example.cancelled).toEqual([true, false]);
  expect(example.stateAfter).toEqual({ current: 2, max: 10, reset: 2 });
  expect(example.stateAfter).not.toBe(exampleState);
  expect(exampleState.current).toBe(6);

  // Boundary: die === current is NOT cancelled (5 < 5 false, 6 < 5 false).
  expect(burnMomentum({ current: 5, max: 10, reset: 2 }, [5, 6]).cancelled).toEqual([false, false]);
  expect(burnMomentum({ current: 7, max: 10, reset: 2 }, [6, 7]).cancelled).toEqual([true, false]);

  // High burn cancels both; reset comes from state.reset (including reset 0 or 1).
  const burnNine = burnMomentum({ current: 9, max: 10, reset: 2 }, [5, 8]);
  expect(burnNine.cancelled).toEqual([true, true]);
  expect(burnNine.stateAfter.current).toBe(2);

  const burnWithDebilility = burnMomentum({ current: 4, max: 9, reset: 1 }, [2, 6]);
  expect(burnWithDebilility.cancelled).toEqual([true, false]);
  expect(burnWithDebilility.stateAfter).toEqual({ current: 1, max: 9, reset: 1 });

  const burnToZeroReset = burnMomentum({ current: 3, max: 8, reset: 0 }, [9, 10]);
  expect(burnToZeroReset.cancelled).toEqual([false, false]); // neither die < 3, still resets to 0!
  expect(burnToZeroReset.stateAfter).toEqual({ current: 0, max: 8, reset: 0 });

  // current <= 0: burning is forbidden, nothing cancelled, current unchanged.
  for (const current of [0, -1, -6]) {
    const s = deepFreeze({ current, max: 10, reset: 2 });
    const res = burnMomentum(s, [1, 2]);
    expect(res.cancelled).toEqual([false, false]);
    expect(res.stateAfter).toEqual({ current, max: 10, reset: 2 });
    expect(res.stateAfter).not.toBe(s);
  }
});

test("reference A5: actionDieCancelled triggers only on negative momentum matching the action die", () => {
  expect(actionDieCancelled({ current: -2, max: 10, reset: 2 }, 2)).toBe(true);
  expect(actionDieCancelled({ current: -2, max: 10, reset: 2 }, 3)).toBe(false);
  expect(actionDieCancelled({ current: -2, max: 10, reset: 2 }, 1)).toBe(false);
  expect(actionDieCancelled({ current: -6, max: 10, reset: 2 }, 6)).toBe(true);
  expect(actionDieCancelled({ current: -10, max: 10, reset: 2 }, 10)).toBe(true);

  // Non-negative momentum never cancels the action die.
  expect(actionDieCancelled({ current: 0, max: 10, reset: 2 }, 2)).toBe(false);
  expect(actionDieCancelled({ current: 0, max: 10, reset: 2 }, 0)).toBe(false);
  expect(actionDieCancelled({ current: 3, max: 10, reset: 2 }, 3)).toBe(false);
});
