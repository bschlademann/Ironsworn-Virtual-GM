/**
 * Shared configuration for grader GitHub/CI tooling.
 * (All project rules here are plain JS objects/arrays — explicit braces, no YAML.)
 */

export const TASK_ORDER = [
  "T1", "T2",
  "A1", "A2", "A3", "A4",
  "A5", "A6",
  "A7", "A8",
  "A9", "A10",
];

export const TASK_PREREQS = {
  T1: [],
  T2: ["T1"],
  A1: ["T1"],
  A2: ["A1", "T2"],
  A3: ["A2"],
  A4: ["A3"],
  A5: ["A4"],
  A6: ["A5"],
  A7: ["A6"],
  A8: ["A7"],
  A9: ["A8"],
  A10: ["A9"],
};

export const MILESTONES = [
  { title: "M0 – Foundation", tasks: ["T1", "T2", "A1", "A2", "A3", "A4"], description: "Vitest + Zod tutorials, pure dice conversion, tracks, action/progress roll (all issues closed at 100%)." },
  { title: "M1 – State & Rules", tasks: ["A5", "A6"], description: "Momentum complete, Pay the Price incl. recursion, all tests green." },
  { title: "M2 – Relationships & Context", tasks: ["A7", "A8"], description: "Directed edges with history, ContextBuilder with focus tiers and prompt-budget test." },
  { title: "M3 – Persistence", tasks: ["A9"], description: "Atomic writes, JSONL log, ring buffer, restart test." },
  { title: "M4 – Concretization", tasks: ["A10"], description: "Oracle tag -> concrete consequence + validated deltas (mock adapter, then real model)." },
];

export function milestoneTitleForTask(taskId) {
  for (const milestone of MILESTONES) {
    if (milestone.tasks.includes(taskId)) return milestone.title;
  }
  throw new Error(`No milestone configured for task ${taskId}`);
}

export function labelsForTask(taskId) {
  if (taskId === "T1" || taskId === "T2") return ["task", "tutorial"];
  return ["task", "domain"];
}

export const LABEL_DEFINITIONS = [
  { name: "task", color: "1d76db", description: "Graded task issue (closes only at 100%)" },
  { name: "tutorial", color: "5319e7", description: "Guided tutorial task (T1/T2)" },
  { name: "domain", color: "0e8a16", description: "Ironsworn domain/engine task (A1-A10)" },
  { name: "grader: approved", color: "2ea043", description: "Grader awarded 10/10 and approved closure" },
];

/**
 * Acceptance criteria that CI scripts cannot fully judge on their own and that
 * the grader ticks explicitly during code review (in addition to the standard
 * rubric/readability/explanation boxes every task gets).
 */
export const MANUAL_ACCEPTANCE_ITEMS = {
  A2: [
    "No `as` cast for ranks — `ChallengeRank` derived with `z.infer<typeof ChallengeRankSchema>`",
  ],
  A3: [
    "`actionRoll` calls `compareToChallenge` (comparison logic is not duplicated)",
  ],
  A4: [
    "`progressRoll` reuses `compareToChallenge` / `isMatch` with no duplicated comparison logic",
  ],
  A7: [
    "`entities.ts` and `relationships.ts` derive all types via `z.infer` (no `as` casts for schema types) and `upsertRelationship` never mutates `state`",
  ],
  A10: [
    "`createHttpGmAdapter` is implemented in `src/gm/model-adapter.ts` with `buildGmPrompt` / `parseChatCompletionContent` tested offline (no network calls in CI); real endpoint optionally verified manually by grader/user",
  ],
};

/**
 * Manifest of grader reference-test files in `exam-tests/`.
 * - `file`: reference test path (null for T1 — graded pre-CI).
 * - `target`: repo file that must exist for this task's code to exist (for prerequisite runs).
 * - `symbol`: identifier expected in `target` (so A4's `progressRoll` never runs on A3's branch just because both share `src/domain/roll.ts`).
 */
export const EXAM_MANIFEST = {
  T1: { file: null, target: null, symbol: null },
  T2: { file: "exam-tests/t2-zod.test.ts", target: "tests/tutorial-zod.test.ts", symbol: null },
  A1: { file: "exam-tests/a1-rng.test.ts", target: "src/domain/rng.ts", symbol: "d6FromRand" },
  A2: { file: "exam-tests/a2-ranks.test.ts", target: "src/domain/ranks.ts", symbol: "markProgress" },
  A3: { file: "exam-tests/a3-action-roll.test.ts", target: "src/domain/roll.ts", symbol: "actionRoll" },
  A4: { file: "exam-tests/a4-progress-roll.test.ts", target: "src/domain/roll.ts", symbol: "progressRoll" },
  A5: { file: "exam-tests/a5-momentum.test.ts", target: "src/domain/momentum.ts", symbol: "adjustMomentum" },
  A6: { file: "exam-tests/a6-pay-the-price.test.ts", target: "src/domain/pay-the-price.ts", symbol: "payThePrice" },
  A7: { file: "exam-tests/a7-relationships.test.ts", target: "src/domain/relationships.ts", symbol: "upsertRelationship" },
  A8: { file: "exam-tests/a8-context-builder.test.ts", target: "src/context/builder.ts", symbol: "buildBriefing" },
  A9: { file: "exam-tests/a9-campaign-store.test.ts", target: "src/store/campaign-store.ts", symbol: "saveCampaign" },
  A10: { file: "exam-tests/a10-concretize.test.ts", target: "src/gm/concretize.ts", symbol: "concretize" },
};

export function requiredPrerequisitesClosedCheck(taskId, closedTaskIds) {
  const prereqs = TASK_PREREQS[taskId] ?? [];
  return prereqs.filter((p) => !closedTaskIds.includes(p));
}
