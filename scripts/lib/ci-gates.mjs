/**
 * Pure helpers mapping CI gate outcomes to issue checklist keys.
 */

import { taskIdFromBranch } from "./exam-plan.mjs";

/**
 * `updateCiChecklist` expects keys WITHOUT the `ci:` prefix.
 * Checklist items in issues use:
 *   <!-- ci:typecheck -->, <!-- ci:unit-tests -->, <!-- ci:exam-tests -->,
 *   <!-- ci:static -->, <!-- ci:case:T2-C1 -->
 *
 * @param {{
 *   typecheck: boolean,
 *   unitTests: boolean,
 *   examTests: boolean,
 *   staticCheck: boolean,
 *   caseResults?: Record<string, boolean>
 * }} input
 * @returns {Record<string, boolean>}
 */
export function buildCiResultsByKey(input) {
  const results = {
    typecheck: input.typecheck === true,
    "unit-tests": input.unitTests === true,
    "exam-tests": input.examTests === true,
    static: input.staticCheck === true,
  };

  for (const [caseId, passed] of Object.entries(input.caseResults ?? {})) {
    results[`case:${caseId}`] = passed === true;
  }
  return results;
}

/**
 * Decides whether a `pull_request` CI run should write the task issue's CI checklist.
 *
 * - `testedSha` is `git rev-parse HEAD` inside the runner: the commit ci.yml
 *   checked out and this job actually tested.
 * - `livePrHeadSha` is `pull_request.head.sha` fetched fresh from GitHub's API.
 *
 * Never use `process.env.GITHUB_SHA` as `testedSha`: on `pull_request` events
 * GitHub sets `GITHUB_SHA` to a temporary merge-preview commit, not the branch
 * commit, so comparing `pr.head.sha === GITHUB_SHA` always fails and skips the
 * checklist update even when tests are green.
 */
export function shouldUpdatePrHeadChecklist(input) {
  const { eventName, currentTaskId, issueNumber, testedSha, livePrHeadSha } = input;
  if (eventName !== "pull_request") {
    return { update: false, reason: `event is ${eventName}, not pull_request` };
  }
  if (!currentTaskId || !issueNumber) {
    return { update: false, reason: "no task issue mapped to this branch" };
  }
  if (!testedSha || !livePrHeadSha) {
    return { update: false, reason: "missing tested commit SHA or live PR head SHA" };
  }
  if (testedSha !== livePrHeadSha) {
    return {
      update: false,
      reason: `tested commit ${testedSha} != live PR head ${livePrHeadSha} (stale run)`,
    };
  }
  return { update: true, reason: "tested commit matches live PR head" };
}

/**
 * On pushes to `main`, selects merged `task/*` PRs into `main` whose task issue is
 * still OPEN and still has unticked CI boxes (self-healing for merged PRs whose
 * PR-head checklist update was skipped or merged early).
 *
 * Pure and conservative:
 * - Closed issues and issues with all CI boxes already ticked are never selected.
 * - Multiple merged PRs for the same task deduplicate to the highest PR number.
 *
 * @param {{
 *   mergedPrs: Array<object>,
 *   lock: Record<string, number>,
 *   issueInfoByNumber: Record<number, { state: string, ciChecked: number, ciTotal: number }>
 * }} input
 * @returns {Array<{ taskId: string, issueNumber: number, prNumber: number, branchName: string }>}
 */
export function selectTasksToReconcileOnMain(input) {
  const { mergedPrs, lock, issueInfoByNumber } = input;
  const byTaskId = new Map();

  for (const pr of mergedPrs ?? []) {
    const isMerged = pr.merged === true || Boolean(pr.merged_at);
    if (!isMerged) continue;
    if (pr.base?.ref !== "main") continue;
    const branchName = String(pr.head?.ref ?? "");
    const taskId = taskIdFromBranch(branchName);
    if (!taskId) continue;
    const issueNumber = Number(lock?.[taskId]);
    if (!issueNumber) continue;

    const existing = byTaskId.get(taskId);
    if (!existing || Number(pr.number) > Number(existing.prNumber)) {
      byTaskId.set(taskId, {
        taskId,
        issueNumber,
        prNumber: Number(pr.number),
        branchName,
      });
    }
  }

  const selected = [];
  for (const item of byTaskId.values()) {
    const info = issueInfoByNumber?.[item.issueNumber];
    if (!info || info.state !== "open") continue;
    if (info.ciTotal > 0 && info.ciChecked === info.ciTotal) continue;
    selected.push(item);
  }
  selected.sort((a, b) => a.prNumber - b.prNumber);
  return selected;
}
