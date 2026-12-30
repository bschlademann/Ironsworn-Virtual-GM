import test from "node:test";
import assert from "node:assert/strict";
import {
  buildCiResultsByKey,
  shouldUpdatePrHeadChecklist,
  selectTasksToReconcileOnMain,
} from "../lib/ci-gates.mjs";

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

test("shouldUpdatePrHeadChecklist updates on PR run when tested HEAD equals live PR head (not GITHUB_SHA)", () => {
  const branchSha = "2294c150cd7466caa7cef9e0b250733ffd704b28";
  // Simulate a real GitHub pull_request environment: GITHUB_SHA is the ephemeral
  // merge commit and differs from the branch commit that ci.yml checks out.
  const decision = shouldUpdatePrHeadChecklist({
    eventName: "pull_request",
    currentTaskId: "T2",
    issueNumber: 3,
    testedSha: branchSha,
    livePrHeadSha: branchSha,
  });
  assert.equal(decision.update, true);
});

test("shouldUpdatePrHeadChecklist skips stale runs when a newer commit was pushed to the PR", () => {
  const decision = shouldUpdatePrHeadChecklist({
    eventName: "pull_request",
    currentTaskId: "T2",
    issueNumber: 3,
    testedSha: "old-commit-sha",
    livePrHeadSha: "newer-commit-sha",
  });
  assert.equal(decision.update, false);
  assert.match(decision.reason, /stale run/);
});

test("shouldUpdatePrHeadChecklist skips push events, non-task branches, and missing SHAs", () => {
  assert.equal(
    shouldUpdatePrHeadChecklist({
      eventName: "push",
      currentTaskId: null,
      issueNumber: null,
      testedSha: "abc",
      livePrHeadSha: null,
    }).update,
    false
  );
  assert.equal(
    shouldUpdatePrHeadChecklist({
      eventName: "pull_request",
      currentTaskId: null,
      issueNumber: null,
      testedSha: "abc",
      livePrHeadSha: "abc",
    }).update,
    false
  );
  assert.equal(
    shouldUpdatePrHeadChecklist({
      eventName: "pull_request",
      currentTaskId: "T2",
      issueNumber: 3,
      testedSha: "",
      livePrHeadSha: "abc",
    }).update,
    false
  );
});

test("selectTasksToReconcileOnMain picks only merged task PRs with open, incomplete-CI issues", () => {
  const lock = { T2: 3, A1: 4, A2: 5 };
  const mergedPrs = [
    {
      number: 15,
      merged_at: "2026-12-29T15:19:01Z",
      base: { ref: "main" },
      head: { ref: "task/t2" },
    },
    // Unmerged closed PR -> ignored.
    {
      number: 16,
      merged_at: null,
      base: { ref: "main" },
      head: { ref: "task/a1" },
    },
    // Non-main base -> ignored.
    {
      number: 17,
      merged_at: "2026-12-29T15:00:00Z",
      base: { ref: "other" },
      head: { ref: "task/a2" },
    },
    // Non-task branch -> ignored.
    {
      number: 18,
      merged_at: "2026-12-29T15:00:00Z",
      base: { ref: "main" },
      head: { ref: "chore/docs" },
    },
  ];
  const issueInfoByNumber = {
    3: { state: "open", ciChecked: 0, ciTotal: 14 },
  };

  assert.deepEqual(
    selectTasksToReconcileOnMain({ mergedPrs, lock, issueInfoByNumber }),
    [{ taskId: "T2", issueNumber: 3, prNumber: 15, branchName: "task/t2" }]
  );
});

test("selectTasksToReconcileOnMain never touches closed issues or issues with 100% CI boxes, and deduplicates by latest PR", () => {
  const lock = { T2: 3, A1: 4 };
  const mergedPrs = [
    { number: 10, merged_at: "2026-12-28T10:00:00Z", base: { ref: "main" }, head: { ref: "task/t2" } },
    { number: 15, merged_at: "2026-12-29T15:00:00Z", base: { ref: "main" }, head: { ref: "task/t2" } },
    { number: 20, merged_at: "2026-12-29T16:00:00Z", base: { ref: "main" }, head: { ref: "task/a1" } },
  ];
  const issueInfoByNumber = {
    3: { state: "open", ciChecked: 2, ciTotal: 14 },
    4: { state: "closed", ciChecked: 14, ciTotal: 14 },
  };

  const selected = selectTasksToReconcileOnMain({ mergedPrs, lock, issueInfoByNumber });
  assert.deepEqual(selected, [{ taskId: "T2", issueNumber: 3, prNumber: 15, branchName: "task/t2" }]);

  // Once CI boxes are all ticked, nothing is selected anymore.
  issueInfoByNumber[3] = { state: "open", ciChecked: 14, ciTotal: 14 };
  assert.deepEqual(selectTasksToReconcileOnMain({ mergedPrs, lock, issueInfoByNumber }), []);
});
