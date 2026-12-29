# Ironsworn Virtual GM – Task Catalog

**Companion to [`plan.md`](./plan.md).** Each task is an exam exercise: **0–10 points**, **completed only at 100% (10/10 + every acceptance criterion)**. Rubric and flow are in `plan.md` §8.  
**Tests:** Start with the two guided tutorials **T1** (Vitest) and **T2** (Zod). From there, every task gives a concrete list of test cases; **you write all `test`/`expect` lines yourself** (Red → Green). From **A7** onward, you also design the cases and acceptance checks yourself.

**Git & GitHub rules**
- One branch + one Pull Request into `main` per task: branch `task/<id-lowercase>` (e.g. `task/t1`, `task/a1`), created from an up-to-date `main` only after all prerequisite issues are closed.
- **Only 100% closes an issue, and only closed issues unlock the next task.** Never write `Closes #N` / `Fixes #N` in commits or PR text (use `refs #N`).
- GitHub Issues + GitHub Actions CI (case IDs in test titles, live checklists on each issue, grader reference tests, branch protection) are set up **right after T1 closes**; from T2 onward CI tracks your progress on your issue.
- **Leave `Status` rows and the Exam Log untouched** – the grader updates them on `main` when grading/closing so your branches never conflict here.

**Status legend:** `open` · `in progress` · `retake` (graded < 10/10, fixing) · `closed (100%)`

---

## T1 – Tutorial: Your First Vitest Test

| | |
|---|---|
| **Status** | in progress |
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
| **Status** | open |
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

Create `tests/tutorial-zod.test.ts` and practice (import `z` from `"zod"`):

1. `const DieSchema = z.number().int().min(1).max(6);`
   - `expect(DieSchema.parse(3)).toBe(3)`
   - `expect(() => DieSchema.parse(7)).toThrow()`
   - `expect(() => DieSchema.parse(2.5)).toThrow()`
   - `expect(DieSchema.safeParse(7).success).toBe(false)`
   - `expect(DieSchema.safeParse(4).success).toBe(true)`
2. `const RankSchema = z.enum(["troublesome", "dangerous", "formidable", "extreme", "epic"]);`
   - accepts `"troublesome"`, rejects `"lethal"`
3. `const TrackSchema = z.object({ rank: RankSchema.nullable(), ticks: z.number().int().min(0).max(40) });`
   - accepts `{ rank: "dangerous", ticks: 12 }` and `{ rank: null, ticks: 0 }`
   - rejects `{ rank: "dangerous", ticks: 41 }` and `{ rank: "dangerous" }` (missing field)
4. Add `type Track = z.infer<typeof TrackSchema>;` and `const t: Track = TrackSchema.parse({ rank: null, ticks: 4 });` so `npm run typecheck` proves the derived type works.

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
export function dieFromRoll(sides: number, roll: number): number;          // 1..sides
export function d6FromRoll(roll: number): number;
export function d10FromRoll(roll: number): number;
export function d100FromRolls(tensRoll: number, onesRoll: number): number; // digits 0..9; 0 0 => 100

// Thin random wrappers – the only place Math.random() is called.
export function d6(): number;
export function d10(): number;
export function d100(): number;
```

Rules:
- `dieFromRoll(sides, roll) = Math.floor(roll * sides) + 1`; `d6FromRoll` and `d10FromRoll` use it with `6` and `10`.
- For `d100FromRolls`, each roll becomes a **digit 0..9** (`Math.floor(roll * 10)`), not a 1..10 die. `0 0` → `100`; otherwise `10 * tens + ones`.
- `d6()`, `d10()`, `d100()` call `Math.random()` and delegate to the pure functions.

2. Write `tests/rng.test.ts` yourself from the case list below (your first real test file – same `test`/`expect` pattern as T1).

### Test Cases (you write the `test`/`expect` lines yourself)

From `../src/domain/rng`:

- `dieFromRoll(6, 0)` → `1`; `d6FromRoll(0)` → `1`; `d10FromRoll(0)` → `1`
- `d6FromRoll(0.999)` → `6`; `d10FromRoll(0.999)` → `10`
- `dieFromRoll(20, 0.5)` → `11`
- `d100FromRolls(0, 0)` → `100`
- `d100FromRolls(0.4, 0.2)` → `42`
- `d100FromRolls(0.9, 0.9)` → `99`
- `d6()` returns 1..6, `d10()` returns 1..10, `d100()` returns 1..100 (sample 1000 calls each)

### Acceptance Criteria

- `npm test` and `npm run typecheck` pass without errors.
- `Math.random()` appears **only** in `d6()`, `d10()`, `d100()` – never in the `...FromRoll` functions.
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

From `../src/domain/ranks`:

- `ChallengeRankSchema.parse(...)` accepts all five ranks; rejects `"lethal"`
- `markProgress({ rank, ticks: 0 })`: troublesome → `12`, dangerous → `8`, formidable → `4`, extreme → `2`, epic → `1`, `null` → `1`
- `markProgress({ rank: "troublesome", ticks: 37 })` → `MAX_TICKS` (`40`), i.e. clamped
- `markProgress(original)` does not mutate `original` and returns a different object
- `filledBoxes({ rank: "dangerous", ticks: 15 })` → `3`; `ticks: 3` → `0`; `{ rank: null, ticks: 40 }` → `10`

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

From `../src/domain/roll`:

- `compareToChallenge(6, [4, 5])` → `"strong_hit"`; `(6, [4, 8])` → `"weak_hit"`; `(4, [4, 8])` → `"miss"`
- Ties go to the challenge: `(5, [5, 5])` → `"miss"`; `(5, [4, 5])` → `"weak_hit"`
- `isMatch([7, 7])` → `true`; `isMatch([7, 8])` → `false`
- `actionRoll({ actionDie: 3, stat: 2, adds: 1, challengeDice: [4, 8] })` (rulebook example) → `score: 6`, `"weak_hit"`, `match: false`
- `actionRoll({ actionDie: 6, stat: 3, adds: 5, challengeDice: [9, 10] })` → `score: 10` (clamped), `"weak_hit"`
- `actionRoll({ actionDie: 3, stat: 2, challengeDice: [4, 8] })` → `score: 5` (`adds` optional)
- `actionRoll({ actionDie: 4, stat: 5, challengeDice: [7, 7] })` → `"strong_hit"`, `match: true`
- `actionRoll({ actionDie: 3, stat: 2, challengeDice: [5, 5] })` → `"miss"`, `match: true`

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

From `../src/domain/roll` (and `filledBoxes` from `../src/domain/ranks`):

- `progressRoll({ progressScore: 6, challengeDice: [4, 6] })` → `"weak_hit"` (rulebook example)
- `{ progressScore: 7, challengeDice: [4, 6] }` → `"strong_hit"`; `{ progressScore: 3, challengeDice: [4, 6] }` → `"miss"`
- `{ progressScore: 6, challengeDice: [5, 5] }` → `"strong_hit"`, `match: true`
- `filledBoxes({ rank: "dangerous", ticks: 26 })` → `6`, and passing it as `progressScore` gives `score: 6`
- `progressRoll.length === 1` (no momentum parameter – checked implicitly)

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
export function createMomentum(debilityCount?: number): MomentumState; // start +2 / max +10 / reset +2
export function adjustMomentum(state: MomentumState, delta: number): MomentumState; // clamps to [-6, max], reports a setback at -6 + further loss
export function burnMomentum(state: MomentumState, dice: ChallengeDice): {
  cancelled: [boolean, boolean]; stateAfter: MomentumState;
};
export function actionDieCancelled(state: MomentumState, actionDie: number): boolean;
```

Rules:
- Start: `current = +2`, `max = +10`, `reset = +2`.
- 1 debility → `reset = +1`, `max = +9`; `n > 1` debilities → `reset = 0`, `max = 10 - n`.
- **Burn:** only when `current > 0`; a challenge die is cancelled when `die < current` (not `<=`!). Afterwards `current = reset`.
- **Negative momentum:** when `current < 0` and `current === actionDie`, the action die is cancelled.
- Minimum −6, maximum `max`. Further loss at −6 → `setback: true` (do not hide it behind clamping).

### Test Cases (you write the `test`/`expect` lines yourself)

- `createMomentum(0)` → `{ current: 2, max: 10, reset: 2 }`
- `createMomentum(1)` → `reset: 1, max: 9`; `createMomentum(3)` → `reset: 0, max: 7`
- `adjustMomentum` clamps at `max` and at `-6`
- `adjustMomentum({ current: -6, ... }, -2).setback === true`
- Burn at `current = +6`, dice `[5, 8]` → `cancelled = [true, false]` (rulebook example p. 12), then `current = reset`
- Burn at `current = +9`, dice `[5, 8]` → both cancelled
- Burn at `current = 0` → nothing cancelled
- `actionDieCancelled({ current: -2, ... }, 2) === true`, with `actionDie: 3` → `false`, with `current: 0` → `false`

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

- `rolls` is a **plain list of d100 results (1..100)** – no RNG function, no hidden state. The first value selects the first tag; additional values are consumed by recursion. In production you generate them with `d100()`; in tests you simply write `[1, 42]`.
- **1–2:** consume the next value and worsen the result; on a repeated 1–2, a "dreadful, quest-changing" event (its own tag, no third recursion).
- **99–100 (written 99–00 in the book):** consume **two** more values; both results occur; if they are identical, worsen the result.
- Output stays deliberately **abstract** (the tag), never already concretized – concretization is A10.

### Test Cases (you write the `test`/`expect` lines yourself)

- Every value 1–100 maps to exactly **one** tag (no gaps, no overlaps).
- `payThePrice([33])` → `"The current situation worsens"` (your favorite example).
- `payThePrice([1, 42])` → tag from 42, worsened; `rolls = [1, 42]`.
- `payThePrice([1, 1])` → dreadful tag, **no** third recursion.
- `payThePrice([99, 40, 60])` → both tags; `rolls = [99, 40, 60]`.
- `payThePrice([99, 42, 42])` → 42 **worsened**, not doubled.
- Same input list → same result.

### Acceptance Criteria

- All 100 values map unambiguously to one tag.
- Recursion always terminates (no stack overflow on repeated 1–2, and no crash if the list runs out).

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

Create `src/domain/relationships.ts` (Zod schemas + functions):

- `RelationshipSchema`: `fromId`, `toId`, `kind`, `label`, `notes`, `affinity` (−10…+10), `disposition`, `history[]` (`reason`, `at`, `delta?`, `disposition?`).
- `relationshipKey(fromId, toId)` → unique key for a **directed** edge.
- `upsertRelationship(state, change)` → updates an existing edge **or** creates a new one; always writes a `history` entry with `reason` and timestamp; clamps `affinity`.
- `replaceStaleLabel(state, fromId, toId, newLabel, reason)` → replaces an outdated label ("believes the PC is a town guard") so it **does not remain** as current state in the context.
- `"pc"` is a reserved target (resolved to the concrete PC ID later).

### Acceptance Criteria (you write the tests yourself)

- `brok → pc` and `pc → brok` are **two separate** edges.
- Every change produces exactly one `history` entry; old entries are preserved.
- `affinity` is clamped at −11 / +11.
- A replaced label no longer appears in any current field, only in `history`.
- Unknown `kind`/`disposition` values are rejected by Zod.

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

Create `src/context/builder.ts` as a **pure function** (no FS, no network):

```ts
export interface ContextInput {
  character: Character;
  scene: Scene;                      // incl. presentNpcIds
  npcs: Npc[];                       // only present NPCs loaded from the store
  relationships: Relationship[];
  focusNpcIds: string[];             // addressed / affected by the oracle tag
  recentHistory: TurnHistoryEntry[]; // window, already bounded
  oracleTag?: string;
}
export function buildBriefing(input: ContextInput): string;
```

**Tier rules:**

| Tier | Contents |
|---|---|
| **0 (always)** | Character slice (stats, health/spirit/supply, momentum, active vows with rank + progress) + scene header |
| **1 (Focus)** | **Full card** (OGAS + edges to PC + edges to *other present* NPCs + relevant knowledge) **only** for `focusNpcIds` |
| **2 (Rest)** | One-line stubs for remaining present NPCs: `name: occupation` |
| **3 (Archive)** | **Never** sent automatically; only fetched on demand by ID |

**Hard prohibitions:**
- `npc.secrets` never appears in the briefing.
- Edges to **absent** NPCs never appear.
- `recentHistory` is clamped to **≤ 6 entries** and **≤ 500 characters** per entry.

### Acceptance Criteria (golden tests, you write them yourself)

- Fixture with 5 present NPCs, `focusNpcIds = ["brok"]`:
  - `brok` has OGAS + relationships in the briefing.
  - The other 4 appear **only** as one-liners, without OGAS, without edges.
- A `secret` from the fixture is **not** in the string.
- An edge `brok → absent_npc` is **not** in the string.
- History with 12 entries → exactly the last 6, each ≤ 500 characters.
- Empty `focusNpcIds` → no full cards, only stubs.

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

Create `src/store/campaign-store.ts`:

- Directory layout `campaigns/<slug>/`: `character.json`, `npcs/<id>.json`, `relationships.json`, `history.json`, `log/YYYY-MM-DD.jsonl`.
- **Atomic write:** write a temp file in the same directory, then `rename` (no half-written JSON after a crash).
- `history.json` is a **ring buffer with max. 20** public entries; `buildBriefing` still receives only the last 6 (A8).
- `log/YYYY-MM-DD.jsonl`: append-only, one JSON line per event (action, oracle tag, consequence, state delta) with timestamp.

### Acceptance Criteria (you write the tests yourself)

- After `save()` + fresh `load()`, character, NPCs, edges, and history are identical.
- `history.json` never exceeds 20 entries when 30 are written.
- An intentionally corrupted temp file leaves the existing target file intact.
- JSONL contains one valid JSON line per entry, split by date.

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

1. Create `src/gm/contract.ts` with `ConcreteConsequenceSchema`:

```ts
{
  oracleTag: string,
  event: string,          // named, concrete, changes the situation
  whyItFits: string,
  stateDeltas: Array<
    | { kind: "momentum"; delta: number }
    | { kind: "track"; trackId: string; ticks: number }
    | { kind: "relationship"; fromId: string; toId: string; delta?: number; label?: string; reason: string }
  >,
  alternatives: [string, string]
}
```

2. Create `src/gm/concretize.ts`:
   - takes `oracleTag` + `briefing` (from A8) + a `GmAdapter`
   - validates the response with Zod (one retry with the error message, then safe fallback)
   - applies `stateDeltas` **validated server-side** to the store: unknown IDs, absent NPCs, non-existent edges, or out-of-range values are **rejected**, never applied
   - **rejects** any response whose `event` merely repeats the abstract tag ("The current situation worsens")

3. First `MockGmAdapter` (scripted responses for tests), **only then** a real model call.

### Acceptance Criteria (you write the tests yourself)

- Tag `"The current situation worsens"` + fixture with bond "Smith of Hallow" → concrete response names person/place/change, not the abstract tag.
- Invalid JSON → retry, then fallback with no state change.
- Delta with unknown `fromId` → rejected, remaining deltas applied, log records the rejection.
- `event === oracleTag` → response rejected.
- Full mock run: `Pay the Price` → `buildBriefing` → `concretize` → `applyDeltas` → `save` → `load`.

> **Why last?** A10 needs *everything* before it: the tag (A6), focused NPCs and edges (A7/A8), tracks and momentum bounds (A2/A5), and persistence (A9). Without them, the GM would have no anchors and would produce exactly the diffuse result you want to avoid.

---

## Exam Log

| Task | Issue | Date | Points (0–10) | Status | Grader notes |
|---|---|---|---|---|---|
| T1 | – (pre-CI) | | | in progress | |
| T2 | | | | open | |
| A1 | | | | open | |
| A2 | | | | open | |
| A3 | | | | open | |
| A4 | | | | open | |
| A5 | | | | open | |
| A6 | | | | open | |
| A7 | | | | open | |
| A8 | | | | open | |
| A9 | | | | open | |
| A10 | | | | open | |
