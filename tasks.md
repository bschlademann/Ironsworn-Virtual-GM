# Ironsworn Virtual GM – Task Catalog

**Companion to [`plan.md`](./plan.md).** Each task is an exam exercise: **0–10 points**, **completed only at 100% (10/10 + every acceptance criterion)**. Rubric and flow are in `plan.md` §8.  
**Tests:** Start with the two guided tutorials **T1** (Vitest) and **T2** (Zod). From there, every task gives a concrete list of test cases; **you write all `test`/`expect` lines yourself** (Red → Green). From **A7** onward, you also design the cases and acceptance checks yourself.

**Git & GitHub rules**
- One branch + one Pull Request into `main` per task: branch `task/<id-lowercase>` (e.g. `task/t2`, `task/a1`), created from an up-to-date `main` only after all prerequisite issues are closed (`git checkout main`, `git pull`, `git checkout -b task/<id-lowercase>`).
- **Only 100% closes an issue, and only closed issues unlock the next task.** Never write `Closes #N` / `Fixes #N` / `Resolves #N` (in any tense) in commits or PR title/body (use `refs #N`) — GitHub would auto-close on merge even without 100%.
- **Merge only after grader 10/10 approval, 100% of both issue checklists ticked, and green CI** (branch protection requires a PR and a passing `ci` status check).
- **Files you may change on a `task/...` branch:** `src/**`, `tests/**`, plus `package.json` / `package-lock.json` / `tsconfig.json` when a task asks for it. Never edit `tasks.md`, `plan.md`, `exam-tests/`, `scripts/`, `.github/`, `tasks.lock.json`, or `vitest*.config.ts` on a task branch (CI rejects them). Leave `Status` rows and the Exam Log untouched – the grader updates them on `main`.
- **Case IDs (from T2 onward):** every case below has a stable ID like `T2-C1` or `A1-C3`. Put that ID at the start of your test title, e.g. `test("T2-C1: DieSchema.parse(3) is 3", () => { ... })`. CI ticks a case-ID box iff **at least one** test contains that ID and **all** tests containing it pass (`A1-C1` never matches `A1-C10`). Case IDs are matched by word boundaries, so don't put two different case IDs in one test title.
- **After your PR merges (branch cleanup routine):**
  1. GitHub deletes `task/<id>` automatically on merge (auto-delete head branches is enabled).
  2. Locally run:
     ```powershell
     git checkout main
     git pull
     git branch -d task/<id-lowercase>
     ```
     (`git fetch --prune` cleans stale `origin/task/...` bookmarks; `fetch.prune` is enabled so normal pulls prune too.)

GitHub Issues + GitHub Actions CI (case IDs in test titles, live checklists on each issue, grader reference tests in `exam-tests/`, branch protection) are active **from T2 onward** (set up right after T1 closed).

**Status legend:** `open` · `in progress` · `retake` (graded < 10/10, fixing) · `closed (100%)`

---

## T1 – Tutorial: Your First Vitest Test

| | |
|---|---|
| **Status** | closed (100%) |
| **Prerequisite** | – |
| **Duration** | ~35 min |
| **Goal** | Learn the tooling and the anatomy of a test by writing practice tests with plain numbers. |
| **Exam focus** | Tooling, `test`/`expect`, reading failure output |

### Mini-tutorial (read first)

A test is a small function that checks one expectation:

```ts
import { expect, test } from "vitest";

test("1 + 1 is 2", () => {
  expect(1 + 1).toBe(2);   // actual → expected
});
```

- `import { expect, test } from "vitest"` brings in Vitest's two building blocks.
- `test("name", () => { ... })` is one check with a readable name – when it fails, the name tells you what broke.
- `expect(actual).toBe(expected)` checks strict equality (`===`). Use `.toBeGreaterThanOrEqual(n)` / `.toBeLessThanOrEqual(n)` for ranges, and `expect(() => fn(bad)).toThrow()` when a function should reject something.
- A plain `for` loop inside a test repeats a check many times (e.g. sampling random values). No helper or special syntax needed.
- **Red → Green:** write the test first, run `npm test` and watch it fail, then make it pass. A failing test is information, not a mistake.

**Setup state:** `package.json` already has `"type": "module"`, `"license": "MIT"`, scripts `"test": "vitest run"` and `"typecheck": "tsc --noEmit"`, and `typescript`, `vitest`, `zod`, `@types/node` are installed (done). What remains in this task: `tsconfig.json` (you write it yourself) and `tests/tutorial-vitest.test.ts`.

### Task

1. Make sure you are on up-to-date `main` (`git checkout main && git pull`), then create the task branch: `git checkout -b task/t1`.
2. Run `npm install` once to confirm dependencies match `package-lock.json`, then write **`tsconfig.json` yourself** with `compilerOptions` (`target: "ES2022"`, `module: "ESNext"`, `moduleResolution: "Bundler"`, `strict: true`, `noEmit: true`) and top-level `"include": ["src", "tests"]`. (No comments needed – strict JSON.)
3. Create `tests/tutorial-vitest.test.ts` with practice tests using **only plain numbers** (no `src/` code yet):
   - `test("1 + 1 is 2", ...)` → `expect(1 + 1).toBe(2)`
   - `test("0.4 * 10 is 4", ...)` → `expect(0.4 * 10).toBe(4)`
   - a range check with a `for` loop (5 iterations): each value `>= 0` and `<= 4`
   - an **intentional failure**: `expect(1).toBe(2)` → run `npm test`, read the expected/received output, then fix it to `expect(1).toBe(1)`
   - `expect(() => { throw new Error("nope"); }).toThrow("nope")`
4. Verify locally: `npm test` and `npm run typecheck` both pass.
5. Commit atomically with conventional commits (e.g. `chore(tsconfig): add TypeScript configuration` and `test(tutorial): add Vitest practice tests`), push (`git push -u origin task/t1`), and open a Pull Request on GitHub from `task/t1` into `main` (title e.g. `test(tutorial): T1 first Vitest tests`, body summarizing what you learned – **no `Closes` keyword**).
6. Grader reviews the PR against the rubric: **10/10 required** plus every acceptance criterion below. If anything is below full marks, fix on the same `task/t1` branch and push again.
7. Once approved at 10/10, merge the PR on GitHub into `main`. **Right after T1 closes**, the grader sets up all GitHub Issues, GitHub Actions CI, reference tests, case IDs, and branch protection on `main` – T2 already runs inside that full pipeline.

### Acceptance Criteria

- `tsconfig.json` uses the exact options above and includes both `src` and `tests`.
- `npm test` runs your practice file with all tests green (no other failing test files).
- `npm run typecheck` passes.
- You can point to the line in Vitest's output showing *expected* vs. *received* from the intentional failure.
- Graded **10/10** and PR merged.

> **Why now?** Every later task asks you to write tests yourself. Learning the three-line `test`/`expect` shape once, on trivial numbers, keeps A1 focused on dice logic instead of debugging test syntax.

**Keep or delete:** `tests/tutorial-vitest.test.ts` is practice material – keep it as a reference or delete it later. Nothing else imports it.

---

## T2 – Tutorial: Your First Zod Schema

| | |
|---|---|
| **Status** | closed (100%) |
| **Prerequisite** | T1 closed (100%) |
| **Duration** | ~35 min |
| **Goal** | Learn how Zod validates untrusted data and gives you TypeScript types for free. |
| **Exam focus** | Schemas, `.parse` vs `.safeParse`, `z.infer` |

### Mini-tutorial (read first)

Zod is a **runtime validator**: you describe the shape of data as a schema, then hand it untrusted input (a JSON file, an LLM response). If the input matches, you get a typed value back; if not, Zod throws or returns a detailed error.

```ts
import { z } from "zod";

const DieSchema = z.number().int().min(1).max(6);
type Die = z.infer<typeof DieSchema>;   // TypeScript type derived from the schema

DieSchema.parse(3);        // ok → 3
DieSchema.parse(7);        // throws ZodError: too big
DieSchema.safeParse(7);    // { success: false, error: ... } – never throws
```

Building blocks you'll use throughout the project:

| Zod call | Meaning |
|---|---|
| `z.number().int().min(1).max(6)` | an integer in 1..6 |
| `z.enum(["a", "b"])` | one of these exact strings |
| `z.object({ rank: ..., ticks: ... })` | an object with these fields |
| `.array()` | a list of items matching the schema |
| `.nullable()` | allows `null` as well |
| `.parse(value)` | validate or **throw** |
| `.safeParse(value)` | validate and return `{ success, data }` or `{ success: false, error }` |
| `z.infer<typeof Schema>` | derive the TypeScript type from the schema |

Why this matters here: `plan.md` §2 makes Zod the **only boundary for untrusted input**. A value from a file or a model response is just `unknown` until `.parse()` proves it is valid.

### Task

Create `tests/tutorial-zod.test.ts` and practice (import `{ describe, expect, test }` from `"vitest"` — never `"node:test"` — and `z` from `"zod"`). Define these three schemas near the top of the file:

- `const DieSchema = z.number().int().min(1).max(6);`
- `const RankSchema = z.enum(["troublesome", "dangerous", "formidable", "extreme", "epic"]);`
- `const TrackSchema = z.object({ rank: RankSchema.nullable(), ticks: z.number().int().min(0).max(40) });`

Write **one `test(...)` per case ID below** with the case ID at the start of the title (e.g. `test("T2-C1: parse(3) returns 3", () => { ... })`):

### Test Cases (you write the `test`/`expect` lines yourself)

- **T2-C1** `expect(DieSchema.parse(3)).toBe(3)`
- **T2-C2** `expect(() => DieSchema.parse(7)).toThrow()`
- **T2-C3** `expect(() => DieSchema.parse(2.5)).toThrow()`
- **T2-C4** `expect(DieSchema.safeParse(7).success).toBe(false)`
- **T2-C5** `expect(DieSchema.safeParse(4).success).toBe(true)`
- **T2-C6** `RankSchema` accepts `"troublesome"` (`expect(RankSchema.parse("troublesome")).toBe("troublesome")`)
- **T2-C7** `RankSchema` rejects `"lethal"` (`expect(() => RankSchema.parse("lethal")).toThrow()`)
- **T2-C8** `TrackSchema` accepts both `{ rank: "dangerous", ticks: 12 }` and `{ rank: null, ticks: 0 }`
- **T2-C9** `TrackSchema` rejects both `{ rank: "dangerous", ticks: 41 }` and `{ rank: "dangerous" }` (missing field)
- **T2-C10** Add `type Track = z.infer<typeof TrackSchema>;` and `const t: Track = TrackSchema.parse({ rank: null, ticks: 4 });` and `expect(t.ticks).toBe(4)` so `npm run typecheck` proves the derived type works.

### Acceptance Criteria

- `npm test` and `npm run typecheck` pass.
- You used `.parse()`, `.safeParse()`, `z.enum()`, `z.object()`, and `z.infer` at least once each.

> **Why now?** A2 is the first task that asks for a Zod schema (`ChallengeRankSchema`), and A7/A10 rely on Zod heavily. Practising on a three-line schema first separates *how Zod works* from *what the Ironsworn rule says*.

---

## A1 – Pure Dice Conversion

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | T1 closed (100%) |
| **Duration** | ~25 min |
| **Goal** | Establish the simplest testing principle on real domain code: `Math.random()` is isolated in thin wrappers, while all testable logic takes plain numbers. |
| **Exam focus** | Determinism, module structure |

### Task

1. Create `src/domain/rng.ts` with this API:

```ts
// Pure conversion: a roll in [0, 1) becomes a die value.
export function dieFromRand(sides: number, rand: number): number;          // 1..sides
export function d6FromRand(rand: number): number;
export function d10FromRand(rand: number): number;
export function d100FromRands(tensRand: number, onesRand: number): number; // random numbers in [0, 1) -> digits 0..9; 0 0 => 100

// Thin random wrappers – the only place Math.random() is called.
export function d6(): number;
export function d10(): number;
export function d100(): number;
```

Rules:
- `dieFromRand(sides, rand) = Math.floor(rand * sides) + 1`; `d6FromRand` and `d10FromRand` use it with `6` and `10`.
- For `d100FromRands`, each random number (`rand`) becomes a **digit 0..9** (`Math.floor(rand * 10)`), not a 1..10 die. `0 0` → `100`; otherwise `10 * tens + ones`.
- `d6()`, `d10()`, `d100()` call `Math.random()` and delegate to the pure functions.

2. Write `tests/rng.test.ts` yourself from the case list below (your first real test file – same `test`/`expect` pattern as T1).

### Test Cases (you write the `test`/`expect` lines yourself)

From `../src/domain/rng` — put each ID at the start of its `test` title (`test("A1-C1: ...", ...)`):

- **A1-C1** `dieFromRand(6, 0)` → `1`; `d6FromRand(0)` → `1`; `d10FromRand(0)` → `1`
- **A1-C2** `d6FromRand(0.999)` → `6`; `d10FromRand(0.999)` → `10`
- **A1-C3** `dieFromRand(20, 0.5)` → `11`
- **A1-C4** `d100FromRands(0, 0)` → `100`
- **A1-C5** `d100FromRands(0.4, 0.2)` → `42`
- **A1-C6** `d100FromRands(0.9, 0.9)` → `99`
- **A1-C7** `d6()` returns 1..6, `d10()` returns 1..10, `d100()` returns 1..100 (sample 1000 calls each, in a loop)

### Acceptance Criteria

- `npm test` and `npm run typecheck` pass without errors.
- `Math.random()` appears **only** in `d6()`, `d10()`, `d100()` – never in the `...FromRand` functions.
- `d100()` draws **exactly two** random values.

> **Why now?** A1 is the smallest feedback loop: afterwards, tooling errors are separated from domain errors. Keeping `Math.random()` in thin wrappers makes *all* later tests plain number-in / number-out checks with no fakes or hidden state.

---

## A2 – Challenge Ranks and Progress Tracks

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A1 and T2 closed (100%) |
| **Duration** | ~40 min |
| **Goal** | The shared foundation for vows, journeys, combat, and bonds, and your first real Zod schema. |
| **Exam focus** | Zod schemas, clamping, rulebook fidelity |

### Task

Create `src/domain/ranks.ts`:

- `ChallengeRankSchema` / `ChallengeRank` = `"troublesome" | "dangerous" | "formidable" | "extreme" | "epic"`
- Constants `TICKS_PER_BOX = 4`, `TRACK_BOXES = 10`, `MAX_TICKS = 40`
- `ProgressTrack = { rank: ChallengeRank | null; ticks: number }` (`rank: null` = Bond, no rank)
- `filledBoxes(track)` → number of **fully** filled boxes (`Math.floor(ticks / 4)`)
- `markProgress(track)` → new track, undamaged (do not mutate!), with the increment from the rulebook p. 16 / 100:

| Rank | Increment |
|---|---|
| troublesome | 3 boxes = 12 ticks |
| dangerous | 2 boxes = 8 ticks |
| formidable | 1 box = 4 ticks |
| extreme | 2 ticks |
| epic | 1 tick |
| `null` (Bond) | always 1 tick |

- Clamp at `MAX_TICKS`, never exceed it.

### Test Cases (you write the `test`/`expect` lines yourself)

From `../src/domain/ranks` — put each ID at the start of its `test` title:

- **A2-C1** `ChallengeRankSchema.parse(...)` accepts all five ranks; rejects `"lethal"`
- **A2-C2** `markProgress({ rank, ticks: 0 })`: troublesome → `12`, dangerous → `8`, formidable → `4`, extreme → `2`, epic → `1`, `null` → `1`
- **A2-C3** `markProgress({ rank: "troublesome", ticks: 37 })` → `MAX_TICKS` (`40`), i.e. clamped
- **A2-C4** `markProgress(original)` does not mutate `original` and returns a different object
- **A2-C5** `filledBoxes({ rank: "dangerous", ticks: 15 })` → `3`; `ticks: 3` → `0`; `{ rank: null, ticks: 40 }` → `10`

### Acceptance Criteria

- All tests pass, `npm run typecheck` clean.
- No `as` cast for ranks, use `z.infer` instead.

> **Why now?** Every progress track (vow, journey, combat, bond) uses rank → ticks → filled boxes. Without A2, A4, A5 (setback), and A10 (deltas) would have no shared vocabulary.

---

## A3 – Action Roll

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A2 closed (100%) |
| **Duration** | ~45 min |
| **Goal** | The core roll of nearly every move (rulebook p. 8–10) – plus the reusable comparison function. |
| **Exam focus** | Pure functions, unions, ties, clamping |

### Task

Create `src/domain/roll.ts`:

```ts
export const OutcomeSchema = z.enum(["strong_hit", "weak_hit", "miss"]);
export type Outcome = z.infer<typeof OutcomeSchema>;
export type ChallengeDice = readonly [number, number];

export function compareToChallenge(score: number, dice: ChallengeDice): Outcome;
export function isMatch(dice: ChallengeDice): boolean;

export interface ActionRollInput {
  actionDie: number;
  stat: number;
  adds?: number;
  challengeDice: ChallengeDice;
}
export interface RollResult {
  score: number;
  challengeDice: ChallengeDice;
  outcome: Outcome;
  match: boolean;
}
export function actionRoll(input: ActionRollInput): RollResult;
```

Rules:
- `score = min(10, actionDie + stat + adds)`, `adds` defaults to `0`.
- **Ties go to the challenge:** a hit requires `score > die`, not `>=`.
- Strong Hit = higher than **both**, Weak Hit = higher than **one**, Miss = higher than **neither**.
- `match` = both challenge dice equal (independent of outcome).
- **Important for A4:** `compareToChallenge` must be extracted so the Progress Roll can reuse it.

### Test Cases (you write the `test`/`expect` lines yourself)

From `../src/domain/roll` — put each ID at the start of its `test` title:

- **A3-C1** `compareToChallenge(6, [4, 5])` → `"strong_hit"`; `(6, [4, 8])` → `"weak_hit"`; `(4, [4, 8])` → `"miss"`
- **A3-C2** Ties go to the challenge: `(5, [5, 5])` → `"miss"`; `(5, [4, 5])` → `"weak_hit"`
- **A3-C3** `isMatch([7, 7])` → `true`; `isMatch([7, 8])` → `false`
- **A3-C4** `actionRoll({ actionDie: 3, stat: 2, adds: 1, challengeDice: [4, 8] })` (rulebook example) → `score: 6`, `"weak_hit"`, `match: false`
- **A3-C5** `actionRoll({ actionDie: 6, stat: 3, adds: 5, challengeDice: [9, 10] })` → `score: 10` (clamped), `"weak_hit"`
- **A3-C6** `actionRoll({ actionDie: 3, stat: 2, challengeDice: [4, 8] })` → `score: 5` (`adds` optional)
- **A3-C7** `actionRoll({ actionDie: 4, stat: 5, challengeDice: [7, 7] })` → `"strong_hit"`, `match: true`, and `actionRoll({ actionDie: 3, stat: 2, challengeDice: [5, 5] })` → `"miss"`, `match: true` (or write two tests both starting with `A3-C7: ...` — CI accepts multiple tests per ID when all pass)

### Acceptance Criteria

- `actionRoll` **uses** `compareToChallenge` (no duplicated comparison logic).
- All tests pass.

> **Why now?** 90% of all moves use this roll. And extracting the comparison function is exactly why A4 can follow immediately and cleanly – *reusability determines the order*.

---

## A4 – Progress Roll

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A3 closed (100%) |
| **Duration** | ~25 min |
| **Goal** | Resolving vows, journeys, combat, and epilogues (rulebook p. 17–18). |
| **Exam focus** | Rule contrast, reuse, no hidden parameters |

### Task

Extend `src/domain/roll.ts` with:

```ts
export function progressRoll(input: {
  progressScore: number;   // number of fully filled boxes
  challengeDice: ChallengeDice;
}): RollResult;
```

- Reuse `compareToChallenge` and `isMatch` from A3.
- **No** `actionDie`, **no** `stat`, **no** `momentum` parameter: momentum is completely ignored on Progress Rolls (neither burn nor negative penalty).
- `score` in the result is the `progressScore`.

### Test Cases (you write the `test`/`expect` lines yourself)

From `../src/domain/roll` (and `filledBoxes` from `../src/domain/ranks`) — put each ID at the start of its `test` title:

- **A4-C1** `progressRoll({ progressScore: 6, challengeDice: [4, 6] })` → `"weak_hit"` (rulebook example)
- **A4-C2** `{ progressScore: 7, challengeDice: [4, 6] }` → `"strong_hit"`; `{ progressScore: 3, challengeDice: [4, 6] }` → `"miss"`
- **A4-C3** `{ progressScore: 6, challengeDice: [5, 5] }` → `"strong_hit"`, `match: true`
- **A4-C4** `filledBoxes({ rank: "dangerous", ticks: 26 })` → `6`, and passing it as `progressScore` gives `score: 6`
- **A4-C5** `progressRoll.length === 1` (no momentum parameter – checked via function arity)

### Acceptance Criteria

- No duplication of the comparison logic from A3.
- All tests pass.

> **Why now?** Immediately after A3, while `compareToChallenge` is fresh. The contrast is the lesson: on a Progress Roll, progress *replaces* the action score, and momentum drops away entirely.

---

## A5 – Momentum

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A4 closed (100%) |
| **Duration** | ~60 min |
| **Goal** | The system's central buffer, complete and rule-compliant (rulebook p. 11–14). |
| **Exam focus** | State transitions, boundaries, interaction with A3 |

### Task

Create `src/domain/momentum.ts`:

```ts
export interface MomentumState { current: number; max: number; reset: number }
export interface MomentumAdjustment extends MomentumState { setback: boolean }
export function createMomentum(debilityCount?: number): MomentumState; // start +2 / max +10 / reset +2
export function adjustMomentum(state: MomentumState, delta: number): MomentumAdjustment; // clamps to [-6, max], reports setback at -6 + further loss
export function burnMomentum(state: MomentumState, dice: ChallengeDice): {
  cancelled: [boolean, boolean]; stateAfter: MomentumState;
};
export function actionDieCancelled(state: MomentumState, actionDie: number): boolean;
```

Rules:
- Start: `current = +2`, `max = +10`, `reset = +2` (`current` is `2` for `createMomentum(n)` too, capped at `max` if `max` were below `2`).
- 1 debility → `reset = +1`, `max = +9`; `n > 1` debilities → `reset = 0`, `max = 10 - n`.
- `adjustMomentum(state, delta)` returns a **new object** `{ current, max, reset, setback }` (does not mutate `state`). `current` is clamped to `[-6, state.max]`, `max` and `reset` are copied unchanged. `setback` is `true` **only** when `state.current === -6` and `delta < 0` (already at minimum and losing more — rulebook p. 13 Face a Setback); in that case `current` stays `-6`. All other adjustments have `setback: false`.
- **Burn:** only when `current > 0`; a challenge die is cancelled when `die < current` (not `<=`!). When burning (`current > 0`), afterwards `stateAfter.current = state.reset` (even if no die happened to be cancelled). When `current <= 0`, burning is not allowed: `cancelled = [false, false]` and `current` is unchanged. `stateAfter` is always a new object; `state` is never mutated.
- **Negative momentum:** when `current < 0` and `current === -actionDie` (momentum `-2` matches action die `2`), the action die is cancelled (`actionDie` itself is positive 1..10). Otherwise `false`.

### Test Cases (you write the `test`/`expect` lines yourself)

- **A5-C1** `createMomentum(0)` → `{ current: 2, max: 10, reset: 2 }`
- **A5-C2** `createMomentum(1)` → `reset: 1, max: 9` (and `current: 2`); `createMomentum(3)` → `reset: 0, max: 7` (and `current: 2`)
- **A5-C3** `adjustMomentum` clamps at `max` (e.g. `current: 8, max: 10` with `+5` → `current: 10, setback: false`) and at `-6` (e.g. `current: -4` with `-5` → `current: -6, setback: false`)
- **A5-C4** `adjustMomentum({ current: -6, ... }, -2)` → `.setback === true` and `.current === -6`; `adjustMomentum({ current: -6, ... }, +2)` → `.current === -4, .setback === false`
- **A5-C5** Burn at `current = +6`, dice `[5, 8]` → `cancelled = [true, false]` (rulebook example p. 12), then `stateAfter.current = state.reset`
- **A5-C6** Burn at `current = +9`, dice `[5, 8]` → both cancelled, `stateAfter.current = state.reset`
- **A5-C7** Burn at `current = 0` (and at `current = -2`) → nothing cancelled, `current` unchanged
- **A5-C8** `actionDieCancelled({ current: -2, ... }, 2) === true`, with `actionDie: 3` → `false`, with `current: 0` → `false`

### Acceptance Criteria

- All listed cases implemented as passing Vitest tests.
- `burnMomentum` does not mutate `state`, returns `stateAfter`.

> **Why now?** Momentum changes A3 (burn, cancelled action die), but **not** A4. Only once both roll types exist is that contrast visible. Before A3, "cancel a challenge die" would be a rule without a roll.

---

## A6 – Pay the Price (Deterministic)

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A5 closed (100%) |
| **Duration** | ~60 min |
| **Goal** | The 16 results + recursion – the first step toward *concrete* consequences, still entirely without AI. |
| **Exam focus** | Tables as data, recursion, explicit inputs |

### Task

Create `src/domain/pay-the-price.ts` with the complete table from `docs/ironsworn-rulebook.md` p. 105 (ranges 1–2, 3–5, 6–9, 10–16, 17–23, 24–32, 33–41, 42–50, 51–59, 60–68, 69–77, 78–85, 86–90, 91–94, 95–98, 99–00).

```ts
export function payThePrice(rolls: number[]): {
  tag: string;          // e.g. "The current situation worsens"
  rolls: number[];      // all d100 results consumed, for traceability
};
```

- `rolls` is a **plain list of d100 results (1..100)** – no RNG function, no hidden state. The first value selects the first tag; additional values are consumed by recursion. In production you generate them with `d100()`; in tests you simply write `[1, 42]`. Never mutate the caller's array, and the returned `rolls` list contains **exactly the values you consumed, in order**.
- **Canonical tags (exact strings, straight apostrophe, no trailing period)** — store them as data (an array of `{ min, max, tag }` rows is cleanest):

| Range | Exact `tag` string |
|---|---|
| 3–5 | `"A person or community you trusted loses faith in you, or acts against you"` |
| 6–9 | `"A person or community you care about is exposed to danger"` |
| 10–16 | `"You are separated from something or someone"` |
| 17–23 | `"Your action has an unintended effect"` |
| 24–32 | `"Something of value is lost or destroyed"` |
| 33–41 | `"The current situation worsens"` |
| 42–50 | `"A new danger or foe is revealed"` |
| 51–59 | `"It causes a delay or puts you at a disadvantage"` |
| 60–68 | `"It is harmful"` |
| 69–77 | `"It is stressful"` |
| 78–85 | `"A surprising development complicates your quest"` |
| 86–90 | `"It wastes resources"` |
| 91–94 | `"It forces you to act against your best intentions"` |
| 95–98 | `"A friend, companion, or ally is put in harm's way (or you are, if alone)"` |

- **Special range tags (exact strings):**
  - Dreadful tag (repeated 1–2): `"A dreadful, quest-changing event"` (never has `" (worsened)"` appended).
  - Empty-queue fallback tag: `"The current situation worsens"` (gets `" (worsened)"` appended if worsened, like any other non-dreadful tag).
- **Exact `tag` formatting rules (so every result is deterministic and testable):**
  - **Normal roll 3–98:** `tag` is its canonical string; if this resolution is marked worsened, `tag` is `canonical + " (worsened)"`.
  - **1–2 (roll is `1` or `2`):**
    - If the queue has no next value left → outcome is the fallback tag (`"The current situation worsens"`, plus `" (worsened)"` if already marked worsened).
    - Otherwise look at the next value `n` in the queue. If `n` is **also in 1..2** (e.g. `[1, 1]`, `[1, 2]`, `[2, 1]`): consume `n` as well and return the **dreadful tag** — **no third recursion** (anything further in the list is left unconsumed and does not appear in `rolls`), and never append `" (worsened)"`.
    - If `n` is outside 1..2: resolve `n` with the same rules (it may itself be `99`/`100`) and mark its tag worsened.
  - **99–100 (written 99–00 in the book; values `99` and `100` in d100):**
    - Resolve two sub-outcomes `A` and `B` from the remaining queue using these same rules (if the queue runs dry, a sub-outcome gets the plain fallback tag `"The current situation worsens"` with zero extra consumed values — `payThePrice([99]).tag` is therefore `"The current situation worsens (worsened)"` because both base tags match, and `payThePrice([99, 5])` joins `tag(5)` and the plain fallback with `" | "`).
    - Compare their base tags ignoring any trailing `" (worsened)"`: if identical, outcome tag is `<base> (worsened)` (only **one** `" (worsened)"` suffix, not doubled, and not `tagA | tagA`). Exception: if that base is the **dreadful tag** (`payThePrice([99, 1, 1, 1, 1])`), return `"A dreadful, quest-changing event"` with **no** `" (worsened)"` suffix ever (even if worsened by an outer 1–2).
    - If different, outcome tag is `tagA + " | " + tagB` (e.g. `payThePrice([99, 40, 60]).tag` is `"The current situation worsens | It is harmful"`).
    - If this whole 99–100 resolution is also marked worsened (e.g. it came after a 1–2), ensure its final tag ends with exactly **one** `" (worsened)"`.
- **Termination & short lists:** recursion always terminates (repeated 1–2 stops after the second 1–2, 99–00 consumes finite items, and running out of values in the input list never crashes). An empty input `[]` returns `{ tag: "The current situation worsens", rolls: [] }`.
- Output stays deliberately **abstract** (the tag), never already concretized – concretization is A10. (`Pay the Price` rolls `d100` values, so `100` in `rolls` is the `99–00` range.)

### Test Cases (you write the `test`/`expect` lines yourself)

- **A6-C1** Every integer `1..100` maps to exactly **one** non-empty tag with `rolls = [value]` for plain rows (for `1, 2, 99, 100` test with explicit extra rolls so they resolve, and test each of the 16 range boundaries: `3,5, 6,9, 10,16, ..., 95,98` against the exact strings above).
- **A6-C2** `payThePrice([33])` → `tag === "The current situation worsens"` and `rolls` deep-equals `[33]`.
- **A6-C3** `payThePrice([1, 42])` → `tag === "A new danger or foe is revealed (worsened)"` and `rolls` deep-equals `[1, 42]`.
- **A6-C4** `payThePrice([1, 1])` and `payThePrice([2, 1])` → `tag === "A dreadful, quest-changing event"`, `rolls` deep-equals the two consumed 1–2 values, and a third value in `[1, 1, 42]` is **not** consumed (`rolls` deep-equals `[1, 1]`).
- **A6-C5** `payThePrice([99, 40, 60])` → `tag === "The current situation worsens | It is harmful"` and `rolls` deep-equals `[99, 40, 60]`.
- **A6-C6** `payThePrice([99, 42, 42])` → `tag === "A new danger or foe is revealed (worsened)"` and `rolls` deep-equals `[99, 42, 42]`.
- **A6-C7** Same input list → same result (`toEqual`), and the input array passed in is not mutated (e.g. `const input = [1, 42]; payThePrice(input); expect(input).toEqual([1, 42]);`).

### Acceptance Criteria

- All 100 values map unambiguously to one tag.
- Recursion always terminates (no stack overflow on repeated 1–2, and no crash if the list runs out: `[1]`, `[99]`, `[99, 5]` all return cleanly with finite `rolls`).

> **Why now?** First contact with the *concretization gap*, but still fully deterministic. A6 also defines the `oracleTag` format that A10 needs. Without A3/A5, you wouldn't know what a "price" changes in the first place.

---

## A7 – Directed Relationships with History

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A6 closed (100%) |
| **Duration** | ~75 min |
| **Goal** | The data model that makes your core objective possible. |
| **Exam focus** | Graph edges, immutability, auditability |

### Task

1. Create `src/domain/entities.ts` (Zod schemas + `z.infer` types — shared by A8, A9, A10). Import `ChallengeRankSchema`, `MAX_TICKS` from `./ranks`:

```ts
export const StatsSchema = z.object({
  edge: z.number().int(), heart: z.number().int(), iron: z.number().int(), shadow: z.number().int(), wits: z.number().int(),
});
export const MomentumSchema = z.object({ current: z.number().int(), max: z.number().int(), reset: z.number().int() });
export const VowSchema = z.object({
  id: z.string().min(1), text: z.string().min(1), rank: ChallengeRankSchema, ticks: z.number().int().min(0).max(MAX_TICKS),
});
export const CharacterSchema = z.object({
  id: z.string().min(1), name: z.string().min(1), stats: StatsSchema,
  health: z.number().int().min(0).max(5), spirit: z.number().int().min(0).max(5), supply: z.number().int().min(0).max(5),
  momentum: MomentumSchema, debilities: z.array(z.string()), vows: z.array(VowSchema),
});
export const KnowledgeEntrySchema = z.object({
  factId: z.string().min(1), summary: z.string().min(1), state: z.enum(["knows", "believes", "suspects", "unaware"]),
});
export const NpcSchema = z.object({
  id: z.string().min(1), name: z.string().min(1),
  ogas: z.object({ occupation: z.string(), goal: z.string(), attitude: z.string(), stake: z.string() }),
  knowledge: z.array(KnowledgeEntrySchema),
  secrets: z.array(z.string()),
});
export const SceneSchema = z.object({
  location: z.string().min(1), situation: z.string(), presentNpcIds: z.array(z.string()),
});
export const TurnHistoryEntrySchema = z.object({ id: z.string().min(1), at: z.string().min(1), text: z.string() });
```

Also export the matching inferred types `Stats`, `Momentum`, `Vow`, `Character`, `KnowledgeEntry`, `Npc`, `Scene`, `TurnHistoryEntry` using `export type X = z.infer<typeof XSchema>;` (no `as` casts). Note: directed edges are **not** stored inside `Npc` — they live in one relationship list/state (single source of truth).

2. Create `src/domain/relationships.ts` (Zod schemas + pure functions, no FS, no `Date.now()` / `new Date()` — timestamps always arrive as the `at` parameter):

```ts
export const RelationshipKindSchema = z.enum(["kinship", "employment", "debt", "rivalry", "romance", "other"]);
export const DispositionSchema = z.enum(["friendly", "indifferent", "hostile"]);
export type RelationshipKind = z.infer<typeof RelationshipKindSchema>;
export type Disposition = z.infer<typeof DispositionSchema>;

export const RelationshipHistoryEntrySchema = z.object({
  reason: z.string().min(1), at: z.string().min(1),
  delta: z.number().optional(), disposition: DispositionSchema.optional(), previousLabel: z.string().optional(),
});
export type RelationshipHistoryEntry = z.infer<typeof RelationshipHistoryEntrySchema>;

export const RelationshipSchema = z.object({
  fromId: z.string().min(1), toId: z.string().min(1), kind: RelationshipKindSchema,
  label: z.string(), notes: z.string(),
  affinity: z.number().int().min(-10).max(10),
  disposition: DispositionSchema,
  history: z.array(RelationshipHistoryEntrySchema),
});
export type Relationship = z.infer<typeof RelationshipSchema>;

export type RelationshipState = Record<string, Relationship>; // plain JSON object keyed by relationshipKey

export interface RelationshipChange {
  fromId: string;
  toId: string;
  kind: RelationshipKind;
  reason: string;
  at: string;
  label?: string;
  notes?: string;
  affinityDelta?: number;
  disposition?: Disposition;
}

export function relationshipKey(fromId: string, toId: string): string; // exact format: `${fromId}->${toId}` (e.g. "brok->pc")
export function upsertRelationship(state: RelationshipState, change: RelationshipChange): RelationshipState;
export function replaceStaleLabel(state: RelationshipState, fromId: string, toId: string, newLabel: string, reason: string, at: string): RelationshipState;
```

Rules:
- `relationshipKey("brok", "pc")` is `"brok->pc"`; `relationshipKey("pc", "brok")` is `"pc->brok"` (distinct directed edges).
- `"pc"` is the reserved PC id (convention: `character.id === "pc"` in fixtures).
- `upsertRelationship(state, change)` **never mutates `state`** (returns a new `RelationshipState` object, and the updated edge gets a **new** `history` array):
  - **New edge** at `key = relationshipKey(change.fromId, change.toId)`: `label = change.label ?? ""`, `notes = change.notes ?? ""`, `disposition = change.disposition ?? "indifferent"`, `affinity = clamp(change.affinityDelta ?? 0, -10, 10)`, `kind = change.kind`, `fromId`/`toId` from `change`. Initial `history` is `[ { reason: change.reason, at: change.at, delta: change.affinityDelta ?? 0, disposition } ]`.
  - **Existing edge**: `kind = change.kind`, `label = change.label ?? existing.label`, `notes = change.notes ?? existing.notes`, `disposition = change.disposition ?? existing.disposition` (unchanged when omitted!), `affinity = clamp(existing.affinity + (change.affinityDelta ?? 0), -10, 10)`, `history = [...existing.history, { reason: change.reason, at: change.at, delta: change.affinityDelta ?? 0, disposition: nextDisposition }]` (exactly **one** new history entry; all old entries preserved in order).
  - Pass the resulting edge through `RelationshipSchema.parse(...)` (or validate inputs with `RelationshipKindSchema`/`DispositionSchema` first) so unknown `kind` or `disposition` values **throw** rather than entering state.
- `replaceStaleLabel(state, fromId, toId, newLabel, reason, at)`:
  - If no edge exists at `relationshipKey(fromId, toId)`, return `state` unchanged.
  - Otherwise return a new `RelationshipState` with that edge's `label` set to `newLabel` and exactly one appended history entry `{ reason, at, previousLabel: <old label>, disposition: edge.disposition }`. All other fields and older history entries are preserved, and `state` is never mutated. Because the old label is recorded in `previousLabel` inside `history`, it no longer appears in `label` (any current field) and **does** appear in `JSON.stringify(edge.history)`.

### Acceptance Criteria (you write the tests yourself)

Put each ID at the start of your `test` title (`test("A7-C1: ...", ...)`). CI ticks a box only when a test with that ID exists and passes; grader reference tests and code review verify the substance behind it.

- **A7-C1** `brok → pc` and `pc → brok` are **two separate** edges (`relationshipKey` returns `"brok->pc"` vs `"pc->brok"`, and after two `upsertRelationship` calls `Object.keys(next)` contains both keys).
- **A7-C2** Every `upsertRelationship` call produces exactly one new `history` entry with `reason` and `at`; old entries are preserved (e.g. history length 1 → 2 → 3) and input `state` is not mutated.
- **A7-C3** `affinityDelta: -11` on a new edge clamps `affinity` to `-10`, and `affinityDelta: 11` clamps to `+10` (and on an existing edge `upsertRelationship(state, { ...base, affinityDelta: -2, reason: "cooler", at })` without `disposition` leaves `disposition` unchanged).
- **A7-C4** `replaceStaleLabel` replaces `label` so the old label no longer appears in `edge.label` (and not in any top-level non-history field: check `JSON.stringify({ ...edge, history: [] })`), while `JSON.stringify(edge.history)` still contains the old label.
- **A7-C5** Unknown `kind`/`disposition` values are rejected by Zod (`RelationshipSchema.safeParse({ ...validEdge, kind: "soulmate" }).success === false`, same for `disposition: "meh"`, and `upsertRelationship` with an invalid cast `kind` throws).

> **Why now?** A6 did not know any *people*. Only with directed edges + history are there anchors for "who exactly does this price affect?". Without A7, A8 would have no edges to filter.

---

## A8 – ContextBuilder with Focus Tiers

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A7 closed (100%) |
| **Duration** | ~90 min |
| **Goal** | **Your core objective.** Send only the data genuinely relevant to the scene / addressed person / oracle result. |
| **Exam focus** | Pure function, prompt budget, information boundaries |

### Task

Create `src/context/builder.ts` as a **pure function** (no FS `node:fs`/`fs`, no network `fetch`, no `Date.now()`/`new Date()`, no `Math.random()` — CI checks this!). Types come from A7:

```ts
import type { Character, Scene, Npc, TurnHistoryEntry } from "../domain/entities";
import type { Relationship } from "../domain/relationships";

export interface ContextInput {
  character: Character;
  scene: Scene;                      // incl. presentNpcIds
  npcs: Npc[];                       // NPC records loaded for the scene
  relationships: Relationship[];     // all edges (only relevant ones are rendered)
  focusNpcIds: string[];             // addressed / affected by the oracle tag
  recentHistory: TurnHistoryEntry[]; // window, already bounded
  oracleTag?: string;
}
export function buildBriefing(input: ContextInput): string;
```

Join all emitted lines with `"\n"`. These five section header lines appear in this exact order (each header appears once, even when its section is empty):

1. `## Character`
   - `- Stats: edge <edge>, heart <heart>, iron <iron>, shadow <shadow>, wits <wits>` (from `character.stats`)
   - `- Tracks: health <health>, spirit <spirit>, supply <supply>, momentum <current>/<max> (reset <reset>)` (from `health`/`spirit`/`supply` and `character.momentum`)
   - `- Debilities: <comma-joined debilities, or "none" when empty>`
   - One line per vow in `character.vows`: `- Vow [<id>] (<rank>): <text> — <ticks> ticks` (where `<ticks>` is `vow.ticks`; only vows in `character.vows` appear).
2. `## Scene`
   - `- Location: <scene.location>`
   - `- Situation: <scene.situation>`
   - If `input.oracleTag !== undefined`: `- Oracle tag: <input.oracleTag>` (omit this line when `oracleTag` is undefined).
3. `## Focused NPCs` — Tier 1 full cards **only** for NPCs whose id appears in `focusNpcIds`, is in `scene.presentNpcIds`, and has a record in `input.npcs` (deduplicate `focusNpcIds`, keep their order):
   - Card header line: `### Full: <npc.id>`
   - `- Name: <npc.name>`
   - `- Occupation: <npc.ogas.occupation>`
   - `- Goal: <npc.ogas.goal>`
   - `- Attitude: <npc.ogas.attitude>`
   - `- Stake: <npc.ogas.stake>`
   - For each `k` in `npc.knowledge` where `k.state !== "unaware"`: `- Knowledge [<k.factId>] (<k.state>): <k.summary>` (skip `"unaware"` entries — the NPC does not know them).
   - For each `edge` in `input.relationships` where `edge.fromId === npc.id` AND (`edge.toId` is in `scene.presentNpcIds` with `edge.toId !== npc.id`, OR `edge.toId === input.character.id`): `- Edge <edge.fromId> -> <edge.toId> (<edge.kind>, <edge.disposition>, affinity <edge.affinity>): <edge.label>`
4. `## Present NPCs (stubs)` — Tier 2 one-line stubs for each `npc` in `input.npcs` whose `id` is in `scene.presentNpcIds` AND **not** among the IDs given full cards in section 3 (same order as `input.npcs`):
   - Exactly one line per non-focused present NPC: `- <npc.name>: <npc.ogas.occupation>` — nothing else from that NPC (no goal/attitude/stake, no edges, no knowledge, no secrets).
   - If `focusNpcIds` is `[]`, section 3 contains **zero** `### Full:` lines and every present NPC in `input.npcs` gets a stub line here.
5. `## Recent History` — take `window = input.recentHistory.slice(-6)` (the **last** at most 6 entries, in that order) and emit one line per entry: `- [<entry.at>] <entry.text.slice(0, 500)>`.

**Hard prohibitions (checked by golden tests and reference tests):**
- `npc.secrets` (no secret string from any NPC, focused or not) never appears in the briefing.
- Edges to **absent** NPCs (`edge.toId` not in `scene.presentNpcIds` and not `character.id`) never appear, and edges belonging to non-focused NPCs never appear in their stub lines. Never print `edge.notes`.
- `recentHistory` entries beyond the last 6 never appear; each entry's text is cut to ≤ 500 characters.
- Tier 3 (Archive): no loading other NPCs from outside `input.npcs` — `buildBriefing` never touches the filesystem or a store.

### Acceptance Criteria (golden tests, you write them yourself)

Put each ID at the start of your `test` title (`test("A8-C1: ...", ...)`). CI ticks a box only when a test with that ID exists and passes; grader reference tests and code review verify the substance behind it.

- **A8-C1** Fixture with 5 present NPCs, `focusNpcIds = ["brok"]`:
  - `brok` has all 4 OGAS fields, non-unaware knowledge, and its allowed edges inside its `### Full: brok` block (between `### Full: brok` and the next `## ` or `### Full:` header, or end of string).
  - The other 4 present NPCs appear as their exact `- <name>: <occupation>` stub lines under `## Present NPCs (stubs)`, without their `goal`/`attitude`/`stake` strings and without any `### Full:` card.
- **A8-C2** Every secret string from `npc.secrets` in the fixture is **not** in the briefing string (also not for a focused NPC, and `"unaware"` knowledge summaries are absent too).
- **A8-C3** An edge `brok → absent_npc` (with a unique label string) is **not** in the string, while an edge `brok → other_present_npc` is in `brok`'s full card block.
- **A8-C4** `recentHistory` with 12 entries (unique text markers `HIST-0` … `HIST-11`) → entries `HIST-0`…`HIST-5` are absent and `HIST-6`…`HIST-11` appear (exactly the last 6); and a single 600-character history entry is cut to ≤ 500 characters.
- **A8-C5** Empty `focusNpcIds = []` → `briefing` contains no `### Full:` line and all 5 present NPCs appear as `- <name>: <occupation>` stub lines.

> **Why now (and before A9)?** This is the project's most important design insight: context selection is a **pure function** `(State, Focus) → Briefing`, independent of storage. Testable with in-memory fixtures. If you built the store first, selection would be buried in file-reading code and impossible to test in isolation.

---

## A9 – Store and Persistence

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A8 closed (100%) |
| **Duration** | ~75 min |
| **Goal** | State survives a restart without enlarging the prompt. |
| **Exam focus** | Atomic writes, event log, ring buffer |

### Task

Create `src/store/campaign-store.ts` (the **only** module allowed to import `fs` / `node:fs`; use `node:fs` and `node:path`). Types from A7 (`Character`, `Npc`, `TurnHistoryEntry` from `../domain/entities` — and their Zod schemas `CharacterSchema`, `NpcSchema`, `TurnHistoryEntrySchema` for validation on load) and `Relationship`, `RelationshipSchema` from `../domain/relationships`.

Export these exact interfaces and functions:

```ts
export interface CampaignData {
  character: Character;
  npcs: Npc[];
  relationships: Relationship[];
  history: TurnHistoryEntry[];
}

export interface CampaignLogEntry {
  type: string;           // e.g. "turn", "delta-applied", "delta-rejected"
  at: string;             // ISO-8601 timestamp, e.g. "2026-12-29T12:00:00.000Z"
  action?: string;
  oracleTag?: string;
  consequence?: string;
  stateDelta?: unknown;
  details?: string;
}

export function isValidSlug(slug: string): boolean; // true iff /^[a-z0-9][a-z0-9-]{0,62}$/ (no "..", no slashes -> blocks path traversal)
export function writeJsonAtomic(filePath: string, value: unknown, beforeRename?: (tmpPath: string) => void): void;
export function saveCampaign(campaignsRoot: string, slug: string, data: CampaignData): void;
export function loadCampaign(campaignsRoot: string, slug: string): CampaignData;
export function appendHistory(campaignsRoot: string, slug: string, entry: TurnHistoryEntry): void;
export function appendLog(campaignsRoot: string, slug: string, entry: CampaignLogEntry): string; // returns full path of the .jsonl file written
```

`campaignsRoot` is the parent directory (in production `"campaigns"`, so files live in `campaigns/<slug>/`; in tests pass a fresh temp dir `fs.mkdtempSync(path.join(os.tmpdir(), "isw-store-"))` so tests never write into the repo). Clean up temp dirs in an `afterEach` (from `"vitest"`) or `try/finally` with `fs.rmSync(dir, { recursive: true, force: true })`.

Rules:
- **Slug safety:** `saveCampaign`, `loadCampaign`, `appendHistory`, `appendLog` throw an `Error` immediately when `!isValidSlug(slug)` (prevents `../` escaping `campaignsRoot`).
- **Layout inside `<campaignsRoot>/<slug>/`:** `character.json`, `npcs/<id>.json` (one file per NPC in `data.npcs`), `relationships.json`, `history.json`, `log/YYYY-MM-DD.jsonl`.
- **Atomic write `writeJsonAtomic`:**
  1. `fs.mkdirSync(path.dirname(filePath), { recursive: true })`.
  2. Write `JSON.stringify(value, null, 2) + "\n"` to the temp file `<filePath>.tmp` (same directory, so `rename` stays on the same filesystem).
  3. Call `beforeRename?.(tmpPath)` if provided (lets tests simulate a crash/corruption between write and rename without mocks).
  4. `fs.renameSync(tmpPath, filePath)`.
  5. If any step throws (including `beforeRename`): if `<filePath>.tmp` still exists, delete it (`fs.rmSync(tmpPath, { force: true })`) and rethrow the error. The existing target `filePath` must never be touched or deleted on failure, and no `.tmp` file may be left behind.
- **`saveCampaign`:** validates slug, writes `character.json`, `relationships.json`, and `history.json` via `writeJsonAtomic`, where `history.json` is the **ring buffer** `data.history.slice(-20)` (max 20, keeps the newest 20; never mutates `data.history`). Writes `npcs/<npc.id>.json` via `writeJsonAtomic` for every `npc` in `data.npcs` (validate `npc.id` with a safe filename check — non-empty, no `/` or `\` or `..` — or use `path.basename` check), and removes any `npcs/<otherId>.json` files left over from an earlier save whose id is no longer in `data.npcs`.
- **`loadCampaign`:** reads `character.json`, `relationships.json`, `history.json`, and all `npcs/*.json` files, parses them with Zod (`CharacterSchema.parse`, `z.array(NpcSchema).parse`, `z.array(RelationshipSchema).parse`, `z.array(TurnHistoryEntrySchema).parse`) so corrupted files throw instead of returning garbage. Returns `CampaignData` with `npcs` sorted by `npc.id` ascending (`a.id < b.id ? -1 : a.id > b.id ? 1 : 0`).
- **`appendHistory`:** reads existing `history.json` (or `[]` if it does not exist yet), appends `entry`, and writes `slice(-20)` via `writeJsonAtomic` (works even before any `saveCampaign` call).
- **`appendLog`:** appends `JSON.stringify(entry) + "\n"` (one **compact single-line** JSON object per entry — never pretty-print multi-line JSONL) to `<campaignsRoot>/<slug>/log/<day>.jsonl` where `day = entry.at.slice(0, 10)` (`YYYY-MM-DD` UTC prefix — deterministic, no local timezone shifting). Creates `log/` recursively if needed and returns the full file path.

### Acceptance Criteria (you write the tests yourself)

Put each ID at the start of your `test` title (`test("A9-C1: ...", ...)`). CI ticks a box only when a test with that ID exists and passes; grader reference tests and code review verify the substance behind it. For `toEqual` comparisons of `npcs`, sort expected `npcs` by `id` first (since `loadCampaign` returns them sorted by `id`).

- **A9-C1** After `saveCampaign(campaignsRoot, slug, data)` + fresh `loadCampaign(campaignsRoot, slug)`, `character`, `npcs` (sorted by `id`), `relationships`, and `history` `toEqual` the input data.
- **A9-C2** `history.json` never exceeds 20 entries when 30 are written: test **both** `appendHistory` called 30 times (entries `"e1"`…`"e30"` → `history.json` has length 20 and keeps `"e11"`…`"e30"`) and `saveCampaign` with a 30-entry `data.history` (`history.json` has 20 newest entries and `data.history.length` is still 30).
- **A9-C3** An intentionally corrupted temp file leaves the existing target file intact: write valid `writeJsonAtomic(file, { version: 1 })`, then `expect(() => writeJsonAtomic(file, { version: 2 }, (tmp) => { fs.writeFileSync(tmp, "{ broken"); throw new Error("simulated crash"); })).toThrow()`, and afterwards `JSON.parse(fs.readFileSync(file, "utf8"))` still equals `{ version: 1 }` and `fs.existsSync(file + ".tmp")` is `false`.
- **A9-C4** JSONL contains one valid JSON line per entry, split by date: `appendLog` entries with `at` on `"2026-12-29"` (2 entries) and `"2026-12-30"` (1 entry) create `log/2026-12-29.jsonl` (2 non-empty lines, each `JSON.parse`s to its entry) and `log/2026-12-30.jsonl` (1 line). Also check `isValidSlug("../evil")` is `false`.

> **Why now?** The data model (A2/A5/A7) is stable now, and A8 has defined the read interface. Atomic writes and ring buffers are *replaceable infrastructure* – no reason to build them before the logic.

---

## A10 – Concretization (Mock, then Model)

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A9 closed (100%) |
| **Duration** | ~120 min |
| **Goal** | Close the loop: `oracle_tag` → **concrete consequence + validated state deltas**. |
| **Exam focus** | Zod contract, untrusted input, applying deltas server-side |

### Task

1. Create `src/gm/contract.ts` with `ConcreteConsequenceSchema` and `StateDeltaSchema` (use `z.discriminatedUnion("kind", [...])` for `StateDeltaSchema` and `z.tuple([z.string(), z.string()])` for `alternatives`):

```ts
export const StateDeltaSchema = z.discriminatedUnion("kind", [
  z.object({ kind: z.literal("momentum"), delta: z.number().int() }),
  z.object({ kind: z.literal("track"), trackId: z.string().min(1), ticks: z.number().int() }),
  z.object({
    kind: z.literal("relationship"),
    fromId: z.string().min(1), toId: z.string().min(1),
    delta: z.number().int().optional(), label: z.string().optional(), reason: z.string().min(1),
  }),
]);
export type StateDelta = z.infer<typeof StateDeltaSchema>;

export const ConcreteConsequenceSchema = z.object({
  oracleTag: z.string().min(1),
  event: z.string().min(1),          // named, concrete, changes the situation
  whyItFits: z.string().min(1),
  stateDeltas: z.array(StateDeltaSchema),
  alternatives: z.tuple([z.string(), z.string()]),
});
export type ConcreteConsequence = z.infer<typeof ConcreteConsequenceSchema>;
```

2. Create `src/gm/concretize.ts` — model proposes, server validates (pure in-memory `applyDeltas` + separate FS logging via A9's `appendLog`; **no `fs` import here**):

```ts
import type { CampaignData } from "../store/campaign-store";

export interface GmAdapterRequest {
  oracleTag: string;
  briefing: string;
  attempt: number;          // 1 on first try, 2 on the single retry
  errorMessage?: string;    // omitted on attempt 1; non-empty error message on attempt 2
}
export interface GmAdapter {
  propose(request: GmAdapterRequest): Promise<unknown> | unknown; // raw object OR raw JSON string (may be invalid!)
}

export class MockGmAdapter implements GmAdapter {
  public readonly requests: GmAdapterRequest[] = [];
  constructor(responses: unknown[]) { /* copy array */ }
  // propose(request): push request to this.requests and return responses[i] for call i
  // (responses[responses.length - 1] once exhausted; throw Error if responses is empty)
}

export interface ConcretizeResult {
  consequence: ConcreteConsequence;
  usedFallback: boolean;
  attempts: number;          // 1 if first try succeeded, 2 otherwise
  error?: string;            // last error message when usedFallback is true
}
export function concretize(oracleTag: string, briefing: string, adapter: GmAdapter): Promise<ConcretizeResult>;

export interface ApplyDeltasResult {
  next: CampaignData;        // new object — input `state` is NEVER mutated
  applied: StateDelta[];
  rejected: Array<{ delta: StateDelta; reason: string }>;
}
export function applyDeltas(state: CampaignData, deltas: StateDelta[], presentNpcIds: string[], at: string): ApplyDeltasResult;
export function appendDeltaLog(campaignsRoot: string, slug: string, result: ApplyDeltasResult, at: string): void;
```

**`concretize` rules:**
- `propose` may return an **object** or a **JSON string**. If `typeof raw === "string"`, `JSON.parse(raw)` inside `try/catch` (catch syntax errors as validation failures). If `adapter.propose` itself throws/rejects, treat its message as a validation failure too (so a bad call can still be retried once).
- Validate parsed object with `ConcreteConsequenceSchema.safeParse(...)`.
- **Abstract-tag echo rejection:** normalize with `s.trim().toLowerCase().replace(/[.!"']+$/g, "")`; if `normalize(value.event) === normalize(oracleTag)` reject with an error message about not repeating the abstract tag (`"The current situation worsens"` vs `"The current situation worsens."` both rejected).
- Attempt 1: `await adapter.propose({ oracleTag, briefing, attempt: 1 })`. If valid, return `{ consequence, usedFallback: false, attempts: 1 }` (**no second call**).
- Attempt 2 (**exactly one retry, never 3 calls total**): `await adapter.propose({ oracleTag, briefing, attempt: 2, errorMessage: <non-empty error string from attempt 1> })`. If valid, return `{ consequence, usedFallback: false, attempts: 2 }`.
- If attempt 2 also fails: return the exact safe fallback with **no state change**:
  `{ consequence: { oracleTag, event: "Hold and reassess (no validated GM proposal)", whyItFits: lastError, stateDeltas: [], alternatives: [oracleTag, "Take no action"] }, usedFallback: true, attempts: 2, error: lastError }`.

**`applyDeltas` server-side validation rules (pure, deterministic; start from `const next = structuredClone(state)`):**
- Helpers: `isPc(id)` is `id === next.character.id || id === "pc"` (convention `character.id === "pc"`); `npcExists(id)` is `next.npcs.some(n => n.id === id)`; `npcPresent(id)` is `isPc(id) || (npcExists(id) && presentNpcIds.includes(id))`. Validate `deltas` items against `StateDeltaSchema` first if you like (or trust typed input; reference tests pass valid-schema items).
- Evaluate deltas in order against the evolving `next` state; collect every rejected delta as `{ delta, reason }` with a descriptive non-empty `reason` (mentioning what was unknown/absent/out of range) and **never apply it**. Accepted deltas are pushed to `applied` in order.
- `momentum`: new value `next.character.momentum.current + delta.delta`. Reject if `< -6` or `> next.character.momentum.max` (out-of-range values are rejected, never applied and not partially clamped). Otherwise update `next.character.momentum` via `adjustMomentum` from `../domain/momentum` (`{ current: adj.current, max: adj.max, reset: adj.reset }`).
- `track`: `trackId` matches `vow.id` in `next.character.vows`. Reject if no vow has that id (unknown track). Compute `ticks = vow.ticks + delta.ticks`; reject if `ticks < 0 || ticks > MAX_TICKS` (`MAX_TICKS` from `../domain/ranks`, i.e. 40). Otherwise set `vow.ticks = ticks` on the cloned vow.
- `relationship`:
  - Reject unknown `fromId` / `toId` (`!isPc(...) && !npcExists(...)`).
  - Reject **absent** NPC endpoints: if `delta.fromId` is an NPC not in `presentNpcIds` (and not PC), or `delta.toId` is an NPC not in `presentNpcIds` (and not PC) → reject.
  - Reject self-edges (`delta.fromId === delta.toId`).
  - Reject no-op relationship deltas where **both** `delta.delta === undefined` and `delta.label === undefined`.
  - Reject **non-existent edges**: no `r` in `next.relationships` has both `r.fromId === delta.fromId` and `r.toId === delta.toId`.
  - If `delta.delta !== undefined` and `edge.affinity + delta.delta` would be outside `-10..10` → reject (out of range).
  - If `delta.label !== undefined` and `delta.label.trim().length === 0` → reject (empty label).
  - Otherwise replace that edge in `next.relationships` with a new object: `affinity = edge.affinity + (delta.delta ?? 0)`, `label = delta.label !== undefined ? delta.label.trim() : edge.label`, and `history = [...edge.history, newEntry]` where `newEntry` is `{ reason: delta.reason, at, disposition: edge.disposition, ...(delta.delta !== undefined ? { delta: delta.delta } : {}), ...(delta.label !== undefined ? { previousLabel: edge.label } : {}) }` (one new history entry, old entries preserved; you may use A7's `upsertRelationship` via `RelationshipState` conversion or build the entry directly).

**`appendDeltaLog`:** for each delta in `result.applied` calls A9 `appendLog(campaignsRoot, slug, { type: "delta-applied", at, stateDelta: delta })`; for each `{ delta, reason }` in `result.rejected` calls `appendLog(campaignsRoot, slug, { type: "delta-rejected", at, stateDelta: delta, details: reason })` (imports `appendLog` from `../store/campaign-store`). This writes to `log/<YYYY-MM-DD>.jsonl` so rejections are auditable.

3. First `MockGmAdapter` (part of step 2), **only then** the real model adapter in `src/gm/model-adapter.ts` (no `fs`, no secrets read from disk):

```ts
import type { GmAdapter, GmAdapterRequest } from "./concretize";

export function buildGmPrompt(oracleTag: string, briefing: string, errorMessage?: string): string;
export function parseChatCompletionContent(responseJson: unknown): string; // extracts choices[0].message.content string (Zod-validated), throws Error if missing/invalid
export function createHttpGmAdapter(options: { endpoint: string; model: string; apiKey?: string }): GmAdapter;
```

- `buildGmPrompt` returns a prompt string containing `briefing` and `oracleTag`, instructing the model to output **JSON only** matching `ConcreteConsequenceSchema` (`oracleTag`, `event`, `whyItFits`, `stateDeltas`, `alternatives`), to name a **concrete person/place/change** and never output `oracleTag` verbatim as `event`, and never invent dice rolls. If `errorMessage` is provided, include `Previous response error: <errorMessage>` so the retry tells the model what failed.
- `parseChatCompletionContent` parses `{ choices: [{ message: { content: string } }] }` (at least 1 choice) with a Zod schema and returns `content`; invalid shapes throw an `Error` (ZodError is fine).
- `createHttpGmAdapter` returns `{ async propose(request: GmAdapterRequest) { ... } }` that builds `buildGmPrompt(request.oracleTag, request.briefing, request.errorMessage)`, calls `fetch(options.endpoint, { method: "POST", headers: { "Content-Type": "application/json", ...(options.apiKey !== undefined ? { Authorization: `Bearer ${options.apiKey}` } : {}) }, body: JSON.stringify({ model: options.model, messages: [{ role: "system", content: "You are an Ironsworn GM assistant. Respond with valid JSON only." }, { role: "user", content: prompt }] }) })`, throws `Error` if `!response.ok`, else `return parseChatCompletionContent(await response.json())` (returns the raw content string to `concretize` for JSON parsing + Zod validation + retry).
- CI and `exam-tests/` test **only** `buildGmPrompt` and `parseChatCompletionContent` offline (zero network calls in CI, no API key needed). You verify a live endpoint manually only if you have one; it is never required in CI.

### Acceptance Criteria (you write the tests yourself)

Put each ID at the start of your `test` title (`test("A10-C1: ...", ...)`). CI ticks a box only when a test with that ID exists and passes; grader reference tests and code review verify the substance behind it. These tests use `async test(...)` + `await expect(...)` because `concretize` returns a Promise. Use a temp `campaignsRoot` for `save`/`load`/`appendDeltaLog` and clean it up.

- **A10-C1** Tag `"The current situation worsens"` + fixture with bond/edge label `"Smith of Hallow"` → a scripted `MockGmAdapter` concrete response (`event` names Smith / a concrete place & change, e.g. `"Smith of Hallow's forge roof collapses in the storm at Hallow"`) passes `concretize` on attempt 1 (`usedFallback === false`, `attempts === 1`, `adapter.requests.length === 1`) and `consequence.event` contains `"Smith"` (or the concrete place) and is not the abstract tag. Also check `buildGmPrompt` includes the briefing and `parseChatCompletionContent({ choices: [{ message: { content: "hi" } }] })` returns `"hi"` (and throws on `{}`).
- **A10-C2** Invalid JSON (`new MockGmAdapter(["not json {{{", "still not json"]))` → `await concretize(...)` calls adapter **exactly twice** (`adapter.requests.length === 2`, `adapter.requests[1].attempt === 2`, `typeof adapter.requests[1].errorMessage === "string"` and non-empty), returns `usedFallback === true`, `attempts === 2`, and `consequence.stateDeltas` deep-equals `[]` — and `applyDeltas(state, result.consequence.stateDeltas, ["brok"], at).next` deep-equals `state` (no state change). Also check a valid second attempt succeeds with `attempts === 2, usedFallback === false` and exactly 2 calls.
- **A10-C3** A batch of `[unknownFromDelta, validMomentumDelta]` (first has `fromId: "unknown_npc"`, second `{ kind: "momentum", delta: -2 }` within momentum bounds) → `applyDeltas` rejects `unknown_npc` (`rejected.length === 1`, `next.relationships` has no edge with `fromId === "unknown_npc"`), applies the momentum delta (`applied.length === 1`, `next.character.momentum.current` decreased by 2), input `state` unmutated; then `appendDeltaLog(campaignsRoot, slug, result, at)` writes a JSONL line with `"delta-rejected"` (and `details` non-empty) that you read back and `JSON.parse`. Also test an absent NPC in `presentNpcIds` case (edge to an NPC not in `presentNpcIds` is rejected).
- **A10-C4** `event === oracleTag` (`new MockGmAdapter([{ ...validPayload, event: oracleTag }])`) → `concretize` rejects attempt 1 and retries: with `responses = [echoTagPayload, echoTagPayload]` it ends with `usedFallback === true` and `adapter.requests.length === 2`; with `responses = [echoTagPayload, goodConcretePayload]` attempt 2 succeeds (`usedFallback === false, attempts === 2`).
- **A10-C5** Full mock run (async test): `payThePrice([33])` → `buildBriefing(inputWithTag)` → `concretize(tag, briefing, mockAdapter)` → `applyDeltas(loadedState, result.consequence.stateDeltas, presentNpcIds, at)` → `appendDeltaLog` → `saveCampaign(campaignsRoot, slug, applied.next)` → `loadCampaign(campaignsRoot, slug)` and assert `loaded.character.momentum.current` (or updated edge label/history) reflects the applied delta and `loaded` matches `applied.next` (modulo `npcs` sorted by `id`). Also verify `concretize` never mutated `loadedState`.

> **Why last?** A10 needs *everything* before it: the tag (A6), focused NPCs and edges (A7/A8), tracks and momentum bounds (A2/A5), and persistence (A9). Without them, the GM would have no anchors and would produce exactly the diffuse result you want to avoid.

---

## Exam Log

| Task | Issue | Date | Points (0–10) | Status | Grader notes |
|---|---|---|---|---|---|
| T1 | #2 | 2026-12-29 | 10 | closed (100%) | PR #1 merged (merge `713cc6d`); 5/5 Vitest cases green, typecheck clean, strict options, explained Expected/Received; graded pre-CI |
| T2 | #3 | 2026-12-30 | 10 | closed (100%) | PR #15 merged (merge `1b161d5`); 19/19 learner tests + reference tests green, typecheck clean, CI 14/14 + grader 4/4 |
| A1 | #4 | | | open | |
| A2 | #5 | | | open | |
| A3 | #6 | | | open | |
| A4 | #7 | | | open | |
| A5 | #8 | | | open | |
| A6 | #9 | | | open | |
| A7 | #10 | | | open | |
| A8 | #11 | | | open | |
| A9 | #12 | | | open | |
| A10 | #13 | | | open | |
