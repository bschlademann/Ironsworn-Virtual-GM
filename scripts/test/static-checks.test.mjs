import test from "node:test";
import assert from "node:assert/strict";

import {
  checkMathRandomPlacement,
  checkAllowedChangedFiles,
  checkNoAutoCloseKeywords,
  checkRulebookUntracked,
  checkLayerBoundaries,
} from "../lib/static-checks.mjs";

test("checkMathRandomPlacement allows Math.random only in zero-arg wrappers in rng.ts", () => {
  const goodRng = {
    path: "src/domain/rng.ts",
    source: `
      // Math.random() mentioned in a comment is fine
      export function dieFromRand(sides: number, roll: number): number {
        return Math.floor(roll * sides) + 1;
      }
      export function d6() { return Math.floor(Math.random() * 6) + 1; }
      export function d10(): number { return Math.floor(Math.random() * 10) + 1; }
      export const d100 = () => { return Math.random() < 0.5 ? 1 : 100; };
    `,
  };
  assert.deepEqual(checkMathRandomPlacement([goodRng]), []);
});

test("checkMathRandomPlacement flags Math.random in pure functions, top-level, wrong files, and tests", () => {
  const badRng = {
    path: "src/domain/rng.ts",
    source: `
      const seed = Math.random();
      export function dieFromRand(sides: number, roll: number): number {
        return Math.floor(Math.random() * sides) + 1;
      }
      export function d6(extra: number) { return Math.floor(Math.random() * 6) + extra; }
    `,
  };
  const violations = checkMathRandomPlacement([badRng]);
  assert.equal(violations.length, 3);
  assert.ok(violations[0].includes("src/domain/rng.ts:2"));

  const wrongSrc = checkMathRandomPlacement([
    { path: "src/domain/roll.ts", source: "export function actionRoll() { return Math.random(); }" },
  ]);
  assert.equal(wrongSrc.length, 1);

  const inTest = checkMathRandomPlacement([
    { path: "tests/rng.test.ts", source: 'import { test } from "vitest";\ntest("x", () => { Math.random(); });' },
  ]);
  assert.equal(inTest.length, 1);
  assert.ok(inTest[0].includes("tests/rng.test.ts:2"));
});

test("checkMathRandomPlacement ignores strings containing Math.random()", () => {
  const files = [
    { path: "src/domain/roll.ts", source: 'const label = "Never call Math.random() here";' },
    { path: "tests/rng.test.ts", source: 'const label = `Math.random()`;' },
  ];
  assert.deepEqual(checkMathRandomPlacement(files), []);
});

test("checkAllowedChangedFiles restricts task branches to learner-owned paths", () => {
  assert.deepEqual(
    checkAllowedChangedFiles(["src/domain/rng.ts", "tests/rng.test.ts", "tsconfig.json", "package.json"], "task/a1"),
    []
  );
  const bad = checkAllowedChangedFiles(
    ["src/domain/rng.ts", "exam-tests/a1-rng.test.ts", "tasks.md", ".github/workflows/ci.yml", "scripts/ci-run-all.mjs"],
    "task/a1"
  );
  assert.equal(bad.length, 4);

  // Grader / chore branches are not restricted by the task-branch allowlist.
  assert.deepEqual(checkAllowedChangedFiles(["scripts/lib/checklist.mjs"], "chore/ci-setup"), []);
});

test("checkNoAutoCloseKeywords catches GitHub keywords and ignores refs", () => {
  const bad = checkNoAutoCloseKeywords({
    prTitle: "feat: dice",
    prBody: "Closes #4 and fixes #5\nrefs #6",
    commitMessages: ["feat(rng): dice\n\nFixed #7"],
  });
  assert.equal(bad.length, 2); // one in PR body, one in commit message

  assert.deepEqual(
    checkNoAutoCloseKeywords({ prBody: "refs #2\nImplementation references #3", commitMessages: ["refs #2"] }),
    []
  );
});

test("checkRulebookUntracked flags rulebook in tracked files case-insensitively", () => {
  assert.deepEqual(checkRulebookUntracked(["package.json", "docs/Ironsworn-Rulebook.md"]), [
    "docs/Ironsworn-Rulebook.md is tracked in Git — it is copyrighted reference material and must stay untracked",
  ]);
  assert.deepEqual(checkRulebookUntracked(["package.json"]), []);
});

test("checkLayerBoundaries allows fs only in src/store, fetch only in model-adapter, no hidden clocks in src", () => {
  const good = [
    { path: "src/store/campaign-store.ts", source: 'import fs from "node:fs";\nfs.writeFileSync("x", "y");' },
    { path: "src/gm/model-adapter.ts", source: 'export async function go() { return await fetch("https://example.test"); }' },
    { path: "src/domain/relationships.ts", source: 'export function f(at: string) { return at; } // Date.now() in comment is fine' },
  ];
  assert.deepEqual(checkLayerBoundaries(good), []);

  const bad = [
    { path: "src/context/builder.ts", source: 'import fs from "node:fs";\nexport function b() { return fs.existsSync("x") || Date.now() > 0; }' },
    { path: "src/domain/roll.ts", source: 'const t = new Date(); const r = fetch("https://x");' },
    { path: "src/gm/concretize.ts", source: 'import { readFileSync } from "node:fs/promises";' },
  ];
  const violations = checkLayerBoundaries(bad);
  // context: fs + Date.now (2); roll: new Date() + fetch (2); gm/concretize: fs/promises (1) = 5
  assert.equal(violations.length, 5);
  assert.ok(!violations.some((v) => v.includes("comment is fine")));
});
