import test from "node:test";
import assert from "node:assert/strict";
import { buildCiResultsByKey } from "../lib/ci-gates.mjs";

test("buildCiResultsByKey maps gate booleans and case IDs to ci-checklist keys", () => {
  const map = buildCiResultsByKey({
    typecheck: true,
    unitTests: false,
    examTests: true,
    staticCheck: true,
    caseResults: { "T2-C1": true, "T2-C2": false },
  });
  assert.deepEqual(map, {
    typecheck: true,
    "unit-tests": false,
    "exam-tests": true,
    static: true,
    "case:T2-C1": true,
    "case:T2-C2": false,
  });
});
