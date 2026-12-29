/**
 * Pure functions for reading and updating GitHub issue checklists.
 *
 * Pure means: no network calls, no filesystem, no process.env. Every function
 * takes plain strings/objects and returns plain values. That makes the rules
 * easy to unit-test and easy to reason about — and keeps API plumbing separate.
 *
 * Issue body layout uses invisible HTML comment markers so GitHub renders clean
 * Markdown task lists while scripts can find exact sections without guessing:
 *
 *   <!-- ci-checklist:start -->
 *   - [x] Some CI item <!-- ci:typecheck -->
 *   <!-- ci-checklist:end -->
 *
 *   <!-- grader-checklist:start -->
 *   - [ ] Graded 10/10 <!-- grader:score -->
 *   <!-- grader-checklist:end -->
 */

export const CI_START = "<!-- ci-checklist:start -->";
export const CI_END = "<!-- ci-checklist:end -->";
export const GRADER_START = "<!-- grader-checklist:start -->";
export const GRADER_END = "<!-- grader-checklist:end -->";
export const APPROVED_LABEL = "grader: approved";

/**
 * Parses `- [ ]` / `- [x]` lines inside a marker-delimited block.
 *
 * @param {string} body full issue Markdown body
 * @param {string} startMarker
 * @param {string} endMarker
 * @returns {Array<{ text: string, checked: boolean, key: string | null }>}
 */
export function parseChecklistBlock(body, startMarker, endMarker) {
  const start = body.indexOf(startMarker);
  const end = body.indexOf(endMarker);
  if (start === -1 || end === -1 || end < start) return [];

  const inner = body.slice(start + startMarker.length, end);
  const items = [];
  for (const line of inner.split("\n")) {
    const match = line.match(/^\s*- \[( |x|X)\]\s+(.*)$/);
    if (!match) continue;
    const rest = match[2].trim();
    const keyMatch = rest.match(/<!--\s*([\w:-]+)\s*-->\s*$/);
    const key = keyMatch ? keyMatch[1] : null;
    const text = keyMatch ? rest.slice(0, keyMatch.index).trim() : rest;
    items.push({ text, checked: match[1].toLowerCase() === "x", key });
  }
  return items;
}

/**
 * Updates ONLY CI-owned lines inside the CI marker block. Grader lines (and any
 * prose outside the CI block) are never modified.
 *
 * A CI box is ticked iff `resultsByKey[key]` is strictly `true`. Unknown keys
 * (present on the issue, not in results) become unchecked so stale ticks cannot
 * survive a failing run.
 *
 * @param {string} body
 * @param {Record<string, boolean>} resultsByKey keys like "typecheck" or "case:T2-C1" (without "ci:" prefix)
 * @returns {string} updated issue body
 */
export function updateCiChecklist(body, resultsByKey) {
  const start = body.indexOf(CI_START);
  const end = body.indexOf(CI_END);
  if (start === -1 || end === -1 || end < start) {
    throw new Error("Issue body is missing ci-checklist markers; refusing to edit");
  }

  const before = body.slice(0, start + CI_START.length);
  const inner = body.slice(start + CI_START.length, end);
  const after = body.slice(end);

  const updatedInner = inner
    .split("\n")
    .map((line) => {
      const match = line.match(/^(\s*- \[)( |x|X)(\]\s+.*)$/);
      if (!match) return line;
      const keyMatch = match[3].match(/<!--\s*ci:([\w:-]+)\s*-->\s*$/);
      if (!keyMatch) return line; // CI block lines without a ci: key are left untouched
      const key = keyMatch[1];
      const tick = resultsByKey[key] === true;
      return `${match[1]}${tick ? "x" : " "}${match[3]}`;
    })
    .join("\n");

  return before + updatedInner + after;
}

/**
 * Summarizes both checklists. `allBoxesChecked` is true only when:
 * - both marker blocks exist and each has at least one item, and
 * - every checklist item is `- [x]` (zero `- [ ]` anywhere in the body).
 *
 * @param {string} body
 */
export function summarizeChecklists(body) {
  const ciItems = parseChecklistBlock(body, CI_START, CI_END);
  const graderItems = parseChecklistBlock(body, GRADER_START, GRADER_END);
  const hasUncheckedAnywhere = /^\s*- \[ \]/m.test(body);

  const ciDone = ciItems.filter((item) => item.checked).length;
  const graderDone = graderItems.filter((item) => item.checked).length;
  const allBoxesChecked =
    ciItems.length > 0 &&
    graderItems.length > 0 &&
    ciDone === ciItems.length &&
    graderDone === graderItems.length &&
    !hasUncheckedAnywhere;

  const uncheckedTexts = [...ciItems, ...graderItems]
    .filter((item) => !item.checked)
    .map((item) => item.text);

  return {
    ci: { total: ciItems.length, checked: ciDone },
    grader: { total: graderItems.length, checked: graderDone },
    allBoxesChecked,
    uncheckedTexts,
  };
}

/**
 * Decides whether an issue is allowed to be closed at 100%.
 * Used both by the close script and by CI's premature-close guard.
 *
 * @param {{ body: string, labels: string[], ciPassing: boolean }} input
 */
export function evaluateCloseGate(input) {
  const summary = summarizeChecklists(input.body);
  const missing = [];

  if (!summary.allBoxesChecked) {
    missing.push(
      `Checklists are not 100% complete (${summary.ci.checked}/${summary.ci.total} CI, ${summary.grader.checked}/${summary.grader.total} grader ticked).` +
        (summary.uncheckedTexts.length > 0
          ? ` Unchecked: ${summary.uncheckedTexts.map((t) => `"${t}"`).join(", ")}`
          : "")
    );
  }

  if (!input.labels.includes(APPROVED_LABEL)) {
    missing.push(`Missing label "${APPROVED_LABEL}" (grader adds this at 10/10 approval).`);
  }

  if (input.ciPassing !== true) {
    missing.push("Required CI check is not green on the pull request's head commit.");
  }

  return { canClose: missing.length === 0, missing, summary };
}
