/**
 * Single CI entry point called by `.github/workflows/ci.yml`.
 *
 * Why one script runs all gates instead of separate YAML steps:
 * - It never aborts on the first failure (runs every gate via spawnSync and
 *   collects all results), so the learner sees EVERY failing gate at once and
 *   the issue checklist + sticky comment are always updated.
 * - It also handles the `issues.closed` premature-close guard event.
 * - It NEVER commits or pushes to the repository (only calls GitHub issue/PR APIs).
 */

import fs from "node:fs";
import path from "node:path";
import { spawnSync } from "node:child_process";

import {
  getIssue,
  updateIssue,
  upsertStickyComment,
  getPullRequestFiles,
  getPullRequestCommits,
  findPullRequestsByBranch,
  getPullRequest,
  isCheckRunGreen,
  githubRequest,
} from "./lib/github.mjs";
import { updateCiChecklist, summarizeChecklists } from "./lib/checklist.mjs";
import {
  checkMathRandomPlacement,
  checkLayerBoundaries,
  checkAllowedChangedFiles,
  checkNoAutoCloseKeywords,
  checkRulebookUntracked,
} from "./lib/static-checks.mjs";
import {
  parseTaskCatalog,
  selectExamFiles,
  evaluateCaseResults,
  taskIdFromBranch,
  buildCiSummaryMarkdown,
} from "./lib/exam-plan.mjs";
import {
  buildCiResultsByKey,
  shouldUpdatePrHeadChecklist,
  selectTasksToReconcileOnMain,
} from "./lib/ci-gates.mjs";
import { EXAM_MANIFEST, TASK_PREREQS } from "./lib/tasks-config.mjs";
import { resolveRepoSlug, getRepoRoot } from "./lib/repo.mjs";
import { runIssueCloseGuard } from "./guard-issue-close.mjs";

const repoRoot = getRepoRoot();

function runCommand(command, args, quiet = false) {
  const result = spawnSync(command, args, {
    cwd: repoRoot,
    encoding: "utf8",
    maxBuffer: 50 * 1024 * 1024,
    shell: process.platform === "win32" && command === "npm",
    env: process.env,
  });
  const stdout = result.stdout ?? "";
  const stderr = result.stderr ?? "";
  if (!quiet) {
    if (stdout) process.stdout.write(stdout);
    if (stderr) process.stderr.write(stderr);
  }
  return { status: result.status ?? 1, stdout, stderr };
}

function listTsFilesUnder(relDir) {
  const absDir = path.join(repoRoot, relDir);
  if (!fs.existsSync(absDir)) return [];
  const out = [];
  for (const entry of fs.readdirSync(absDir, { withFileTypes: true })) {
    const rel = `${relDir}/${entry.name}`;
    if (entry.isDirectory()) {
      out.push(...listTsFilesUnder(rel));
    } else if (entry.name.endsWith(".ts")) {
      out.push({ path: rel, source: fs.readFileSync(path.join(repoRoot, rel), "utf8") });
    }
  }
  return out;
}

function readGitHubEvent() {
  const eventPath = process.env.GITHUB_EVENT_PATH;
  if (!eventPath || !fs.existsSync(eventPath)) {
    return { event: {}, eventName: process.env.GITHUB_EVENT_NAME ?? "local" };
  }
  return {
    event: JSON.parse(fs.readFileSync(eventPath, "utf8")),
    eventName: process.env.GITHUB_EVENT_NAME ?? "unknown",
  };
}

function appendStepSummary(markdown) {
  const summaryFile = process.env.GITHUB_STEP_SUMMARY;
  if (summaryFile) {
    fs.appendFileSync(summaryFile, markdown + "\n", "utf8");
  }
}

/**
 * On `push` to `main`, reconciles the CI checklist of any merged task PR whose
 * issue is still open with unticked CI boxes (e.g. merged before checklist sync).
 * Every box comes from real gate results on `main` (this job's typecheck/unit
 * runs plus fresh reference-test runs and static checks on the merged PR).
 * Closed issues and issues with 100% CI boxes ticked are never touched.
 */
async function reconcileMergedTasksOnMain(ctx) {
  const {
    repo,
    repoRoot,
    lock,
    catalog,
    learnerJson,
    typecheckOk,
    learnerTestsOk,
    scriptTestsOk,
    unitTestsOk,
    mathViolations,
    layerViolations,
    rulebookViolations,
  } = ctx;

  const recentPrs = await githubRequest(
    `/repos/${repo}/pulls?state=closed&base=main&sort=updated&direction=desc&per_page=20`
  );
  const mergedPrs = (recentPrs ?? []).filter(
    (pr) => pr.merged_at && pr.base?.ref === "main" && taskIdFromBranch(pr.head?.ref)
  );
  if (mergedPrs.length === 0) return;

  const candidateIssueNumbers = new Set();
  for (const pr of mergedPrs) {
    const taskId = taskIdFromBranch(pr.head?.ref);
    const issueNumber = Number(lock[taskId]);
    if (issueNumber) candidateIssueNumbers.add(issueNumber);
  }

  const issueInfoByNumber = {};
  for (const issueNumber of candidateIssueNumbers) {
    const issue = await getIssue(repo, issueNumber);
    const summary = summarizeChecklists(issue.body ?? "");
    issueInfoByNumber[issueNumber] = {
      state: issue.state,
      ciChecked: summary.ci.checked,
      ciTotal: summary.ci.total,
    };
  }

  const toReconcile = selectTasksToReconcileOnMain({
    mergedPrs,
    lock,
    issueInfoByNumber,
  });
  if (toReconcile.length === 0) {
    console.log("\nNo open task issues with unticked CI boxes need reconciliation on main.");
    return;
  }

  const vitestEntry = path.join("node_modules", "vitest", "vitest.mjs");

  for (const item of toReconcile) {
    const { taskId, issueNumber, prNumber } = item;
    console.log(`\n--- Reconciling open task issue #${issueNumber} (${taskId}) from merged PR #${prNumber} on main ---`);

    const mergedPr = await getPullRequest(repo, prNumber);
    const issue = await getIssue(repo, issueNumber);
    if (issue.state !== "open") continue;

    const taskExam = selectExamFiles({
      currentTaskId: taskId,
      manifest: EXAM_MANIFEST,
      prereqs: TASK_PREREQS,
      exists: (p) => fs.existsSync(path.join(repoRoot, p)),
      readText: (p) => fs.readFileSync(path.join(repoRoot, p), "utf8"),
    });
    let taskExamTestsOk = false;
    if (taskExam.length > 0) {
      console.log(`Running task reference tests on main for ${taskId}:`, taskExam.map((e) => e.file).join(", "));
      const examRun = runCommand(process.execPath, [
        vitestEntry,
        "run",
        "--config",
        "vitest.exam.config.ts",
        ...taskExam.map((e) => e.file),
      ]);
      taskExamTestsOk = examRun.status === 0;
    }

    const caseIds = catalog.find((t) => t.id === taskId)?.caseIds ?? [];
    const { caseResults, details: caseDetails } = evaluateCaseResults(learnerJson, caseIds);

    const prFiles = await getPullRequestFiles(repo, prNumber);
    const allowedFileViolations = checkAllowedChangedFiles(
      prFiles.map((f) => f.filename),
      String(mergedPr.head?.ref ?? item.branchName)
    );
    const prCommits = await getPullRequestCommits(repo, prNumber);
    const keywordViolations = checkNoAutoCloseKeywords({
      prTitle: mergedPr.title,
      prBody: mergedPr.body ?? "",
      commitMessages: prCommits.map((c) => c.commit.message),
    });
    const prereqViolations = [];
    for (const prereqId of TASK_PREREQS[taskId] ?? []) {
      const prereqIssueNumber = lock[prereqId];
      if (!prereqIssueNumber) {
        prereqViolations.push(`Prerequisite ${prereqId} has no issue number in tasks.lock.json`);
        continue;
      }
      const prereqIssue = await getIssue(repo, prereqIssueNumber);
      if (prereqIssue.state !== "closed") {
        prereqViolations.push(
          `Prerequisite ${prereqId} issue #${prereqIssueNumber} is not closed yet — prerequisite issues must close at 100% before this task can complete`
        );
      }
    }

    const violationsByCheck = {
      "Math.random placement": mathViolations,
      "Layer boundaries (fs / fetch / hidden clocks)": layerViolations,
      "Rulebook untracked": rulebookViolations,
      "Allowed changed files on task branch": allowedFileViolations,
      "No auto-close keywords": keywordViolations,
      "Prerequisite issues closed": prereqViolations,
    };
    const staticCheckOk = Object.values(violationsByCheck).every((v) => v.length === 0);

    const resultsByKey = buildCiResultsByKey({
      typecheck: typecheckOk,
      unitTests: unitTestsOk,
      examTests: taskExamTestsOk,
      staticCheck: staticCheckOk,
      caseResults,
    });

    const updatedBody = updateCiChecklist(issue.body ?? "", resultsByKey);
    if (updatedBody !== issue.body) {
      await updateIssue(repo, issueNumber, { body: updatedBody });
      console.log(`Updated CI checklist on issue #${issueNumber} (${taskId}) via main push reconcile.`);
    }

    const summary = summarizeChecklists(updatedBody);
    const gateStatuses = {
      "Typecheck (`npm run typecheck`)": typecheckOk,
      "Learner tests (`npm test`)": learnerTestsOk,
      "Grader script tests (`node --test`)": scriptTestsOk,
      "Grader reference tests (`exam-tests/`)": taskExamTestsOk,
      "Static & policy checks": staticCheckOk,
    };
    const labels = (issue.labels ?? []).map((l) => (typeof l === "string" ? l : l.name));
    const markdown = buildCiSummaryMarkdown({
      taskId,
      resultsByKey,
      caseDetails,
      violationsByCheck,
      summary,
      gateStatuses,
      labels,
    });
    await upsertStickyComment(repo, issueNumber, "<!-- ci-status-comment -->", markdown);
    appendStepSummary(markdown);
  }
}

async function main() {
  const { event, eventName } = readGitHubEvent();
  const repo = resolveRepoSlug();

  // 1. Special event: someone/something closed an issue -> run premature-close guard.
  if (eventName === "issues") {
    if (event.action === "closed" && event.issue?.number) {
      const result = await runIssueCloseGuard(repo, event.issue.number);
      console.log("Issue close guard result:", JSON.stringify(result));
    } else {
      console.log(`Ignoring issues event action=${event.action}`);
    }
    // Exit 0 after handling: the guard fixed policy violations; workflow should
    // not paint `main` red when enforcement succeeded.
    return;
  }

  // 2. Normal CI gates for pull_request, push (main), etc.
  if (!process.env.GITHUB_TOKEN) {
    throw new Error("GITHUB_TOKEN is required to update issue checklists and comments");
  }

  const pr = eventName === "pull_request" ? event.pull_request : null;
  const branchName = pr
    ? pr.head.ref
    : (process.env.GITHUB_HEAD_REF || process.env.GITHUB_REF_NAME || "main");
  const currentTaskId = pr ? taskIdFromBranch(branchName) : null;

  const lockPath = path.join(repoRoot, "tasks.lock.json");
  const lock = fs.existsSync(lockPath) ? JSON.parse(fs.readFileSync(lockPath, "utf8")) : {};

  const resultsDir = path.join(repoRoot, ".ci-results");
  fs.mkdirSync(resultsDir, { recursive: true });

  console.log(`=== Running CI gates (event=${eventName}, branch=${branchName}, task=${currentTaskId}) ===`);

  // Gate A: Typecheck.
  console.log("\n--- Gate: typecheck (npm run typecheck) ---");
  const typecheckRun = runCommand("npm", ["run", "typecheck"]);
  const typecheckOk = typecheckRun.status === 0;

  // Gate B1: Learner unit tests (Vitest) with JSON report for case IDs.
  console.log("\n--- Gate: learner tests (npm test) ---");
  const learnerReportRel = ".ci-results/vitest-learner.json";
  const learnerReportAbs = path.join(repoRoot, learnerReportRel);
  if (fs.existsSync(learnerReportAbs)) fs.rmSync(learnerReportAbs);
  const learnerRun = runCommand("npm", [
    "test",
    "--",
    "--reporter=default",
    "--reporter=json",
    `--outputFile.json=${learnerReportRel}`,
  ]);
  const learnerTestsOk = learnerRun.status === 0;
  let learnerJson = null;
  try {
    if (fs.existsSync(learnerReportAbs)) {
      learnerJson = JSON.parse(fs.readFileSync(learnerReportAbs, "utf8"));
    }
  } catch (err) {
    console.error("Could not parse learner Vitest JSON report:", err.message);
  }

  // Gate B2: Grader's own script unit tests (node:test, outside learner tests/).
  console.log("\n--- Gate: grader script unit tests (node --test) ---");
  const testDir = path.join(repoRoot, "scripts/test");
  const scriptTestFiles = fs
    .readdirSync(testDir)
    .filter((f) => f.endsWith(".test.mjs"))
    .sort()
    .map((f) => path.join("scripts", "test", f));
  const scriptTestsRun = runCommand(process.execPath, ["--test", ...scriptTestFiles]);
  const scriptTestsOk = scriptTestsRun.status === 0;
  const unitTestsOk = learnerTestsOk && scriptTestsOk;

  // Gate C: Grader reference tests (exam-tests/) via separate Vitest config.
  console.log("\n--- Gate: reference tests (exam-tests/) ---");
  const selectedExam = selectExamFiles({
    currentTaskId,
    manifest: EXAM_MANIFEST,
    prereqs: TASK_PREREQS,
    exists: (p) => fs.existsSync(path.join(repoRoot, p)),
    readText: (p) => fs.readFileSync(path.join(repoRoot, p), "utf8"),
  });
  let examTestsOk = true;
  if (selectedExam.length === 0) {
    console.log("No reference test files apply on this ref yet (passes vacuously).");
  } else {
    const examFiles = selectedExam.map((entry) => entry.file);
    console.log("Running reference test files:", examFiles.join(", "));
    const vitestEntry = path.join("node_modules", "vitest", "vitest.mjs");
    const examRun = runCommand(process.execPath, [
      vitestEntry,
      "run",
      "--config",
      "vitest.exam.config.ts",
      ...examFiles,
    ]);
    examTestsOk = examRun.status === 0;
  }

  // Gate D: Static & policy checks.
  console.log("\n--- Gate: static & policy checks ---");
  const tsFiles = [
    ...listTsFilesUnder("src"),
    ...listTsFilesUnder("tests"),
    ...listTsFilesUnder("exam-tests"),
  ];
  const mathViolations = checkMathRandomPlacement(tsFiles);
  const layerViolations = checkLayerBoundaries(tsFiles);

  const gitLsFiles = runCommand("git", ["ls-files"], true);
  const trackedPaths = gitLsFiles.stdout.split(/\r?\n/).filter(Boolean);
  const rulebookViolations = checkRulebookUntracked(trackedPaths);

  let allowedFileViolations = [];
  let keywordViolations = [];
  if (pr) {
    const prFiles = await getPullRequestFiles(repo, pr.number);
    allowedFileViolations = checkAllowedChangedFiles(
      prFiles.map((f) => f.filename),
      branchName
    );
    const prCommits = await getPullRequestCommits(repo, pr.number);
    keywordViolations = checkNoAutoCloseKeywords({
      prTitle: pr.title,
      prBody: pr.body ?? "",
      commitMessages: prCommits.map((c) => c.commit.message),
    });
  }

  const prereqViolations = [];
  if (currentTaskId) {
    for (const prereqId of TASK_PREREQS[currentTaskId] ?? []) {
      const prereqIssueNumber = lock[prereqId];
      if (!prereqIssueNumber) {
        prereqViolations.push(`Prerequisite ${prereqId} has no issue number in tasks.lock.json`);
        continue;
      }
      const prereqIssue = await getIssue(repo, prereqIssueNumber);
      if (prereqIssue.state !== "closed") {
        prereqViolations.push(
          `Prerequisite ${prereqId} issue #${prereqIssueNumber} is not closed yet — prerequisite issues must close at 100% before this task can complete`
        );
      }
    }
  }

  const violationsByCheck = {
    "Math.random placement": mathViolations,
    "Layer boundaries (fs / fetch / hidden clocks)": layerViolations,
    "Rulebook untracked": rulebookViolations,
    "Allowed changed files on task branch": allowedFileViolations,
    "No auto-close keywords": keywordViolations,
    "Prerequisite issues closed": prereqViolations,
  };
  const staticOk = Object.values(violationsByCheck).every((v) => v.length === 0);
  for (const [name, list] of Object.entries(violationsByCheck)) {
    if (list.length > 0) {
      console.log(`FAIL ${name}:`);
      for (const v of list) console.log(`  - ${v}`);
    } else {
      console.log(`PASS ${name}`);
    }
  }

  // Case ID results from learner tests (task branches only).
  const tasksMd = fs.readFileSync(path.join(repoRoot, "tasks.md"), "utf8");
  const catalog = parseTaskCatalog(tasksMd);
  const caseIds = currentTaskId
    ? (catalog.find((t) => t.id === currentTaskId)?.caseIds ?? [])
    : [];
  const { caseResults, details: caseDetails } = evaluateCaseResults(learnerJson, caseIds);
  const allCasesOk = Object.values(caseResults).every((v) => v === true);

  const resultsByKey = buildCiResultsByKey({
    typecheck: typecheckOk,
    unitTests: unitTestsOk,
    examTests: examTestsOk,
    staticCheck: staticOk,
    caseResults,
  });

  const gateStatuses = {
    "Typecheck (`npm run typecheck`)": typecheckOk,
    "Learner tests (`npm test`)": learnerTestsOk,
    "Grader script tests (`node --test`)": scriptTestsOk,
    "Grader reference tests (`exam-tests/`)": examTestsOk,
    "Static & policy checks": staticOk,
  };

  // 3. Update task issue checklist ONLY on pull_request runs whose tested commit
  //    matches the PR's live head SHA on GitHub (never on stale/superseded commits).
  //    Why `git rev-parse HEAD` instead of GITHUB_SHA: on pull_request events
  //    GitHub sets GITHUB_SHA to a temporary merge-preview commit, whereas ci.yml
  //    checks out pull_request.head.sha. Comparing pr.head.sha to GITHUB_SHA
  //    always mismatches and wrongly skips every PR checklist update.
  const issueNumberForTask = currentTaskId ? lock[currentTaskId] : null;
  const testedSha = runCommand("git", ["rev-parse", "HEAD"], true).stdout.trim();
  let livePrHeadSha = null;
  if (pr) {
    const livePr = await getPullRequest(repo, pr.number);
    livePrHeadSha = livePr.head?.sha ?? null;
  }
  const checklistDecision = shouldUpdatePrHeadChecklist({
    eventName,
    currentTaskId,
    issueNumber: issueNumberForTask,
    testedSha,
    livePrHeadSha,
  });

  if (checklistDecision.update) {
    const issue = await getIssue(repo, issueNumberForTask);
    const updatedBody = updateCiChecklist(issue.body ?? "", resultsByKey);
    if (updatedBody !== issue.body) {
      await updateIssue(repo, issueNumberForTask, { body: updatedBody });
      console.log(`Updated CI checklist on issue #${issueNumberForTask} (${currentTaskId}).`);
    } else {
      console.log(`Issue #${issueNumberForTask} CI checklist unchanged.`);
    }

    const labels = (issue.labels ?? []).map((l) => (typeof l === "string" ? l : l.name));
    const summary = summarizeChecklists(updatedBody);
    const markdown = buildCiSummaryMarkdown({
      taskId: currentTaskId,
      resultsByKey,
      caseDetails,
      violationsByCheck,
      summary,
      gateStatuses,
      labels,
    });

    // Post/upsert sticky status comment on both the task issue and the PR (never spams new comments).
    await upsertStickyComment(repo, issueNumberForTask, "<!-- ci-status-comment -->", markdown);
    await upsertStickyComment(repo, pr.number, "<!-- ci-status-comment -->", markdown);
    appendStepSummary(markdown);
  } else {
    if (pr && currentTaskId && issueNumberForTask) {
      console.log(`Skipping issue checklist update: ${checklistDecision.reason}`);
    }
    let summary = { ci: { checked: 0, total: 0 }, grader: { checked: 0, total: 0 }, allBoxesChecked: false, uncheckedTexts: [] };
    if (issueNumberForTask) {
      const issue = await getIssue(repo, issueNumberForTask);
      summary = summarizeChecklists(issue.body ?? "");
    }
    const markdown = buildCiSummaryMarkdown({
      taskId: currentTaskId,
      resultsByKey,
      caseDetails,
      violationsByCheck,
      summary,
      gateStatuses,
      labels: [],
    });
    appendStepSummary(markdown);

    // On non-task PRs (e.g. guided edit branch), leave a sticky status comment on the PR itself.
    if (pr && !currentTaskId) {
      await upsertStickyComment(repo, pr.number, "<!-- ci-status-comment -->", markdown);
    }
  }

  // 4. On pushes to main, reconcile any merged task PR whose issue is still open
  //    with unticked CI boxes, using real gate results on main.
  if (eventName === "push") {
    await reconcileMergedTasksOnMain({
      repo,
      repoRoot,
      lock,
      catalog,
      learnerJson,
      typecheckOk,
      learnerTestsOk,
      scriptTestsOk,
      unitTestsOk,
      mathViolations,
      layerViolations,
      rulebookViolations,
    });
  }

  // Save machine-readable CI report locally (gitignored) for debugging.
  fs.writeFileSync(
    path.join(resultsDir, "summary.json"),
    JSON.stringify(
      {
        eventName,
        branchName,
        currentTaskId,
        resultsByKey,
        caseDetails,
        violationsByCheck,
        selectedExam,
        gateStatuses,
      },
      null,
      2
    ) + "\n",
    "utf8"
  );

  const overallOk = typecheckOk && unitTestsOk && examTestsOk && staticOk && allCasesOk;
  console.log(`\n=== CI overall result: ${overallOk ? "PASS (exit 0)" : "FAIL (exit 1)"} ===`);
  process.exitCode = overallOk ? 0 : 1;
}

main().catch((err) => {
  console.error("CI runner crashed:", err);
  process.exitCode = 1;
});
