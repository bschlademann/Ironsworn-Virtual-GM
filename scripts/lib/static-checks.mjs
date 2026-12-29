/**
 * Pure static checks run by CI.
 *
 * Every function here is pure: pass in file contents / file paths / PR text,
 * get back an array of violation strings (empty array = pass).
 */

import {
  stripCommentsAndStrings,
  findNamedFunctionRanges,
  lineNumberAt,
} from "./source-text.mjs";

const RANDOM_WRAPPER_NAMES = new Set(["d6", "d10", "d100"]);
const RNG_FILE_PATH = "src/domain/rng.ts";
const HTTP_ADAPTER_FILE_PATH = "src/gm/model-adapter.ts";

/**
 * Layer boundaries & determinism invariants from plan.md §5:
 * - `fs` / `node:fs` imports ONLY in `src/store/**`
 * - `fetch(...)` network calls ONLY in `src/gm/model-adapter.ts`
 * - no hidden wall-clock reads (`Date.now()` or zero-arg `new Date()`) in `src/`
 *
 * @param {Array<{ path: string, source: string }>} files
 * @returns {string[]} violations
 */
export function checkLayerBoundaries(files) {
  const violations = [];

  for (const file of files) {
    const p = file.path.replace(/\\/g, "/");
    if (!p.startsWith("src/")) continue;

    const withStrings = stripCommentsAndStrings(file.source, true);
    const stripped = stripCommentsAndStrings(file.source, false);

    // fs imports: import ... from "fs" | import("node:fs") | require("fs") | from "node:fs/promises"
    const fsImportPattern = /(?:\bfrom\s*|\bimport\s*\(\s*|\brequire\s*\(\s*)["'](?:node:)?fs(?:\/promises)?["']/g;
    let m = fsImportPattern.exec(withStrings);
    while (m !== null) {
      if (!p.startsWith("src/store/")) {
        violations.push(`${p}:${lineNumberAt(file.source, m.index)}: Filesystem imports (fs / node:fs) are only allowed in src/store/**`);
      }
      m = fsImportPattern.exec(withStrings);
    }

    // fetch calls (skip src/gm/model-adapter.ts where createHttpGmAdapter lives)
    const fetchPattern = /(?:\bfetch|globalThis\.fetch)\s*\(/g;
    m = fetchPattern.exec(stripped);
    while (m !== null) {
      if (p !== HTTP_ADAPTER_FILE_PATH) {
        violations.push(`${p}:${lineNumberAt(file.source, m.index)}: Network calls (fetch) are only allowed in ${HTTP_ADAPTER_FILE_PATH}`);
      }
      m = fetchPattern.exec(stripped);
    }

    // Hidden wall-clock reads
    const clockPattern = /\bDate\s*\.\s*now\s*\(|\bnew\s+Date\s*\(\s*\)/g;
    m = clockPattern.exec(stripped);
    while (m !== null) {
      const label = m[0].includes("now") ? "Date.now()" : "new Date()";
      violations.push(`${p}:${lineNumberAt(file.source, m.index)}: Hidden clock read (${label}) is not allowed in src/ — pass timestamps explicitly via an 'at' parameter`);
      m = clockPattern.exec(stripped);
    }
  }

  return violations;
}

/**
 * Checks that Math.random() only appears inside zero-argument wrappers d6/d10/d100
 * in `src/domain/rng.ts`, and never in `tests/` (or any other `src/` file).
 *
 * @param {Array<{ path: string, source: string }>} files
 * @returns {string[]} violations
 */
export function checkMathRandomPlacement(files) {
  const violations = [];

  for (const file of files) {
    const normalizedPath = file.path.replace(/\\/g, "/");
    const stripped = stripCommentsAndStrings(file.source);
    const ranges = findNamedFunctionRanges(stripped);
    const regex = /\bMath\s*\.\s*random\s*\(/g;

    let match = regex.exec(stripped);
    while (match !== null) {
      const pos = match.index;
      const line = lineNumberAt(file.source, pos);

      // Find the innermost named function containing this call (if any).
      const containing = ranges
        .filter((r) => r.bodyStart <= pos && pos <= r.bodyEnd)
        .sort((a, b) => a.bodyEnd - a.bodyStart - (b.bodyEnd - b.bodyStart));

      const innermost = containing.length > 0 ? containing[0] : null;

      if (normalizedPath.startsWith("tests/") || normalizedPath.startsWith("exam-tests/")) {
        violations.push(`${normalizedPath}:${line}: Math.random() is not allowed in tests (use explicit numbers or rolls lists)`);
      } else if (normalizedPath !== RNG_FILE_PATH) {
        violations.push(`${normalizedPath}:${line}: Math.random() is only allowed inside ${RNG_FILE_PATH} (d6, d10, d100)`);
      } else if (!innermost || !RANDOM_WRAPPER_NAMES.has(innermost.name)) {
        violations.push(
          `${normalizedPath}:${line}: Math.random() must be called inside d6(), d10(), or d100() — not in a pure function or at top level`
        );
      } else if (innermost.paramCount !== 0) {
        violations.push(
          `${normalizedPath}:${line}: wrapper ${innermost.name} must take 0 arguments (pure logic belongs in ...FromRoll)`
        );
      }

      match = regex.exec(stripped);
    }
  }

  return violations;
}

/**
 * Branches named `task/...` are learner task branches. Only learner-owned paths
 * may change on them. Grader files (tasks.md, exam-tests/, scripts/, workflows,
 * tasks.lock.json, vitest configs) are off-limits on task branches.
 *
 * @param {string[]} changedFiles repo-relative paths changed in the PR
 * @param {string} branchName e.g. "task/t2"
 * @returns {string[]} violations
 */
export function checkAllowedChangedFiles(changedFiles, branchName) {
  if (!branchName.startsWith("task/")) return [];

  const allowedPatterns = [
    /^src\//,
    /^tests\//,
    /^package\.json$/,
    /^package-lock\.json$/,
    /^tsconfig\.json$/,
  ];

  const violations = [];
  for (const rawPath of changedFiles) {
    const filePath = rawPath.replace(/\\/g, "/");
    if (!allowedPatterns.some((pattern) => pattern.test(filePath))) {
      violations.push(
        `File "${filePath}" may not be changed on task branch "${branchName}". Allowed on task branches: src/, tests/, package.json, package-lock.json, tsconfig.json.`
      );
    }
  }
  return violations;
}

/**
 * GitHub auto-closes issues linked with these exact keywords:
 * close(s/d), fix(es/ed), resolve(s/d) followed by #number.
 *
 * @param {{ prTitle?: string, prBody?: string, commitMessages?: string[] }} input
 * @returns {string[]} violations
 */
export function checkNoAutoCloseKeywords(input) {
  const keywordPattern = /\b(?:close|closes|closed|fix|fixes|fixed|resolve|resolves|resolved)\s+#\d+/gi;
  const violations = [];

  const sources = [
    { label: "PR title", text: input.prTitle ?? "" },
    { label: "PR body", text: input.prBody ?? "" },
    ...(input.commitMessages ?? []).map((message, i) => ({
      label: `Commit #${i + 1} message`,
      text: message,
    })),
  ];

  for (const item of sources) {
    const matches = item.text.match(keywordPattern);
    if (matches) {
      violations.push(
        `${item.label} contains auto-close keyword ${matches.map((m) => `"${m}"`).join(", ")} — use "refs #N" instead (only the 100% close script may close issues).`
      );
    }
  }
  return violations;
}

/**
 * The copyrighted rulebook stays local and untracked (.gitignore).
 *
 * @param {string[]} trackedPaths output of `git ls-files`
 * @returns {string[]} violations
 */
export function checkRulebookUntracked(trackedPaths) {
  return trackedPaths
    .filter((p) => p.replace(/\\/g, "/").toLowerCase() === "docs/ironsworn-rulebook.md")
    .map(() => "docs/Ironsworn-Rulebook.md is tracked in Git — it is copyrighted reference material and must stay untracked");
}
