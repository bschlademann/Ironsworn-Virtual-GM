import { test, expect } from "vitest";
import { payThePrice } from "../src/domain/pay-the-price";

const TABLE: Array<{ min: number; max: number; tag: string }> = [
  { min: 3, max: 5, tag: "A person or community you trusted loses faith in you, or acts against you" },
  { min: 6, max: 9, tag: "A person or community you care about is exposed to danger" },
  { min: 10, max: 16, tag: "You are separated from something or someone" },
  { min: 17, max: 23, tag: "Your action has an unintended effect" },
  { min: 24, max: 32, tag: "Something of value is lost or destroyed" },
  { min: 33, max: 41, tag: "The current situation worsens" },
  { min: 42, max: 50, tag: "A new danger or foe is revealed" },
  { min: 51, max: 59, tag: "It causes a delay or puts you at a disadvantage" },
  { min: 60, max: 68, tag: "It is harmful" },
  { min: 69, max: 77, tag: "It is stressful" },
  { min: 78, max: 85, tag: "A surprising development complicates your quest" },
  { min: 86, max: 90, tag: "It wastes resources" },
  { min: 91, max: 94, tag: "It forces you to act against your best intentions" },
  { min: 95, max: 98, tag: "A friend, companion, or ally is put in harm's way (or you are, if alone)" },
];

const DREADFUL = "A dreadful, quest-changing event";
const FALLBACK = "The current situation worsens";

function rowTag(n: number): string {
  const row = TABLE.find((r) => n >= r.min && n <= r.max);
  if (!row) throw new Error(`No table row for ${n}`);
  return row.tag;
}

test("reference A6: every roll 3..98 maps to the exact canonical rulebook string (all boundaries + interiors)", () => {
  for (let n = 3; n <= 98; n++) {
    const result = payThePrice([n]);
    expect(result.tag, `roll ${n}`).toBe(rowTag(n));
    expect(result.rolls, `rolls for ${n}`).toEqual([n]);
  }
  // Spot-check exact straight apostrophe and no trailing period in the 95-98 tag.
  expect(rowTag(95).includes("harm's way")).toBe(true);
  expect(payThePrice([98]).tag.endsWith(".")).toBe(false);
});

test("reference A6: 1-2 worsens the next non-1-2 result and records consumed rolls in order", () => {
  expect(payThePrice([33])).toEqual({ tag: "The current situation worsens", rolls: [33] });
  expect(payThePrice([1, 42])).toEqual({
    tag: "A new danger or foe is revealed (worsened)",
    rolls: [1, 42],
  });
  expect(payThePrice([2, 60])).toEqual({ tag: "It is harmful (worsened)", rolls: [2, 60] });
  expect(payThePrice([2, 3])).toEqual({
    tag: `${rowTag(3)} (worsened)`,
    rolls: [2, 3],
  });
  expect(payThePrice([1, 98])).toEqual({
    tag: `${rowTag(98)} (worsened)`,
    rolls: [1, 98],
  });
});

test("reference A6: repeated 1-2 produces the dreadful tag, consumes exactly two 1-2s, never appends (worsened)", () => {
  for (const pair of [[1, 1], [1, 2], [2, 1], [2, 2]]) {
    expect(payThePrice(pair)).toEqual({ tag: DREADFUL, rolls: pair });
  }
  // No third recursion: trailing values stay unconsumed.
  expect(payThePrice([1, 1, 42])).toEqual({ tag: DREADFUL, rolls: [1, 1] });
  expect(payThePrice([1, 2, 1, 1, 42])).toEqual({ tag: DREADFUL, rolls: [1, 2] });

  // 1-2 worsening a 99 whose base is dreadful still never appends "(worsened)" to dreadful.
  const innerDreadfulWorsened = payThePrice([1, 99, 1, 1, 1, 1]);
  expect(innerDreadfulWorsened.tag).toBe(DREADFUL);
  expect(innerDreadfulWorsened.rolls).toEqual([1, 99, 1, 1, 1, 1]);
});

test("reference A6: 99-100 rolls two sub-outcomes, joins with ' | ' or escalates identical bases", () => {
  expect(payThePrice([99, 40, 60])).toEqual({
    tag: "The current situation worsens | It is harmful",
    rolls: [99, 40, 60],
  });
  expect(payThePrice([100, 17, 69])).toEqual({
    tag: "Your action has an unintended effect | It is stressful",
    rolls: [100, 17, 69],
  });

  // Identical base tags -> "<base> (worsened)", only one suffix, no " | ".
  expect(payThePrice([99, 42, 42])).toEqual({
    tag: "A new danger or foe is revealed (worsened)",
    rolls: [99, 42, 42],
  });
  expect(payThePrice([99, 45, 50])).toEqual({
    tag: "A new danger or foe is revealed (worsened)",
    rolls: [99, 45, 50],
  });

  // Both sub-outcomes individually worsened to the same base -> still one "(worsened)".
  expect(payThePrice([99, 1, 42, 2, 42])).toEqual({
    tag: "A new danger or foe is revealed (worsened)",
    rolls: [99, 1, 42, 2, 42],
  });

  // Different sub-outcomes where one is already worsened -> literal tagA + " | " + tagB.
  expect(payThePrice([99, 1, 42, 60])).toEqual({
    tag: "A new danger or foe is revealed (worsened) | It is harmful",
    rolls: [99, 1, 42, 60],
  });

  // Whole 99 escalated by an outer 1-2 -> ends with exactly one "(worsened)".
  expect(payThePrice([1, 99, 40, 60])).toEqual({
    tag: "The current situation worsens | It is harmful (worsened)",
    rolls: [1, 99, 40, 60],
  });
  const nested = payThePrice([2, 99, 42, 42]);
  expect(nested.tag).toBe("A new danger or foe is revealed (worsened)");
  expect(nested.tag.endsWith(" (worsened) (worsened)")).toBe(false);
  expect(nested.rolls).toEqual([2, 99, 42, 42]);

  // Dreadful from 99 + 1-2 never gets worsened suffix.
  const dreadfulBase = payThePrice([99, 1, 1, 1, 1]);
  expect(dreadfulBase.tag).toBe(DREADFUL);
  expect(dreadfulBase.rolls).toEqual([99, 1, 1, 1, 1]);
});

test("reference A6: empty and exhausted queues terminate cleanly with finite traceable rolls", () => {
  expect(payThePrice([])).toEqual({ tag: FALLBACK, rolls: [] });
  expect(payThePrice([1])).toEqual({ tag: FALLBACK, rolls: [1] });
  expect(payThePrice([2])).toEqual({ tag: FALLBACK, rolls: [2] });
  expect(payThePrice([99])).toEqual({ tag: `${FALLBACK} (worsened)`, rolls: [99] });
  expect(payThePrice([99, 5])).toEqual({
    tag: `${rowTag(5)} | ${FALLBACK}`,
    rolls: [99, 5],
  });

  // Returned rolls must always be an exact prefix of the input, never longer, and termination bounded.
  const trickyInputs = [
    [1], [2], [99], [100], [99, 1], [1, 99], [1, 99, 1], [99, 99, 1, 2],
    [1, 1, 1, 1, 1, 1], [99, 99, 99, 1, 42], [2, 99, 1, 42, 60, 70],
  ];
  for (const input of trickyInputs) {
    const copy = [...input];
    const result = payThePrice(copy);
    expect(copy).toEqual(input); // input not mutated
    expect(typeof result.tag).toBe("string");
    expect(result.tag.length).toBeGreaterThan(0);
    expect(result.rolls.length).toBeLessThanOrEqual(input.length);
    expect(result.rolls.length).toBeGreaterThanOrEqual(1);
    expect(result.rolls).toEqual(input.slice(0, result.rolls.length));
  }
});

test("reference A6: deterministic, never mutates input array, returns fresh result objects", () => {
  const frozenInput = Object.freeze([1, 42]) as unknown as number[];
  const first = payThePrice(frozenInput);
  const second = payThePrice(frozenInput);
  expect(first).toEqual(second);
  expect(first).not.toBe(second);
  expect(first.rolls).not.toBe(frozenInput);
  expect(frozenInput).toEqual([1, 42]);

  first.rolls.push(999);
  expect(payThePrice([1, 42]).rolls).toEqual([1, 42]);
});
