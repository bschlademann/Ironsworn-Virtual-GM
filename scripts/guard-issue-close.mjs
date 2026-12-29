/**
 * CI guard for `issues.closed` events.
 *
 * If someone closes a task issue manually on GitHub (or GitHub auto-closes it by
 * accident) before the 100% gate is satisfied, this guard:
 *   1. Reopens the issue.
 *   2. Removes `grader: approved` if the checklist is not 100% complete.
 *   3. Posts/updates a comment (`<!-- issue-reopen-guard -->`) naming exactly
 *      what is missing.
 *
 * If the closure WAS legitimate (close script already verified everything),
 * the guard confirms it with a comment and leaves the issue closed.
 */

import {
  getIssue,
  reopenIssue,
  removeIssueLabel,
  upsertStickyComment,
  findPullRequestsByBranch,
  getPullRequest,
  isCheckRunGreen,
  isMainPushCiGreen,
} from "./lib/github.mjs";
import { APPROVED_LABEL } from "./lib/checklist.mjs";
import { evaluateTaskCloseGate, resolveTaskCiStatus, buildReopenCommentMarkdown, buildClosedOkMarkdown } from "./lib/close-gate.mjs";
import { taskIdFromIssueBody } from "./lib/issue-body.mjs";

export async function runIssueCloseGuard(repo, issueNumber) {
  // Re-fetch issue from API so we see current labels and body, not stale webhook data.
  const issue = await getIssue(repo, issueNumber);
  if (issue.pull_request) return { skipped: true, reason: "not a task issue (is a pull request)" };

  const taskId = taskIdFromIssueBody(issue.body ?? "");
  if (!taskId) return { skipped: true, reason: "issue has no task-id marker" };

  const labels = (issue.labels ?? []).map((l) => (typeof l === "string" ? l : l.name));
  const ownerLogin = repo.split("/")[0];

  const ciStatus = await resolveTaskCiStatus({
    repo,
    ownerLogin,
    taskId,
    deps: { findPullRequestsByBranch, getPullRequest, isCheckRunGreen, isMainPushCiGreen },
  });

  const gate = evaluateTaskCloseGate({
    taskId,
    body: issue.body ?? "",
    labels,
    mergedPr: ciStatus.mergedPr,
    ciPassing: ciStatus.ciPassing,
  });

  if (gate.canClose) {
    await upsertStickyComment(
      repo,
      issueNumber,
      "<!-- task-closed-100 -->",
      buildClosedOkMarkdown(taskId, ciStatus.mergedPr, ciStatus.ciNote)
    );
    console.log(`Close guard verified legitimate closure of #${issueNumber} (${taskId}).`);
    return { skipped: false, reopened: false };
  }

  // Premature close -> reopen and explain what is missing.
  await reopenIssue(repo, issueNumber);
  if (!gate.summary.allBoxesChecked && labels.includes(APPROVED_LABEL)) {
    await removeIssueLabel(repo, issueNumber, APPROVED_LABEL);
  }
  await upsertStickyComment(
    repo,
    issueNumber,
    "<!-- issue-reopen-guard -->",
    buildReopenCommentMarkdown(taskId, gate)
  );

  console.log(`Close guard REOPENED #${issueNumber} (${taskId}): ${gate.missing.join(" | ")}`);
  return { skipped: false, reopened: true, missing: gate.missing };
}
