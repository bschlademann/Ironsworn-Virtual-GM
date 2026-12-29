/**
 * Shared close-gate rules for closing a task issue at 100%.
 *
 * Used in two places so both apply the EXACT same rules:
 * 1. `scripts/close-task-issue.mjs` (grader closes after merge at 100%).
 * 2. CI's `issues.closed` premature-close guard (reopens if closed too early).
 *
 * Pure decision functions take plain values; API-dependent lookup takes an
 * injected `deps` object so it can be unit-tested without network calls.
 */

import { evaluateCloseGate, APPROVED_LABEL } from "./checklist.mjs";

/**
 * Picks the most recent merged PR from `task/<id-lowercase>` into `main`.
 * Accepts GitHub list-PR items (`merged_at`) or full PR items (`merged`).
 */
export function resolveMergedPrForTask(prs, taskId) {
  const expectedHead = `task/${taskId.toLowerCase()}`;
  const candidates = (prs ?? []).filter((pr) => {
    const merged = pr.merged === true || Boolean(pr.merged_at);
    if (!merged) return false;
    if (pr.base?.ref !== "main") return false;
    return String(pr.head?.ref ?? "").toLowerCase() === expectedHead;
  });

  candidates.sort((a, b) => Number(b.number) - Number(a.number));
  return candidates.length > 0 ? candidates[0] : null;
}

/**
 * Full task close gate:
 * - `evaluateCloseGate` checks: all CI boxes ticked, all grader boxes ticked,
 *   zero `- [ ]` anywhere, `grader: approved` label, and `ciPassing`.
 * - Plus: a merged PR from `task/<id-lowercase>` into `main` must exist.
 *
 * @param {{ taskId: string, body: string, labels: string[], mergedPr: object | null, ciPassing: boolean }} input
 */
export function evaluateTaskCloseGate(input) {
  const { taskId, body, labels, mergedPr, ciPassing } = input;
  const base = evaluateCloseGate({ body, labels, ciPassing });
  const missing = [...base.missing];

  if (!mergedPr) {
    missing.push(
      `No merged pull request from \`task/${taskId.toLowerCase()}\` into \`main\` was found.`
    );
  }

  return {
    canClose: missing.length === 0,
    missing,
    summary: base.summary,
  };
}

/**
 * Computes CI status for closing a task from GitHub data, via injected `deps`:
 * `deps = { findPullRequestsByBranch, getPullRequest, isCheckRunGreen }`.
 *
 * `deps = { findPullRequestsByBranch, getPullRequest, isCheckRunGreen, isMainPushCiGreen }`.
 *
 * - For T2+: `ciPassing` is true iff a merged PR exists AND the `ci` check run on
 *   that PR's head commit is `completed` + `success`.
 * - For T1 (graded before CI existed): green `push`-triggered CI run on `main`
 *   (which runs T1's tests via `npm test`) also satisfies `ciPassing` once PR #1
 *   is merged. `issues`-triggered guard runs on `main` are ignored.
 */
export async function resolveTaskCiStatus({ repo, ownerLogin, taskId, deps }) {
  const branchName = `task/${taskId.toLowerCase()}`;
  const listPrs = await deps.findPullRequestsByBranch(repo, ownerLogin, branchName);

  // Confirm `merged === true` via the single-PR endpoint for candidates that
  // look closed/merged (list endpoint sometimes omits details).
  const detailed = [];
  for (const pr of listPrs) {
    if (pr.base?.ref !== "main") continue;
    if (String(pr.head?.ref ?? "").toLowerCase() !== branchName) continue;
    if (pr.state === "closed" || pr.merged_at) {
      detailed.push(await deps.getPullRequest(repo, pr.number));
    }
  }

  const mergedPr = resolveMergedPrForTask(detailed, taskId);
  if (!mergedPr) {
    return {
      mergedPr: null,
      prHeadGreen: false,
      ciPassing: false,
      ciNote: `No merged PR from \`${branchName}\` into \`main\` yet`,
    };
  }

  const prHeadGreen = await deps.isCheckRunGreen(repo, mergedPr.head.sha, "ci");
  if (prHeadGreen) {
    return {
      mergedPr,
      prHeadGreen: true,
      ciPassing: true,
      ciNote: `CI check \`ci\` is green on PR #${mergedPr.number} head commit \`${String(mergedPr.head.sha).slice(0, 7)}\``,
    };
  }

  if (taskId === "T1") {
    const mainGreen = await deps.isMainPushCiGreen(repo);
    return {
      mergedPr,
      prHeadGreen: false,
      ciPassing: mainGreen,
      ciNote: mainGreen
        ? `T1 was merged before branch CI existed; push-triggered CI run on \`main\` (running T1's tests) is green`
        : `T1 has no green \`ci\` check on PR head or push-triggered CI run on \`main\` yet`,
    };
  }

  return {
    mergedPr,
    prHeadGreen: false,
    ciPassing: false,
    ciNote: `CI check \`ci\` is not green on PR #${mergedPr.number} head commit \`${String(mergedPr.head.sha).slice(0, 7)}\``,
  };
}

export function buildReopenCommentMarkdown(taskId, gate) {
  const lines = [];
  lines.push(`## Reopened: ${taskId} was closed before 100%`);
  lines.push("");
  lines.push("This issue was closed automatically/manually before meeting the strict closure rule. It has been **reopened** by CI's close guard.");
  lines.push("");
  lines.push("**What is still missing:**");
  for (const reason of gate.missing) {
    lines.push(`- ${reason}`);
  }
  lines.push("");
  lines.push(`If the issue body or checklist was incomplete, label \`${APPROVED_LABEL}\` is only re-granted by the grader at a fresh **10/10** review.`);
  lines.push("");
  lines.push("_Rule: only the close script may close a task issue, after 10/10 approval + 100% of both checklists + `grader: approved` + green CI on a merged PR._");
  return lines.join("\n");
}

export function buildCloseBlockedCommentMarkdown(taskId, gate) {
  const lines = [];
  lines.push(`## Close refused by gate for ${taskId}`);
  lines.push("");
  lines.push("The close script ran, but the 100% gate is **not** satisfied yet:");
  for (const reason of gate.missing) {
    lines.push(`- ${reason}`);
  }
  lines.push("");
  lines.push("_Nothing was closed. Fix the items above and re-run after CI and grader review are complete._");
  return lines.join("\n");
}

export function buildClosedOkMarkdown(taskId, mergedPr, ciNote) {
  return [
    `## Closed at 100% — ${taskId} complete`,
    "",
    "- Score: **10/10**, all CI and grader checklist items ticked",
    `- Label \`${APPROVED_LABEL}\` present`,
    `- Merged PR: #${mergedPr.number} into \`main\``,
    `- CI: ${ciNote}`,
    "",
    "_Dependents are now unlocked (prerequisite issue closed)._",
  ].join("\n");
}
