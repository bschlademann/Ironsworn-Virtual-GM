/**
 * Pure helpers for building GitHub issue bodies and reading task IDs back out.
 *
 * Pure = no network, no filesystem, no process.env. Easy to unit-test and safe
 * to reuse from setup scripts, CI runs, and close-guard runs.
 */

import {
  CI_START,
  CI_END,
  GRADER_START,
  GRADER_END,
  APPROVED_LABEL,
} from "./checklist.mjs";
import { labelsForTask, TASK_PREREQS } from "./tasks-config.mjs";

export function taskIdMarker(taskId) {
  return `<!-- task-id:${taskId} -->`;
}

/**
 * Reads `<!-- task-id:T2 -->` from an issue body (case-insensitive on ID).
 * @param {string} body
 * @returns {string | null}
 */
export function taskIdFromIssueBody(body) {
  if (typeof body !== "string") return null;
  const match = body.match(/<!--\s*task-id:\s*((?:T|A)\d+)\s*-->/i);
  return match ? match[1].toUpperCase() : null;
}

/**
 * Extracts one-line descriptions for case IDs from `- **T2-C1** description` lines
 * inside each task section of `tasks.md`.
 *
 * @param {string} markdown content of tasks.md
 * @returns {Record<string, Record<string, string>>} taskId -> caseId -> short text
 */
export function extractCaseDescriptions(markdown) {
  const result = {};
  let currentTaskId = null;

  for (const rawLine of markdown.split("\n")) {
    const heading = rawLine.match(/^## ([^\n]+)$/);
    if (heading) {
      const m = heading[1].match(/^((?:T|A)\d+)\s+–/);
      currentTaskId = m ? m[1] : null;
      if (currentTaskId && !result[currentTaskId]) result[currentTaskId] = {};
      continue;
    }
    if (!currentTaskId) continue;

    const bullet = rawLine.match(/^- \*\*((?:T|A)\d+-C\d+)\*\*\s*(.*)$/);
    if (bullet && bullet[1].startsWith(`${currentTaskId}-`)) {
      let desc = bullet[2].trim().replace(/\s+/g, " ");
      if (desc.length > 220) desc = desc.slice(0, 217).trimEnd() + "...";
      result[currentTaskId][bullet[1]] = desc;
    }
  }

  return result;
}

/**
 * Builds checklist line with a stable HTML key at the end.
 */
function checkboxLine(checked, text, key) {
  return `- [${checked ? "x" : " "}] ${text} <!-- ${key} -->`;
}

/**
 * Builds the full Markdown body of a task issue with two marker-delimited checklists.
 *
 * IMPORTANT: Never put `- [ ]` anywhere outside the two marker blocks — the
 * checklist summarizer counts any unchecked `- [ ]` in the body as incomplete.
 *
 * @param {{
 *   task: { id: string, title: string, goal: string, whyNow: string, caseIds: string[], acceptanceBullets: string[] },
 *   caseDescriptions?: Record<string, string>,
 *   manualItems?: string[],
 *   backfillT1?: null | { prUrl: string, prNumber: number, mergeSha: string, notes: string }
 * }} input
 * @returns {string}
 */
export function buildIssueBody(input) {
  const { task, caseDescriptions = {}, manualItems = [], backfillT1 = null } = input;
  const id = task.id;
  const isApprovedBackfill = Boolean(backfillT1);
  const prereqs = TASK_PREREQS[id] ?? [];
  const prereqText = prereqs.length === 0 ? "None (first task)" : prereqs.join(", ");
  const branchName = `task/${id.toLowerCase()}`;

  const lines = [];
  lines.push(taskIdMarker(id));
  lines.push(`## ${id} – ${task.title}`);
  lines.push("");
  lines.push(`**Goal:** ${task.goal}`);
  lines.push("");
  lines.push(`**Why now?** ${task.whyNow}`);
  lines.push("");
  lines.push(`- **Branch:** \`${branchName}\` (Pull Request into \`main\`)`);
  lines.push(`- **Prerequisite tasks:** ${prereqText} (their issues must be closed at 100%)`);
  lines.push(`- **Full specification:** \`tasks.md\`, section \`${id}\` (single source of truth)`);
  lines.push("");

  if (backfillT1) {
    lines.push("### Backfill record (graded before CI existed)");
    lines.push("");
    lines.push(`- **Score:** **10/10** — closed (100%)`);
    lines.push(`- **Pull Request:** [#${backfillT1.prNumber}](${backfillT1.prUrl}) merged into \`main\` (merge commit \`${backfillT1.mergeSha}\`)`);
    lines.push(`- **Grader notes:** ${backfillT1.notes}`);
    lines.push(`- **CI note:** ${id} was graded manually on its PR before GitHub Actions CI existed (\`plan.md\` §8). CI boxes below are ticked from that 10/10 review; the close gate also verifies green CI on \`main\`.`);
    lines.push("");
  }

  if (task.acceptanceBullets.length > 0) {
    lines.push("### Acceptance criteria (from `tasks.md`)");
    lines.push("");
    for (const bullet of task.acceptanceBullets) {
      // Plain bullet on purpose: do NOT use `- [ ]` outside the checklist markers.
      lines.push(`- ${bullet}`);
    }
    lines.push("");
  }

  lines.push("### Auto-checked by CI");
  lines.push("");
  lines.push(CI_START);
  lines.push(checkboxLine(isApprovedBackfill, "Typecheck (`npm run typecheck`) passes", "ci:typecheck"));
  lines.push(checkboxLine(isApprovedBackfill, "Learner tests (`npm test`) and grader script unit tests (`node --test`) pass", "ci:unit-tests"));
  lines.push(checkboxLine(isApprovedBackfill, "Grader reference tests (`exam-tests/`) for this task and prerequisites pass", "ci:exam-tests"));
  lines.push(checkboxLine(isApprovedBackfill, "Static checks pass (Math.random placement, layer boundaries, allowed changed files, no auto-close keywords, rulebook untracked, prerequisite issues closed)", "ci:static"));
  for (const caseId of task.caseIds) {
    const desc = caseDescriptions[caseId] ? ` — ${caseDescriptions[caseId]}` : ` test passes in \`tests/\``;
    lines.push(checkboxLine(isApprovedBackfill, `Case \`${caseId}\`${desc}`, `ci:case:${caseId}`));
  }
  lines.push(CI_END);
  lines.push("");

  lines.push("### Checked by grader (10/10 required)");
  lines.push("");
  lines.push(GRADER_START);
  lines.push(checkboxLine(isApprovedBackfill, "Graded **10/10** against the rubric (`plan.md` §8)", "grader:score"));
  lines.push(checkboxLine(isApprovedBackfill, "Code readability & idiomatic TypeScript (explicit `{ }`, clear names, clean structure)", "grader:readability"));
  lines.push(checkboxLine(isApprovedBackfill, "Learner can explain the rule reasoning and *Why now?* for this task", "grader:why"));
  lines.push(checkboxLine(isApprovedBackfill, "Pull request reviewed and merged into `main`", "grader:pr-merged"));
  manualItems.forEach((item, index) => {
    lines.push(checkboxLine(isApprovedBackfill, item, `grader:manual-${index + 1}`));
  });
  lines.push(GRADER_END);
  lines.push("");

  lines.push("### Closure rule");
  lines.push("");
  lines.push("- This issue closes **only** when every CI box and every grader box above is `- [x]`, label `grader: approved` is present, the PR is merged, and CI is green — via the grader close script.");
  lines.push("- Reference this issue in commits and PRs with `refs` only (never GitHub auto-close keywords).");
  lines.push("");

  return lines.join("\n");
}

export function labelsForTaskIssue(taskId, approved = false) {
  const labels = [...labelsForTask(taskId)];
  if (approved && !labels.includes(APPROVED_LABEL)) labels.push(APPROVED_LABEL);
  return labels;
}

/**
 * Fills the `Issue` column of the `## Exam Log` table in `tasks.md` with `#<number>`.
 * Leaves every other column and row untouched.
 *
 * @param {string} markdown
 * @param {Record<string, number>} issueNumbersByTaskId
 * @returns {string}
 */
export function fillExamLogIssueNumbers(markdown, issueNumbersByTaskId) {
  const logStart = markdown.indexOf("## Exam Log");
  if (logStart === -1) throw new Error("tasks.md is missing the ## Exam Log section");

  const before = markdown.slice(0, logStart);
  const logSection = markdown.slice(logStart);
  const updated = logSection
    .split("\n")
    .map((line) => {
      const m = line.match(/^\|\s*((?:T|A)\d+)\s*\|([^|]*)\|(.*)$/);
      if (!m) return line;
      const taskId = m[1];
      const num = issueNumbersByTaskId[taskId];
      if (!num) return line;
      return `| ${taskId} | #${num} |${m[3]}`;
    })
    .join("\n");

  return before + updated;
}
