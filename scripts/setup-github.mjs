/**
 * One-time (idempotent) GitHub setup for the Ironsworn Virtual GM course:
 * 1. Creates labels and milestones (M0-M4) if missing.
 * 2. Creates one issue per task (T1-A10) with Goal, Why now?, and both checklists,
 *    locating existing issues via their `<!-- task-id:XX -->` marker.
 *    - T1 is backfilled as 10/10 (approved, all boxes ticked, PR #1 link) but left
 *      OPEN so it can be closed through the real close script once CI is green.
 *    - T2-A10 are created open with unticked checklists.
 * 3. Writes `tasks.lock.json` (task ID -> issue number) on main.
 * 4. Fills the `Issue` column of the Exam Log in `tasks.md`.
 * 5. Enables `delete_branch_on_merge` on the repository.
 *
 * Run locally with:
 *   GITHUB_TOKEN=... node scripts/setup-github.mjs
 *
 * Safe to re-run: existing labels, milestones, and issues are never duplicated.
 */

import fs from "node:fs";
import path from "node:path";

import {
  githubRequest,
  getIssue,
} from "./lib/github.mjs";
import { resolveRepoSlug, getRepoRoot } from "./lib/repo.mjs";
import { parseTaskCatalog } from "./lib/exam-plan.mjs";
import {
  TASK_ORDER,
  MILESTONES,
  LABEL_DEFINITIONS,
  MANUAL_ACCEPTANCE_ITEMS,
  milestoneTitleForTask,
} from "./lib/tasks-config.mjs";
import {
  buildIssueBody,
  labelsForTaskIssue,
  extractCaseDescriptions,
  fillExamLogIssueNumbers,
  taskIdFromIssueBody,
} from "./lib/issue-body.mjs";

const repoRoot = getRepoRoot();
const repo = resolveRepoSlug();

if (!process.env.GITHUB_TOKEN) {
  console.error("GITHUB_TOKEN environment variable is required.");
  process.exit(1);
}

async function ensureLabels() {
  const existing = await githubRequest(`/repos/${repo}/labels?per_page=100`);
  const existingNames = new Set(existing.map((label) => label.name));

  for (const def of LABEL_DEFINITIONS) {
    if (existingNames.has(def.name)) {
      console.log(`Label exists: ${def.name}`);
      continue;
    }
    await githubRequest(`/repos/${repo}/labels`, { method: "POST", body: def });
    console.log(`Created label: ${def.name}`);
  }
}

async function ensureMilestones() {
  const existing = await githubRequest(`/repos/${repo}/milestones?state=all&per_page=100`);
  const byTitle = new Map(existing.map((m) => [m.title, m]));

  for (const m of MILESTONES) {
    if (byTitle.has(m.title)) {
      console.log(`Milestone exists: ${m.title} (#${byTitle.get(m.title).number})`);
      continue;
    }
    const created = await githubRequest(`/repos/${repo}/milestones`, {
      method: "POST",
      body: { title: m.title, description: m.description, state: "open" },
    });
    byTitle.set(created.title, created);
    console.log(`Created milestone: ${m.title} (#${created.number})`);
  }
  return byTitle;
}

async function listAllIssues() {
  const issues = [];
  let page = 1;
  while (true) {
    const batch = await githubRequest(`/repos/${repo}/issues?state=all&per_page=100&page=${page}`);
    issues.push(...batch.filter((item) => !item.pull_request));
    if (batch.length < 100) break;
    page++;
  }
  return issues;
}

async function main() {
  await ensureLabels();
  const milestonesByTitle = await ensureMilestones();

  const tasksMdPath = path.join(repoRoot, "tasks.md");
  const tasksMd = fs.readFileSync(tasksMdPath, "utf8");
  const catalog = parseTaskCatalog(tasksMd);
  const byId = new Map(catalog.map((t) => [t.id, t]));
  const caseDescriptions = extractCaseDescriptions(tasksMd);

  const existingIssues = await listAllIssues();
  const issueNumberByTaskId = {};

  for (const taskId of TASK_ORDER) {
    const task = byId.get(taskId);
    if (!task) throw new Error(`Task ${taskId} missing from tasks.md`);

    const existing = existingIssues.find((issue) => taskIdFromIssueBody(issue.body ?? "") === taskId);
    const milestoneTitle = milestoneTitleForTask(taskId);
    const milestone = milestonesByTitle.get(milestoneTitle);
    if (!milestone) throw new Error(`Milestone not found: ${milestoneTitle}`);

    if (existing) {
      issueNumberByTaskId[taskId] = existing.number;
      console.log(`Issue for ${taskId} already exists: #${existing.number} (${existing.state})`);
      continue;
    }

    const isT1 = taskId === "T1";
    const body = buildIssueBody({
      task,
      caseDescriptions: caseDescriptions[taskId] ?? {},
      manualItems: MANUAL_ACCEPTANCE_ITEMS[taskId] ?? [],
      backfillT1: isT1
        ? {
            prUrl: `https://github.com/${repo}/pull/1`,
            prNumber: 1,
            mergeSha: "713cc6d",
            notes:
              "PR #1 merged (merge `713cc6d`); 5/5 Vitest cases green, typecheck clean, strict options, explained Expected/Received; graded pre-CI at 10/10.",
          }
        : null,
    });

    const created = await githubRequest(`/repos/${repo}/issues`, {
      method: "POST",
      body: {
        title: `${task.id} – ${task.title}`,
        body,
        labels: labelsForTaskIssue(taskId, isT1),
        milestone: milestone.number,
      },
    });
    issueNumberByTaskId[taskId] = created.number;
    existingIssues.push(created);
    console.log(`Created issue for ${taskId}: #${created.number} (${created.title})`);
  }

  // Verify every mapped issue exists and write tasks.lock.json deterministically.
  const lock = {};
  for (const taskId of TASK_ORDER) {
    const num = issueNumberByTaskId[taskId];
    const verified = await getIssue(repo, num);
    if (!taskIdFromIssueBody(verified.body ?? "")) {
      throw new Error(`Issue #${num} is missing task-id marker for ${taskId}`);
    }
    lock[taskId] = num;
  }

  const lockPath = path.join(repoRoot, "tasks.lock.json");
  const lockJson = JSON.stringify(lock, null, 2) + "\n";
  const oldLock = fs.existsSync(lockPath) ? fs.readFileSync(lockPath, "utf8") : null;
  if (oldLock !== lockJson) {
    fs.writeFileSync(lockPath, lockJson, "utf8");
    console.log("Wrote tasks.lock.json");
  } else {
    console.log("tasks.lock.json already up to date");
  }

  const updatedTasksMd = fillExamLogIssueNumbers(tasksMd, lock);
  if (updatedTasksMd !== tasksMd) {
    fs.writeFileSync(tasksMdPath, updatedTasksMd, "utf8");
    console.log("Updated Issue column in tasks.md Exam Log");
  }

  // Enable automatic branch deletion after PR merge.
  const repoSettings = await githubRequest(`/repos/${repo}`, {
    method: "PATCH",
    body: { delete_branch_on_merge: true },
  });
  console.log(`Repository delete_branch_on_merge = ${repoSettings.delete_branch_on_merge}`);

  console.log("\nTask issue map:", JSON.stringify(lock));
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
