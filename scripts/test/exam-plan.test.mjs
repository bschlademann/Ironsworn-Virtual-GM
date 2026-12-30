import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  parseTaskCatalog,
  selectExamFiles,
  evaluateCaseResults,
  caseIdRegex,
  taskIdFromBranch,
  allPrerequisites,
  buildCiSummaryMarkdown,
} from "../lib/exam-plan.mjs";
import { summarizeChecklists, updateCiChecklist } from "../lib/checklist.mjs";
import { TASK_ORDER, TASK_PREREQS } from "../lib/tasks-config.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const tasksMd = fs.readFileSync(path.join(repoRoot, "tasks.md"), "utf8");

test("parseTaskCatalog parses all 12 tasks from tasks.md with goals, why-now, and case IDs", () => {
  const catalog = parseTaskCatalog(tasksMd);
  assert.deepEqual(catalog.map((t) => t.id), TASK_ORDER);

  for (const task of catalog) {
    assert.ok(task.goal.length > 10, `${task.id} has a Goal`);
    assert.ok(task.whyNow.length > 20, `${task.id} has a Why now block`);
  }

  const byId = Object.fromEntries(catalog.map((t) => [t.id, t]));
  assert.equal(byId.T2.caseIds.length, 10);
  assert.equal(byId.A1.caseIds.length, 7);
  assert.equal(byId.A2.caseIds.length, 5);
  assert.equal(byId.A3.caseIds.length, 7);
  assert.equal(byId.A4.caseIds.length, 5);
  assert.equal(byId.A5.caseIds.length, 8);
  assert.equal(byId.A6.caseIds.length, 7);
  assert.equal(byId.A7.caseIds.length, 5);
  assert.equal(byId.A8.caseIds.length, 5);
  assert.equal(byId.A9.caseIds.length, 4);
  assert.equal(byId.A10.caseIds.length, 5);

  assert.equal(byId.T1.status, "closed (100%)");
});

test("TASK_PREREQS matches plan dependency graph (acyclic, earlier tasks only)", () => {
  for (const taskId of TASK_ORDER) {
    const index = TASK_ORDER.indexOf(taskId);
    for (const prereq of TASK_PREREQS[taskId]) {
      assert.ok(TASK_ORDER.indexOf(prereq) < index, `${prereq} comes before ${taskId}`);
    }
  }
  assert.deepEqual([...allPrerequisites("A3", TASK_PREREQS)].sort(), ["A1", "A2", "T1", "T2"]);
});

test("selectExamFiles runs current task + prerequisites, never future tasks", () => {
  const manifest = {
    T2: { file: "exam-tests/t2.test.ts", target: "tests/tutorial-zod.test.ts", symbol: null },
    A1: { file: "exam-tests/a1.test.ts", target: "src/domain/rng.ts", symbol: "d6FromRand" },
    A2: { file: "exam-tests/a2.test.ts", target: "src/domain/ranks.ts", symbol: "markProgress" },
    A3: { file: "exam-tests/a3.test.ts", target: "src/domain/roll.ts", symbol: "actionRoll" },
    A4: { file: "exam-tests/a4.test.ts", target: "src/domain/roll.ts", symbol: "progressRoll" },
  };
  const filesOnDisk = {
    "tests/tutorial-zod.test.ts": "test('T2-C1', ...)",
    "src/domain/rng.ts": "export function d6FromRand() {}",
    "src/domain/ranks.ts": "export function markProgress() {}",
    "src/domain/roll.ts": "export function actionRoll() {}", // A3 done, progressRoll NOT written yet
  };
  const exists = (p) => Object.prototype.hasOwnProperty.call(filesOnDisk, p);
  const readText = (p) => filesOnDisk[p] ?? "";

  // On A3 branch: runs T2 (prereq, file kept), A1 (prereq), A2 (prereq), A3 (current); NEVER A4.
  const prereqs = { T2: ["T1"], A1: ["T1"], A2: ["A1", "T2"], A3: ["A2"], A4: ["A3"] };
  const onA3 = selectExamFiles({
    currentTaskId: "A3",
    manifest,
    prereqs,
    exists,
    readText,
  }).map((e) => e.taskId).sort();
  assert.deepEqual(onA3, ["A1", "A2", "A3", "T2"]);

  // On A4 branch: progressRoll now in roll.ts -> A4 runs too.
  filesOnDisk["src/domain/roll.ts"] += "\nexport function progressRoll() {}";
  const onA4 = selectExamFiles({
    currentTaskId: "A4",
    manifest,
    prereqs,
    exists,
    readText,
  }).map((e) => e.taskId);
  assert.ok(onA4.includes("A4"));
  assert.ok(onA4.includes("A3"));

  // On T2 branch: A1 target doesn't exist, and A1 is not current anyway -> only T2.
  const onT2 = selectExamFiles({
    currentTaskId: "T2",
    manifest: { T1: { file: null, target: null }, T2: manifest.T2, A1: manifest.A1 },
    prereqs: { T2: ["T1"], A1: ["T1"] },
    exists: () => false,
    readText: () => "",
  }).map((e) => e.taskId);
  assert.deepEqual(onT2, ["T2"]);
});

test("caseIdRegex does not confuse C1 with C10", () => {
  assert.equal(caseIdRegex("A1-C1").test("A1-C1: lower bound"), true);
  assert.equal(caseIdRegex("A1-C1").test("A1-C10: random range"), false);
  assert.equal(caseIdRegex("A1-C1").test("Group A1-C1 > inner test"), true);
});

test("evaluateCaseResults requires at least one matching test and all of them passing", () => {
  const vitestJson = {
    testResults: [
      {
        assertionResults: [
          { fullName: "A1-C1: low bound", status: "passed" },
          { fullName: "A1-C1: also low", status: "passed" },
          { fullName: "A1-C2: high bound", status: "failed" },
          { fullName: "A1-C3: skipped", status: "skipped" },
          { fullName: "A1-C10: distinct", status: "passed" },
        ],
      },
    ],
  };

  const { caseResults, details } = evaluateCaseResults(vitestJson, ["A1-C1", "A1-C2", "A1-C3", "A1-C4", "A1-C10"]);
  assert.equal(caseResults["A1-C1"], true);
  assert.equal(caseResults["A1-C2"], false);
  assert.equal(caseResults["A1-C3"], false, "skipped test does not count as pass");
  assert.equal(caseResults["A1-C4"], false, "missing test does not pass");
  assert.equal(caseResults["A1-C10"], true);
  assert.equal(details["A1-C1"].found, 2);

  const { caseResults: empty } = evaluateCaseResults(null, ["A1-C1"]);
  assert.equal(empty["A1-C1"], false);
});

test("taskIdFromBranch parses task branches only", () => {
  assert.equal(taskIdFromBranch("task/t2"), "T2");
  assert.equal(taskIdFromBranch("task/A10"), "A10");
  assert.equal(taskIdFromBranch("main"), null);
  assert.equal(taskIdFromBranch("chore/ci"), null);
});

test("checklist round-trip + buildCiSummaryMarkdown work end to end on pure data", () => {
  const body = [
    "<!-- ci-checklist:start -->",
    "- [ ] Typecheck <!-- ci:typecheck -->",
    "- [ ] Case T2-C1 <!-- ci:case:T2-C1 -->",
    "<!-- ci-checklist:end -->",
    "<!-- grader-checklist:start -->",
    "- [ ] 10/10 <!-- grader:score -->",
    "<!-- grader-checklist:end -->",
  ].join("\n");

  const resultsByKey = { typecheck: true, "case:T2-C1": false };
  const updated = updateCiChecklist(body, resultsByKey);
  const summary = summarizeChecklists(updated);
  assert.equal(summary.ci.checked, 1);
  assert.equal(summary.ci.total, 2);
  assert.equal(summary.allBoxesChecked, false);

  const md = buildCiSummaryMarkdown({
    taskId: "T2",
    resultsByKey,
    caseDetails: { "T2-C1": { found: 0, passed: 0, failed: 0, statuses: [] } },
    violationsByCheck: {},
    summary,
    gateStatuses: { typecheck: true, tests: false },
    labels: [],
  });
  assert.ok(md.includes("T2-C1"));
  assert.ok(md.includes("no test with this ID found"));
});
