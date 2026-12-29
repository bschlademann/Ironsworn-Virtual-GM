import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import { parseOwnerRepoFromRemoteUrl } from "../lib/repo.mjs";
import {
  taskIdMarker,
  taskIdFromIssueBody,
  extractCaseDescriptions,
  buildIssueBody,
  labelsForTaskIssue,
  fillExamLogIssueNumbers,
} from "../lib/issue-body.mjs";
import { parseTaskCatalog } from "../lib/exam-plan.mjs";
import { summarizeChecklists, updateCiChecklist, CI_START, CI_END } from "../lib/checklist.mjs";
import { parseChecklistBlock, GRADER_START, GRADER_END } from "../lib/checklist.mjs";
import { TASK_ORDER, MANUAL_ACCEPTANCE_ITEMS } from "../lib/tasks-config.mjs";
import { APPROVED_LABEL } from "../lib/checklist.mjs";

const repoRoot = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const tasksMd = fs.readFileSync(path.join(repoRoot, "tasks.md"), "utf8");

test("taskIdMarker and taskIdFromIssueBody round-trip", () => {
  assert.equal(taskIdMarker("A10"), "<!-- task-id:A10 -->");
  assert.equal(taskIdFromIssueBody("foo\n<!-- task-id:a3 -->\nbar"), "A3");
  assert.equal(taskIdFromIssueBody("no marker"), null);
  assert.equal(taskIdFromIssueBody(null), null);
});

test("parseOwnerRepoFromRemoteUrl handles SSH and HTTPS remotes", () => {
  assert.equal(
    parseOwnerRepoFromRemoteUrl("git@github.com:bschlademann/Ironsworn-Virtual-GM.git"),
    "bschlademann/Ironsworn-Virtual-GM"
  );
  assert.equal(
    parseOwnerRepoFromRemoteUrl("https://github.com/bschlademann/Ironsworn-Virtual-GM.git"),
    "bschlademann/Ironsworn-Virtual-GM"
  );
  assert.equal(
    parseOwnerRepoFromRemoteUrl("https://github.com/bschlademann/Ironsworn-Virtual-GM"),
    "bschlademann/Ironsworn-Virtual-GM"
  );
  assert.throws(() => parseOwnerRepoFromRemoteUrl(""), /Empty git remote URL/);
  assert.throws(() => parseOwnerRepoFromRemoteUrl("not-a-repo"), /Could not parse/);
});

test("extractCaseDescriptions finds descriptions for all task case IDs", () => {
  const descs = extractCaseDescriptions(tasksMd);
  const catalog = parseTaskCatalog(tasksMd);
  for (const task of catalog) {
    for (const caseId of task.caseIds) {
      assert.ok(descs[task.id]?.[caseId], `description for ${caseId}`);
      assert.ok(descs[task.id][caseId].length > 0);
      assert.ok(!descs[task.id][caseId].includes("\n"));
    }
  }
  assert.match(descs.T2["T2-C1"], /DieSchema\.parse\(3\)/);
});

test("buildIssueBody produces clean unticked checklists for open tasks and ticked for T1 backfill", () => {
  const catalog = parseTaskCatalog(tasksMd);
  const byId = Object.fromEntries(catalog.map((t) => [t.id, t]));
  const descs = extractCaseDescriptions(tasksMd);

  for (const task of catalog) {
    const isT1 = task.id === "T1";
    const body = buildIssueBody({
      task,
      caseDescriptions: descs[task.id],
      manualItems: MANUAL_ACCEPTANCE_ITEMS[task.id] ?? [],
      backfillT1: isT1
        ? { prUrl: "https://github.com/x/y/pull/1", prNumber: 1, mergeSha: "713cc6d", notes: "10/10" }
        : null,
    });

    const summary = summarizeChecklists(body);
    assert.equal(summary.allBoxesChecked, isT1, `${task.id} allBoxesChecked`);
    assert.equal(summary.ci.total, 4 + task.caseIds.length, `${task.id} CI item count`);
    assert.equal(summary.grader.total, 4 + (MANUAL_ACCEPTANCE_ITEMS[task.id]?.length ?? 0));
    assert.equal(taskIdFromIssueBody(body), task.id);

    // Only marker blocks contain task list checkboxes; `updateCiChecklist` works on every generated body.
    const updated = updateCiChecklist(body, {});
    assert.ok(summarizeChecklists(updated).ci.checked === 0, "empty results untick all CI boxes");

    const ciItems = parseChecklistBlock(updated, CI_START, CI_END);
    const graderItems = parseChecklistBlock(updated, GRADER_START, GRADER_END);
    assert.ok(ciItems.every((i) => i.key && i.key.startsWith("ci:")));
    assert.ok(graderItems.every((i) => i.key && i.key.startsWith("grader:")));
  }
});

test("labelsForTaskIssue maps tutorial/domain and approved label", () => {
  assert.deepEqual(labelsForTaskIssue("T2", false), ["task", "tutorial"]);
  assert.deepEqual(labelsForTaskIssue("A5", true), ["task", "domain", APPROVED_LABEL]);
});

test("fillExamLogIssueNumbers fills Issue column for all 12 tasks and preserves notes", () => {
  const map = {};
  TASK_ORDER.forEach((id, i) => {
    map[id] = 100 + i;
  });
  const updated = fillExamLogIssueNumbers(tasksMd, map);
  for (let i = 0; i < TASK_ORDER.length; i++) {
    const id = TASK_ORDER[i];
    const row = updated.split("\n").find((l) => l.startsWith(`| ${id} |`));
    assert.ok(row, `row for ${id}`);
    assert.ok(row.startsWith(`| ${id} | #${100 + i} |`), `expected issue col in: ${row}`);
  }
  assert.ok(updated.includes("PR #1 merged"));
  assert.ok(!updated.includes("(filled after issue backfill)"));
  // Only Exam Log section changed.
  assert.equal(updated.slice(0, updated.indexOf("## Exam Log")), tasksMd.slice(0, tasksMd.indexOf("## Exam Log")));
});
