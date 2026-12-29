import test from "node:test";
import assert from "node:assert/strict";

import {
  CI_START,
  CI_END,
  GRADER_START,
  GRADER_END,
  APPROVED_LABEL,
  parseChecklistBlock,
  updateCiChecklist,
  summarizeChecklists,
  evaluateCloseGate,
} from "../lib/checklist.mjs";

function sampleBody(ciChecked = false, graderChecked = false) {
  const mark = (b) => (b ? "x" : " ");
  return [
    "# Task T2",
    "",
    "Goal: learn Zod",
    "",
    "## Auto-checked by CI",
    CI_START,
    `- [${mark(ciChecked)}] Typecheck <!-- ci:typecheck -->`,
    `- [${mark(false)}] Case T2-C1 <!-- ci:case:T2-C1 -->`,
    CI_END,
    "",
    "## Checked by grader",
    GRADER_START,
    `- [${mark(graderChecked)}] Graded 10/10 <!-- grader:score -->`,
    GRADER_END,
    "",
  ].join("\n");
}

test("parseChecklistBlock extracts checked state, text, and key", () => {
  const items = parseChecklistBlock(sampleBody(true, false), CI_START, CI_END);
  assert.equal(items.length, 2);
  assert.deepEqual(items[0], { text: "Typecheck", checked: true, key: "ci:typecheck" });
  assert.deepEqual(items[1], { text: "Case T2-C1", checked: false, key: "ci:case:T2-C1" });
});

test("updateCiChecklist updates only CI block and never grader boxes", () => {
  const body = sampleBody(false, true); // grader box already ticked
  const updated = updateCiChecklist(body, { typecheck: true, "case:T2-C1": false });

  const ci = parseChecklistBlock(updated, CI_START, CI_END);
  assert.equal(ci[0].checked, true);
  assert.equal(ci[1].checked, false);

  const grader = parseChecklistBlock(updated, GRADER_START, GRADER_END);
  assert.equal(grader[0].checked, true, "grader tick is untouched");
  assert.ok(updated.includes("Goal: learn Zod"));
});

test("updateCiChecklist unticks stale CI ticks when CI fails", () => {
  const body = sampleBody(true, false);
  const updated = updateCiChecklist(body, { typecheck: false }); // case:T2-C1 missing from map -> unticked
  const ci = parseChecklistBlock(updated, CI_START, CI_END);
  assert.equal(ci[0].checked, false);
  assert.equal(ci[1].checked, false);
});

test("updateCiChecklist throws if markers are missing (safe failure)", () => {
  assert.throws(() => updateCiChecklist("no markers here", {}), /missing ci-checklist markers/);
});

test("summarizeChecklists requires non-empty blocks and zero unchecked items", () => {
  const full = [
    CI_START,
    "- [x] A <!-- ci:a -->",
    CI_END,
    GRADER_START,
    "- [x] B <!-- grader:b -->",
    GRADER_END,
  ].join("\n");
  assert.equal(summarizeChecklists(full).allBoxesChecked, true);

  const withOutsideUnchecked = full + "\n- [ ] stray outside markers\n";
  assert.equal(summarizeChecklists(withOutsideUnchecked).allBoxesChecked, false);

  const emptyGrader = [CI_START, "- [x] A <!-- ci:a -->", CI_END, GRADER_START, GRADER_END].join("\n");
  assert.equal(summarizeChecklists(emptyGrader).allBoxesChecked, false);
});

test("evaluateCloseGate only allows closing when boxes, label, and CI are all green", () => {
  const completeBody = sampleBody(true, false).replace("- [ ] Case T2-C1", "- [x] Case T2-C1").replace("- [ ] Graded 10/10", "- [x] Graded 10/10");

  const ok = evaluateCloseGate({ body: completeBody, labels: [APPROVED_LABEL, "task"], ciPassing: true });
  assert.equal(ok.canClose, true);
  assert.deepEqual(ok.missing, []);

  const noLabel = evaluateCloseGate({ body: completeBody, labels: ["task"], ciPassing: true });
  assert.equal(noLabel.canClose, false);
  assert.ok(noLabel.missing.some((m) => m.includes(APPROVED_LABEL)));

  const badCi = evaluateCloseGate({ body: completeBody, labels: [APPROVED_LABEL], ciPassing: false });
  assert.equal(badCi.canClose, false);

  const partial = evaluateCloseGate({ body: sampleBody(true, true), labels: [APPROVED_LABEL], ciPassing: true });
  assert.equal(partial.canClose, false);
  assert.ok(partial.missing[0].includes("Case T2-C1"));
});
