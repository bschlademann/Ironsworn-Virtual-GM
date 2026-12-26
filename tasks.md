# Ironsworn Virtual GM – Task Catalog

**Companion to [`plan.md`](./plan.md).** Each task is an exam exercise: **0–10 points**, **pass at 8**. Rubric and flow are in `plan.md` §8.  
**Tests:** For **A1–A4**, complete Vitest files are provided (Red → Green). For **A5–A6**, concrete test cases are given as a list. From **A7** onward, you write the spec and tests yourself.

**Status legend:** `open` · `in progress` · `passed (points)` · `retake`

---

## A1 – Project Scaffold and Injected RNG

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | – |
| **Duration** | ~30 min |
| **Goal** | Get the tooling running and establish the most important testing principle: randomness is **injected**, not generated internally. |
| **Exam focus** | Determinism, module structure, tooling |

### Task

1. Create `package.json` (`"type": "module"`, scripts `test`, `typecheck`) and `tsconfig.json`. Install with `npm` (`npm install -D typescript vitest zod @types/node`).
2. Create `src/domain/rng.ts` with exactly this API:

```ts
export type Rng = () => number;                 // returns a value in [0, 1)
export const defaultRng: Rng = () => Math.random();
export function die(sides: number, rng?: Rng): number;   // 1..sides
export function d6(rng?: Rng): number;
export function d10(rng?: Rng): number;
export function d100(rng?: Rng): number;                // two d10: 1st = tens, 2nd = ones; 0 0 => 100
```

3. Create `tests/rng.test.ts` with the **provided test** and make it pass.

### Provided Test (`tests/rng.test.ts`)

```ts
import { describe, expect, it } from "vitest";
import { d6, d10, d100, die, type Rng } from "../src/domain/rng";

function sequenceRng(...values: number[]): Rng {
  let i = 0;
  return () => {
    if (i >= values.length) throw new Error("rng exhausted");
    return values[i++];
  };
}

describe("die / d6 / d10", () => {
  it("returns the smallest value at 0.0", () => {
    expect(d6(sequenceRng(0))).toBe(1);
    expect(d10(sequenceRng(0))).toBe(1);
  });

  it("returns the largest value at 0.999", () => {
    expect(d6(sequenceRng(0.999))).toBe(6);
    expect(d10(sequenceRng(0.999))).toBe(10);
  });

  it("accepts any number of sides", () => {
    expect(die(20, sequenceRng(0.5))).toBe(11);
  });

  it("is deterministic with an injected RNG", () => {
    expect(d6(sequenceRng(0.2))).toBe(d6(sequenceRng(0.2)));
  });
});

describe("d100 (two d10: tens, ones)", () => {
  it("reads 0 0 as 100", () => {
    expect(d100(sequenceRng(0, 0))).toBe(100);
  });

  it("reads 4 2 as 42", () => {
    expect(d100(sequenceRng(0.4, 0.2))).toBe(42);
  });

  it("reads 9 9 as 99", () => {
    expect(d100(sequenceRng(0.9, 0.9))).toBe(99);
  });

  it("always returns 1..100", () => {
    for (let i = 0; i < 1000; i++) {
      const value = d100();
      expect(value).toBeGreaterThanOrEqual(1);
      expect(value).toBeLessThanOrEqual(100);
    }
  });
});
```

### Acceptance Criteria

- `npm test` and `npm run typecheck` pass without errors.
- No `Math.random()` in `die()` – only in `defaultRng`.
- `d100` consumes **exactly two** `rng()` calls.

> **Why now?** A1 is the smallest feedback loop: afterwards, tooling errors are separated from domain errors. And injecting the RNG from day one makes *all* later dice tests reproducible.

---

## A2 – Challenge Ranks and Progress Tracks

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A1 passed |
| **Duration** | ~40 min |
| **Goal** | The shared foundation for vows, journeys, combat, and bonds. |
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

### Provided Test (`tests/ranks.test.ts`)

```ts
import { describe, expect, it } from "vitest";
import {
  ChallengeRankSchema,
  MAX_TICKS,
  filledBoxes,
  markProgress,
  type ProgressTrack,
} from "../src/domain/ranks";

const empty = (rank: ProgressTrack["rank"]): ProgressTrack => ({ rank, ticks: 0 });

describe("ChallengeRankSchema", () => {
  it("accepts all five ranks", () => {
    for (const rank of ["troublesome", "dangerous", "formidable", "extreme", "epic"]) {
      expect(ChallengeRankSchema.parse(rank)).toBe(rank);
    }
  });

  it("rejects unknown ranks", () => {
    expect(() => ChallengeRankSchema.parse("lethal")).toThrow();
  });
});

describe("markProgress", () => {
  it("marks 3 boxes for troublesome", () => {
    expect(markProgress(empty("troublesome")).ticks).toBe(12);
  });
  it("marks 2 boxes for dangerous", () => {
    expect(markProgress(empty("dangerous")).ticks).toBe(8);
  });
  it("marks 1 box for formidable", () => {
    expect(markProgress(empty("formidable")).ticks).toBe(4);
  });
  it("marks 2 ticks for extreme", () => {
    expect(markProgress(empty("extreme")).ticks).toBe(2);
  });
  it("marks 1 tick for epic", () => {
    expect(markProgress(empty("epic")).ticks).toBe(1);
  });
  it("marks always 1 tick for bonds (rank null)", () => {
    expect(markProgress(empty(null)).ticks).toBe(1);
  });
  it("clamps at MAX_TICKS", () => {
    const full: ProgressTrack = { rank: "troublesome", ticks: 37 };
    expect(markProgress(full).ticks).toBe(MAX_TICKS);
  });
  it("does not mutate the input track", () => {
    const original = empty("dangerous");
    const next = markProgress(original);
    expect(original.ticks).toBe(0);
    expect(next).not.toBe(original);
  });
});

describe("filledBoxes", () => {
  it("counts only fully filled boxes", () => {
    expect(filledBoxes({ rank: "dangerous", ticks: 15 })).toBe(3);
    expect(filledBoxes({ rank: "dangerous", ticks: 3 })).toBe(0);
    expect(filledBoxes({ rank: null, ticks: 40 })).toBe(10);
  });
});
```

### Acceptance Criteria

- All tests pass, `npm run typecheck` clean.
- No `as` cast for ranks, use `z.infer` instead.

> **Why now?** Every progress track (vow, journey, combat, bond) uses rank → ticks → filled boxes. Without A2, A4, A5 (setback), and A10 (deltas) would have no shared vocabulary.

---

## A3 – Action Roll

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A2 passed |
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

### Provided Test (`tests/roll.test.ts`)

```ts
import { describe, expect, it } from "vitest";
import { actionRoll, compareToChallenge, isMatch } from "../src/domain/roll";

describe("compareToChallenge", () => {
  it("strong hit when higher than both", () => {
    expect(compareToChallenge(6, [4, 5])).toBe("strong_hit");
  });
  it("weak hit when higher than one", () => {
    expect(compareToChallenge(6, [4, 8])).toBe("weak_hit");
  });
  it("miss when lower than or equal to both", () => {
    expect(compareToChallenge(4, [4, 8])).toBe("miss");
  });
  it("ties go to the challenge", () => {
    expect(compareToChallenge(5, [5, 5])).toBe("miss");
    expect(compareToChallenge(5, [4, 5])).toBe("weak_hit");
  });
});

describe("isMatch", () => {
  it("detects equal dice regardless of outcome", () => {
    expect(isMatch([7, 7])).toBe(true);
    expect(isMatch([7, 8])).toBe(false);
  });
});

describe("actionRoll", () => {
  it("matches the rulebook example (3 + 2 + 1 = 6 against 4, 8)", () => {
    const result = actionRoll({ actionDie: 3, stat: 2, adds: 1, challengeDice: [4, 8] });
    expect(result.score).toBe(6);
    expect(result.outcome).toBe("weak_hit");
    expect(result.match).toBe(false);
  });

  it("clamps the action score at 10", () => {
    const result = actionRoll({ actionDie: 6, stat: 3, adds: 5, challengeDice: [9, 10] });
    expect(result.score).toBe(10);
    expect(result.outcome).toBe("weak_hit"); // 10 > 9, but not > 10
  });

  it("treats adds as optional", () => {
    expect(actionRoll({ actionDie: 3, stat: 2, challengeDice: [4, 8] }).score).toBe(5);
  });

  it("returns strong_hit and match for 9 against 7, 7", () => {
    const result = actionRoll({ actionDie: 4, stat: 5, challengeDice: [7, 7] });
    expect(result.outcome).toBe("strong_hit");
    expect(result.match).toBe(true);
  });

  it("returns miss and match for 5 against 5, 5", () => {
    const result = actionRoll({ actionDie: 3, stat: 2, challengeDice: [5, 5] });
    expect(result.outcome).toBe("miss");
    expect(result.match).toBe(true);
  });
});
```

### Acceptance Criteria

- `actionRoll` **uses** `compareToChallenge` (no duplicated comparison logic).
- All tests pass.

> **Why now?** 90% of all moves use this roll. And extracting the comparison function is exactly why A4 can follow immediately and cleanly – *reusability determines the order*.

---

## A4 – Progress Roll

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A3 passed |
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

### Provided Test (`tests/progress.test.ts`)

```ts
import { describe, expect, it } from "vitest";
import { filledBoxes } from "../src/domain/ranks";
import { progressRoll } from "../src/domain/roll";

describe("progressRoll", () => {
  it("matches the rulebook example: 6 against 4, 6 => weak_hit", () => {
    expect(progressRoll({ progressScore: 6, challengeDice: [4, 6] }).outcome).toBe("weak_hit");
  });

  it("strong hit for 7 against 4, 6", () => {
    expect(progressRoll({ progressScore: 7, challengeDice: [4, 6] }).outcome).toBe("strong_hit");
  });

  it("miss for 3 against 4, 6", () => {
    expect(progressRoll({ progressScore: 3, challengeDice: [4, 6] }).outcome).toBe("miss");
  });

  it("detects a match on progress rolls too", () => {
    const result = progressRoll({ progressScore: 6, challengeDice: [5, 5] });
    expect(result.outcome).toBe("strong_hit");
    expect(result.match).toBe(true);
  });

  it("works with filledBoxes: 6 full boxes => score 6", () => {
    const score = filledBoxes({ rank: "dangerous", ticks: 26 });
    expect(score).toBe(6);
    expect(progressRoll({ progressScore: score, challengeDice: [4, 6] }).score).toBe(6);
  });

  it("has no momentum parameter (checked implicitly by the type)", () => {
    expect(progressRoll.length).toBe(1);
  });
});
```

### Acceptance Criteria

- No duplication of the comparison logic from A3.
- All tests pass.

> **Why now?** Immediately after A3, while `compareToChallenge` is fresh. The contrast is the lesson: on a Progress Roll, progress *replaces* the action score, and momentum drops away entirely.

---

## A5 – Momentum

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A4 passed |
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

### Provided Test Cases (you write the `expect` lines yourself)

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
| **Prerequisite** | A5 passed |
| **Duration** | ~60 min |
| **Goal** | The 16 results + recursion – the first step toward *concrete* consequences, still entirely without AI. |
| **Exam focus** | Tables as data, recursion, injected RNG |

### Task

Create `src/domain/pay-the-price.ts` with the complete table from `docs/ironsworn-rulebook.md` p. 105 (ranges 1–2, 3–5, 6–9, 10–16, 17–23, 24–32, 33–41, 42–50, 51–59, 60–68, 69–77, 78–85, 86–90, 91–94, 95–98, 99–00).

```ts
export function payThePrice(rng: Rng, roll?: number): {
  tag: string;          // e.g. "The current situation worsens"
  rolls: number[];      // every d100 rolled, for traceability
};
```

- `roll` is optional (for tests); without `roll`, use `d100(rng)`.
- **1–2:** roll again and worsen the result; on a repeated 1–2, a "dreadful, quest-changing" event (its own tag, no third recursion).
- **99–00:** roll **twice** more, both results occur; if they are identical, worsen the result.
- Output stays deliberately **abstract** (the tag), never already concretized – concretization is A10.

### Provided Test Cases (short form)

- Every range 1–100 maps to exactly **one** tag (no gaps, no overlaps).
- `roll = 33` → `"The current situation worsens"` (your favorite example).
- `roll = 1` followed by `roll = 42` → tag from 42, worsened, `rolls = [1, 42]`.
- `roll = 1` followed by `roll = 1` → dreadful tag, **no** third recursion.
- `roll = 99` followed by `40, 60` → both tags, `rolls = [99, 40, 60]`.
- `roll = 99` followed by `42, 42` → 42 **worsened**, not doubled.
- Determinism: same `sequenceRng` → same result.

### Acceptance Criteria

- All 100 values map unambiguously to one tag.
- Recursion always terminates (no stack overflow on repeated 1–2).

> **Why now?** First contact with the *concretization gap*, but still fully deterministic. A6 also defines the `oracleTag` format that A10 needs. Without A3/A5, you wouldn't know what a "price" changes in the first place.

---

## A7 – Directed Relationships with History

| | |
|---|---|
| **Status** | open |
| **Prerequisite** | A6 passed |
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
| **Prerequisite** | A7 passed |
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
| **Prerequisite** | A8 passed |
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
| **Prerequisite** | A9 passed |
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

| Task | Date | Points (0–10) | Status | Grader notes |
|---|---|---|---|---|
| A1 | | | open | |
| A2 | | | open | |
| A3 | | | open | |
| A4 | | | open | |
| A5 | | | open | |
| A6 | | | open | |
| A7 | | | open | |
| A8 | | | open | |
| A9 | | | open | |
| A10 | | | open | |
