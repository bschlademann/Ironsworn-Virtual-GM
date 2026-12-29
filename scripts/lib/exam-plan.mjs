/**
 * Pure functions that map test runs and task selection onto CI results.
 */

/**
 * Parses `tasks.md` into structured task sections so `tasks.md` stays the single
 * source of truth for Goal, Why now, case IDs, and acceptance criteria.
 *
 * @param {string} markdown content of tasks.md
 */
export function parseTaskCatalog(markdown) {
  const headings = [];
  const headingRegex = /^## ([^\n]+)$/gm;
  let headingMatch = headingRegex.exec(markdown);
  while (headingMatch !== null) {
    headings.push({ text: headingMatch[1].trim(), start: headingMatch.index, end: headingRegex.lastIndex });
    headingMatch = headingRegex.exec(markdown);
  }

  const tasks = [];
  for (let i = 0; i < headings.length; i++) {
    const sectionTitleMatch = headings[i].text.match(/^((?:T|A)\d+) – (.+)$/);
    if (!sectionTitleMatch) continue; // skips "## Git ..." or "## Exam Log"

    const id = sectionTitleMatch[1];
    const title = sectionTitleMatch[2].trim();
    const sliceEnd = i + 1 < headings.length ? headings[i + 1].start : markdown.length;
    const body = markdown.slice(headings[i].end, sliceEnd);

    const statusMatch = body.match(/\|\s*\*\*Status\*\*\s*\|\s*([^|]+)\|/);
    const goalMatch = body.match(/\|\s*\*\*Goal\*\*\s*\|\s*([^|]+)\|/);
    const whyMatch = body.match(/^>\s*\*\*Why [^*]*\*\*\s*([\s\S]+)$/m);

    // Case IDs in order of first appearance, deduplicated.
    const caseIds = [];
    const caseRegex = /\b(?:T\d+|A\d+)-C\d+\b/g;
    let caseMatch = caseRegex.exec(body);
    while (caseMatch !== null) {
      if (caseMatch[0].startsWith(`${id}-`)) {
        if (!caseIds.includes(caseMatch[0])) caseIds.push(caseMatch[0]);
      }
      caseMatch = caseRegex.exec(body);
    }

    // Bullets under the first Acceptance Criteria heading (until next heading or blockquote).
    const acceptanceBullets = [];
    const accMatch = body.match(/^### Acceptance Criteria[^\n]*\n([\s\S]*?)(?=^#{2,3} |^> |$(?![\s\S]))/m);
    if (accMatch) {
      for (const line of accMatch[1].split("\n")) {
        const bullet = line.match(/^- (.*)$/);
        if (bullet) acceptanceBullets.push(bullet[1].trim());
      }
    }

    tasks.push({
      id,
      title,
      status: statusMatch ? statusMatch[1].trim() : "open",
      goal: goalMatch ? goalMatch[1].trim() : "",
      whyNow: whyMatch ? whyMatch[1].trim() : "",
      caseIds,
      acceptanceBullets,
    });
  }

  return tasks;
}

/**
 * Case IDs to auto-check for a task = case IDs listed in `tasks.md` for that task.
 * (Acceptance bullets of A7–A10 also carry IDs and are picked up by the same scan.)
 */

/**
 * Collects all transitive prerequisite task IDs (e.g. A3 -> [A2, A1, T2, T1]).
 */
export function allPrerequisites(taskId, prereqs) {
  const seen = new Set();
  const stack = [...(prereqs[taskId] ?? [])];
  while (stack.length > 0) {
    const next = stack.pop();
    if (!next || seen.has(next)) continue;
    seen.add(next);
    for (const p of prereqs[next] ?? []) stack.push(p);
  }
  return seen;
}

/**
 * Selects which grader reference-test files to run.
 *
 * Rule:
 * - Always run the current task's own reference file (even if the learner hasn't
 *   created the target file yet — missing code must fail, never be skipped!).
 * - Also run reference files of PREREQUISITE tasks (already closed before this
 *   branch started) when their target file + exported symbol are present, so
 *   earlier merged work is regression-tested on every later PR.
 * - Never run reference files of FUTURE tasks (so A4's progressRoll tests do not
 *   run on A3's branch just because both live in src/domain/roll.ts).
 * - On pushes to main (currentTaskId === null), run entries whose target file and
 *   symbol already exist (covers everything merged so far).
 *
 * @param {{
 *   currentTaskId: string | null,
 *   manifest: Record<string, { file: string | null, target: string | null, symbol?: string | null }>,
 *   prereqs: Record<string, string[]>,
 *   exists: (repoRelativePath: string) => boolean,
 *   readText: (repoRelativePath: string) => string
 * }} input
 * @returns {Array<{ taskId: string, file: string }>}
 */
export function selectExamFiles(input) {
  const { currentTaskId, manifest, prereqs, exists, readText } = input;
  const prereqSet = currentTaskId ? allPrerequisites(currentTaskId, prereqs) : null;
  const selected = [];

  for (const taskId of Object.keys(manifest)) {
    const entry = manifest[taskId];
    if (!entry || !entry.file || !entry.target) continue;

    const isCurrent = currentTaskId !== null && taskId === currentTaskId;
    if (isCurrent) {
      selected.push({ taskId, file: entry.file });
      continue;
    }

    if (currentTaskId !== null && prereqSet && !prereqSet.has(taskId)) {
      continue; // not a prerequisite -> never run early
    }

    if (!exists(entry.target)) continue;
    if (entry.symbol) {
      const text = readText(entry.target);
      if (!new RegExp(`\\b${entry.symbol}\\b`).test(text)) continue;
    }
    selected.push({ taskId, file: entry.file });
  }

  return selected;
}

/**
 * Escapes a case ID for use inside a RegExp and anchors boundaries so that
 * `A1-C1` never matches `A1-C10` and `T2-C1` never matches `T2-C10`.
 */
export function caseIdRegex(caseId) {
  return new RegExp(`(?<![A-Za-z0-9])${caseId}(?![A-Za-z0-9])`);
}

/**
 * Maps Vitest JSON reporter output to per-case pass/fail results.
 *
 * Rule: a case ID passes iff AT LEAST ONE test's full name contains the ID and
 * EVERY test whose full name contains it has status "passed".
 * (Skipped/todo tests do not count as passing.)
 *
 * @param {unknown} vitestJson parsed Vitest JSON report (or null if Vitest crashed)
 * @param {string[]} caseIds all case IDs for the current task
 * @returns {{ caseResults: Record<string, boolean>, details: Record<string, { found: number, passed: number, failed: number, statuses: string[] }> }}
 */
export function evaluateCaseResults(vitestJson, caseIds) {
  const caseResults = {};
  const details = {};

  const assertions = [];
  if (vitestJson && Array.isArray(vitestJson.testResults)) {
    for (const fileResult of vitestJson.testResults) {
      if (Array.isArray(fileResult.assertionResults)) {
        for (const assertion of fileResult.assertionResults) {
          assertions.push({
            fullName: String(assertion.fullName ?? assertion.title ?? ""),
            status: String(assertion.status ?? "unknown"),
          });
        }
      }
    }
  }

  for (const caseId of caseIds) {
    const regex = caseIdRegex(caseId);
    const matching = assertions.filter((a) => regex.test(a.fullName));
    const passedCount = matching.filter((a) => a.status === "passed").length;
    const statuses = matching.map((a) => a.status);

    caseResults[caseId] = matching.length > 0 && passedCount === matching.length;
    details[caseId] = {
      found: matching.length,
      passed: passedCount,
      failed: matching.filter((a) => a.status === "failed").length,
      statuses,
    };
  }

  return { caseResults, details };
}

/**
 * Pulls out a task ID from a branch name like "task/t2" or "task/A10".
 * Returns null if branch is not a task branch (e.g. "main", "chore/docs").
 */
export function taskIdFromBranch(branchName) {
  const match = /^task\/([ta]\d+)$/i.exec((branchName ?? "").trim());
  return match ? match[1].toUpperCase() : null;
}

/**
 * Summary string for the sticky PR comment (pure formatting).
 */
export function buildCiSummaryMarkdown(input) {
  const {
    taskId,
    resultsByKey,
    caseDetails,
    violationsByCheck,
    summary,
    gateStatuses,
    labels,
  } = input;

  const lines = [];
  lines.push(`## CI status for ${taskId ?? "this branch"}`);
  lines.push("");
  lines.push("| Gate | Result |");
  lines.push("|---|---|");
  for (const [name, passed] of Object.entries(gateStatuses)) {
    lines.push(`| ${name} | ${passed ? "PASS" : "FAIL"} |`);
  }
  lines.push("");
  lines.push(`**CI boxes ticked:** ${summary.ci.checked}/${summary.ci.total} · **Grader boxes ticked:** ${summary.grader.checked}/${summary.grader.total}`);
  lines.push("");

  const failedCaseIds = Object.entries(caseDetails ?? {})
    .filter(([id, detail]) => !resultsByKey[`case:${id}`])
    .map(([id, detail]) => `- \`${id}\`: ${detail.found === 0 ? "no test with this ID found" : `${detail.passed}/${detail.found} matching tests passed`}`);

  if (failedCaseIds.length > 0) {
    lines.push("**Case IDs not yet green:**");
    lines.push(...failedCaseIds);
    lines.push("");
  }

  for (const [checkName, violations] of Object.entries(violationsByCheck ?? {})) {
    if (violations.length > 0) {
      lines.push(`**Static check failed — ${checkName}:**`);
      for (const violation of violations.slice(0, 20)) {
        lines.push(`- ${violation}`);
      }
      lines.push("");
    }
  }

  const uncheckedGrader = summary.uncheckedTexts;
  if (uncheckedGrader.length > 0) {
    lines.push("**Still open before merge/close (CI boxes may still be updating or grader review pending):**");
    lines.push("Check the issue checklists above; grader-only boxes are ticked by the grader at 10/10.");
  }

  lines.push("");
  lines.push("_Only 10/10 + both checklists at 100% + green CI closes an issue. Never use `Closes`/`Fixes` keywords._");
  void labels;
  return lines.join("\n");
}
