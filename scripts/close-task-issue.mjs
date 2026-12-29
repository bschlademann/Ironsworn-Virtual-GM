/**
 * The ONLY script that closes task issues (at 100%).
 *
 * Usage (token from env, never from args):
 *   GITHUB_TOKEN=... node scripts/close-task-issue.mjs T2
 *   GITHUB_TOKEN=... node scripts/close-task-issue.mjs --issue 5
 *
 * Checks via the shared close gate:
 * - A PR from `task/<id-lowercase>` into `main` is MERGED.
 * - `ci` check run is green on that PR's head commit (for T1, graded pre-CI,
 *   green `ci` on `main` also counts).
 * - Every CI box and every grader box in the issue is `- [x]`.
 * - Label `grader: approved` is present.
 *
 * If anything is missing: posts/updates a `<!-- issue-close-blocked -->` comment
 * listing every missing item and exits 1 WITHOUT closing.
 * If everything is satisfied: closes via API with `state_reason: "completed"`
 * (never via auto-close keywords) and posts a `<!-- task-closed-100 -->` record.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

import {
  getIssue,
  updateIssue,
  upsertStickyComment,
  findPullRequestsByBranch,
  getPullRequest,
  isCheckRunGreen,
  isMainPushCiGreen,
  githubRequest,
} from "./lib/github.mjs";
import { resolveRepoSlug, getRepoRoot } from "./lib/repo.mjs";
import { evaluateTaskCloseGate, resolveTaskCiStatus, buildCloseBlockedCommentMarkdown, buildClosedOkMarkdown } from "./lib/close-gate.mjs";
import { taskIdFromIssueBody } from "./lib/issue-body.mjs";
import { TASK_ORDER } from "./lib/tasks-config.mjs";

const repoRoot = getRepoRoot();
const repo = resolveRepoSlug();
const ownerLogin = repo.split("/")[0];

function parseArgs(argv) {
  let taskId = null;
  let issueNumber = null;
  for (let i = 0; i < argv.length; i++) {
    const arg = argv[i];
    if (arg === "--task") taskId = argv[++i];
    else if (arg === "--issue") issueNumber = Number(argv[++i]);
    else if (/^(?:T|A)\d+$/i.test(arg)) taskId = arg.toUpperCase();
    else if (/^\d+$/.test(arg)) issueNumber = Number(arg);
    else throw new Error(`Unrecognized argument: ${arg}`);
  }
  if (!taskId && !issueNumber) {
    throw new Error("Pass a task ID (e.g. T2 or A1) or --issue <number>. Valid tasks: " + TASK_ORDER.join(", "));
  }
  return { taskId, issueNumber };
}

async function findIssueNumberForTask(taskId) {
  const lockPath = path.join(repoRoot, "tasks.lock.json");
  if (fs.existsSync(lockPath)) {
    const lock = JSON.parse(fs.readFileSync(lockPath, "utf8"));
    if (lock[taskId]) return Number(lock[taskId]);
  }

  const issues = await githubRequest(`/repos/${repo}/issues?state=all&per_page=100`);
  for (const issue of issues) {
    if (!issue.pull_request && taskIdFromIssueBody(issue.body ?? "") === taskId) {
      return issue.number;
    }
  }
  throw new Error(`No GitHub issue found for task ${taskId}`);
}

export async function runCloseTaskIssue(taskIdInput, issueNumberInput) {
  let issueNumber = issueNumberInput;
  if (!issueNumber) issueNumber = await findIssueNumberForTask(taskIdInput);

  const issue = await getIssue(repo, issueNumber);
  const taskId = taskIdFromIssueBody(issue.body ?? "") || taskIdInput;
  if (!taskId) throw new Error(`Issue #${issueNumber} is not a task issue (missing <!-- task-id:XX --> marker)`);
  if (taskIdInput && taskIdInput !== taskId) {
    throw new Error(`Mismatch: issue #${issueNumber} belongs to ${taskId}, not ${taskIdInput}`);
  }

  const labels = (issue.labels ?? []).map((l) => (typeof l === "string" ? l : l.name));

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

  if (!gate.canClose) {
    await upsertStickyComment(
      repo,
      issueNumber,
      "<!-- issue-close-blocked -->",
      buildCloseBlockedCommentMarkdown(taskId, gate)
    );
    console.error(`Cannot close #${issueNumber} (${taskId}) yet:`);
    for (const m of gate.missing) console.error(`  - ${m}`);
    console.error(`CI note: ${ciStatus.ciNote}`);
    return { closed: false, issueNumber, taskId, gate };
  }

  // Close (or ensure closed with state_reason "completed") via REST API.
  await updateIssue(repo, issueNumber, { state: "closed", state_reason: "completed" });

  await upsertStickyComment(
    repo,
    issueNumber,
    "<!-- task-closed-100 -->",
    buildClosedOkMarkdown(taskId, ciStatus.mergedPr, ciStatus.ciNote)
  );

  const verified = await getIssue(repo, issueNumber);
  console.log(
    `Closed #${issueNumber} (${taskId}): state=${verified.state}, state_reason=${verified.state_reason}. ${ciStatus.ciNote}`
  );
  return { closed: verified.state === "closed", issueNumber, taskId, gate };
}

// Run as CLI only when invoked directly (`node scripts/close-task-issue.mjs ...`).
if (process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url))) {
  if (!process.env.GITHUB_TOKEN) {
    console.error("GITHUB_TOKEN environment variable is required.");
    process.exit(1);
  }
  try {
    const { taskId, issueNumber } = parseArgs(process.argv.slice(2));
    const result = await runCloseTaskIssue(taskId, issueNumber);
    if (!result.closed) process.exit(1);
  } catch (err) {
    console.error(err);
    process.exit(1);
  }
}
