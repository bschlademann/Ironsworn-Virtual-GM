import test from "node:test";
import assert from "node:assert/strict";

import {
  resolveMergedPrForTask,
  evaluateTaskCloseGate,
  resolveTaskCiStatus,
  buildReopenCommentMarkdown,
} from "../lib/close-gate.mjs";
import { CI_START, CI_END, GRADER_START, GRADER_END, APPROVED_LABEL } from "../lib/checklist.mjs";

function fullBody() {
  return [
    CI_START,
    "- [x] Typecheck <!-- ci:typecheck -->",
    CI_END,
    GRADER_START,
    "- [x] 10/10 <!-- grader:score -->",
    GRADER_END,
  ].join("\n");
}

test("resolveMergedPrForTask finds merged PR from matching branch into main", () => {
  const prs = [
    { number: 4, state: "open", head: { ref: "task/t2" }, base: { ref: "main" } },
    { number: 3, merged_at: "2026-12-29T00:00:00Z", head: { ref: "task/t2" }, base: { ref: "main" } },
    { number: 5, merged: true, head: { ref: "task/t2" }, base: { ref: "main" } },
    { number: 2, merged: true, head: { ref: "task/t2" }, base: { ref: "other" } }, // wrong base
    { number: 1, merged: true, head: { ref: "task/a1" }, base: { ref: "main" } }, // wrong branch
  ];
  const found = resolveMergedPrForTask(prs, "T2");
  assert.equal(found.number, 5);
  assert.equal(resolveMergedPrForTask(prs, "A2"), null);
});

test("evaluateTaskCloseGate requires boxes, label, CI, and merged PR together", () => {
  const mergedPr = { number: 5, head: { sha: "abc123" } };
  const ok = evaluateTaskCloseGate({
    taskId: "T2",
    body: fullBody(),
    labels: ["task", APPROVED_LABEL],
    mergedPr,
    ciPassing: true,
  });
  assert.equal(ok.canClose, true);

  const notMerged = evaluateTaskCloseGate({
    taskId: "T2",
    body: fullBody(),
    labels: [APPROVED_LABEL],
    mergedPr: null,
    ciPassing: true,
  });
  assert.equal(notMerged.canClose, false);
  assert.ok(notMerged.missing.some((m) => m.includes("No merged pull request")));
  assert.ok(buildReopenCommentMarkdown("T2", notMerged).includes("No merged pull request"));
});

test("resolveTaskCiStatus uses PR head check run for T2+ and main check run fallback for T1", async () => {
  const greenOn = new Set(["pr-sha-green", "main"]);
  const deps = {
    async findPullRequestsByBranch(_repo, _owner, branch) {
      return [
        {
          number: 7,
          state: "closed",
          merged_at: "2026-12-29T01:00:00Z",
          head: { ref: branch },
          base: { ref: "main" },
        },
      ];
    },
    async getPullRequest(_repo, n) {
      return {
        number: n,
        merged: true,
        head: { ref: branchNameFromNum(n), sha: "pr-sha" },
        base: { ref: "main" },
      };
    },
    async isCheckRunGreen(_repo, ref, checkName) {
      assert.equal(checkName, "ci");
      return greenOn.has(ref);
    },
    async isMainPushCiGreen() {
      return greenOn.has("main");
    },
  };
  function branchNameFromNum(n) {
    return n === 7 ? "task/t2" : "task/t1";
  }

  // T2: PR head is not green -> ciPassing false even though main is green.
  const t2 = await resolveTaskCiStatus({ repo: "o/r", ownerLogin: "o", taskId: "T2", deps });
  assert.equal(t2.ciPassing, false);

  // T2 with green PR head -> true.
  greenOn.add("pr-sha");
  const t2Green = await resolveTaskCiStatus({ repo: "o/r", ownerLogin: "o", taskId: "T2", deps });
  assert.equal(t2Green.ciPassing, true);
  assert.equal(t2Green.prHeadGreen, true);

  // T1 pre-CI: PR head not green but main green -> ciPassing true.
  greenOn.delete("pr-sha");
  const t1Deps = {
    ...deps,
    async findPullRequestsByBranch() {
      return [{ number: 1, state: "closed", head: { ref: "task/t1" }, base: { ref: "main" } }];
    },
    async getPullRequest() {
      return { number: 1, merged: true, head: { ref: "task/t1", sha: "old-t1-sha" }, base: { ref: "main" } };
    },
  };
  const t1 = await resolveTaskCiStatus({ repo: "o/r", ownerLogin: "o", taskId: "T1", deps: t1Deps });
  assert.equal(t1.prHeadGreen, false);
  assert.equal(t1.ciPassing, true);
});

test("isMainPushCiGreen only considers push runs on main, ignoring in-progress issues guard runs", async () => {
  const originalFetch = globalThis.fetch;
  const originalToken = process.env.GITHUB_TOKEN;
  process.env.GITHUB_TOKEN = "test-token-not-real";
  let requestedUrl = "";
  globalThis.fetch = async (url) => {
    requestedUrl = String(url);
    return {
      ok: true,
      status: 200,
      async json() {
        return {
          workflow_runs: [
            { id: 300, event: "issues", head_branch: "main", status: "in_progress", conclusion: null },
            { id: 250, event: "push", head_branch: "feature-x", status: "completed", conclusion: "success" },
            { id: 200, event: "push", head_branch: "main", status: "completed", conclusion: "success" },
            { id: 100, event: "push", head_branch: "main", status: "completed", conclusion: "failure" },
          ],
        };
      },
    };
  };
  try {
    const { isMainPushCiGreen } = await import("../lib/github.mjs");
    const green = await isMainPushCiGreen("owner/repo");
    assert.equal(green, true);
    assert.ok(requestedUrl.includes("event=push"));
    assert.ok(requestedUrl.includes("branch=main"));

    // Now make the newest push run on main in_progress -> false.
    globalThis.fetch = async () => ({
      ok: true,
      status: 200,
      async json() {
        return {
          workflow_runs: [
            { id: 201, event: "push", head_branch: "main", status: "in_progress", conclusion: null },
            { id: 200, event: "push", head_branch: "main", status: "completed", conclusion: "success" },
          ],
        };
      },
    });
    assert.equal(await isMainPushCiGreen("owner/repo"), false);
  } finally {
    globalThis.fetch = originalFetch;
    if (originalToken === undefined) delete process.env.GITHUB_TOKEN;
    else process.env.GITHUB_TOKEN = originalToken;
  }
});
