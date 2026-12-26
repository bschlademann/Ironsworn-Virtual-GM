# Ironsworn Virtual GM – Plan

**Status:** v1.0, decided · **Date:** 2026-12-26  
**Goal:** A virtual GM for solo *Ironsworn*, built step by step while learning to program.  
**Task catalog:** [`tasks.md`](./tasks.md)  
**Rules source:** [`docs/ironsworn-rulebook.md`](./docs/ironsworn-rulebook.md) (1st Edition, Shawn Tomkin)  
**Project language:** English — documentation, code/comments, tests, and CLI/narration output. `notes.md` and the German rulebook remain unchanged source material.

---

## 1. Goals and Non-Goals

**Goals**

- Model the Ironsworn rules deterministically and testably (dice, momentum, progress tracks, harm/stress/supply, oracles, *Pay the Price*).
- Store NPC relationships as **directed, historized edges** (NPC→PC, NPC→NPC).
- Give the language model **only the smallest possible scene- and focus-relevant context**.
- Have the virtual GM translate abstract oracle results ("your current situation worsens") into **concrete, context-bound consequences with measurable state deltas**.
- Learn TypeScript, Node, Vitest, and Zod thoroughly along the way.

**Non-Goals (for M0–M4)**

- No Foundry plugin, no multiplayer, no UI framework.
- No Python, no YAML, no database, no Docker.
- No "the model rolls dice" — dice and state belong exclusively to the server.

---

## 2. Stack and Tooling Decisions

| Decision | Rationale |
|---|---|
| **TypeScript** | Rich data model (ranks, tracks, edges, unions for roll outcomes). Types are executable documentation and protect against magic numbers. |
| **Node.js ≥ 22** | Filesystem, HTTP, `async/await`, no build step to debug. |
| **Vitest** | Fast unit tests, native TypeScript. Test-driven build (Red → Green). Taught in **T1**. |
| **Zod** | Single boundary for untrusted input (files **and** model responses). Validated schemas instead of `as` casts. Taught in **T2**. |
| **npm** | Single package, no monorepo → no workspace setup and no second command syntax; `npm install` / `npm test` / `npm run typecheck` are familiar. **pnpm would be equivalent** (stricter `node_modules`, consistency with the Foundry project) — pure tooling choice, not design. |
| **JSON (no YAML), no Python** | Deliberate preference: **explicit braces `{ }` turn structural mistakes into loud syntax errors**, whereas indentation (YAML/Python) can stay silently wrong (one line indented one space too far = still valid, but a different meaning). Zod additionally catches semantic mistakes. Data therefore exclusively as **TS modules + JSON**; no `.yaml` files in the project. |
| **No React (for now)** | CLI first. UI is only a view of state and would otherwise bind to data structures that are still changing while learning. |

**Reference, not blueprint:** `../Foundry VTT Virtual DM` provides patterns for Zod schemas, atomic store, ContextBuilder, pure rules, and LLM adapter – but *not* its YAML authoring format and not its pnpm workspace setup.

---

## 3. Layer Architecture

Dependencies always point **downward**; `rules/` and `context/` must not import FS, network, or AI.

```text
ui/         CLI input, output of narration / consequence / state        (from A9/A10)
   │
gm/         Oracle drawing, concretization, Zod-validated turn deltas   (A10)
   │
context/    ContextBuilder: (State, Focus) → minimal briefing           (A8)
   │
store/      atomic JSON writes, JSONL log, history.json ring buffer     (A9)
   │
domain/     Zod schemas: Character, Npc, Relationship, Fact, Scene, Vow (A2, A5, A7)
   │
rules/      pure functions: dice, tracks, momentum, payThePrice         (A1–A6)
```

**Why this layer order?**  
Pure before impure, data before behavior, determinism before AI. The rules are the most valuable part – they must be testable without distraction from file or API errors.

---

## 4. Data Model (sketch, made concrete in A2/A5/A7)

```ts
// rules: pure (no hidden state; randomness only enters via thin wrappers)
type Roll = number;                            // value in [0, 1) from Math.random()
type ChallengeRank = "troublesome" | "dangerous" | "formidable" | "extreme" | "epic";
type Outcome = "strong_hit" | "weak_hit" | "miss";

// domain: Zod-validated
type ProgressTrack = { rank: ChallengeRank | null; ticks: number }; // 10 boxes × 4 ticks
type Momentum = { current: number; max: number; reset: number };    // -6..+10
type Character = {
  stats: { edge: number; heart: number; iron: number; shadow: number; wits: number };
  health: number; spirit: number; supply: number;                   // 0..+5
  momentum: Momentum;
  debilities: string[];
  vows: Array<{ id: string; text: string; rank: ChallengeRank; track: ProgressTrack }>;
};

// Relationship = directed edge, never prose
type Relationship = {
  fromId: string;                 // NPC or PC
  toId: string;
  kind: "kinship" | "employment" | "debt" | "rivalry" | "romance" | "other";
  label: string;                  // "Smith of Hallow", "owes money"
  notes: string;
  affinity: number;               // -10..+10
  disposition: "friendly" | "indifferent" | "hostile";
  history: Array<{ reason: string; at: string; delta?: number; disposition?: string }>;
};

type Npc = {
  id: string; name: string;
  ogas: { occupation: string; goal: string; attitude: string; stake: string };
  relationships: Relationship[];
  knowledge: Array<{ factId: string; state: "knows" | "believes" | "suspects" | "unaware" }>;
  secrets: string[];              // never leaves the store unfiltered
};

// Concretization (A10): the model only proposes
type ConcreteConsequence = {
  oracleTag: string;
  event: string;                  // named, concrete, changes the situation
  whyItFits: string;
  stateDeltas: StateDelta[];      // validated and applied server-side
  alternatives: string[];
};
```

**Important Ironsworn specifics:** A *Bond* is only the PC→NPC side. Whether the NPC likes the PC lives in a **separate directed edge** NPC→PC. Both together with NPC↔NPC edges make it possible to name a price like *"A person or community you care about is exposed to danger"* concretely.

---

## 5. Invariants (the actual grading criteria)

1. `rules/` and `context/` are **IO-free and deterministic**; `Math.random()` appears only in thin wrappers (`d6()`, `d10()`, `d100()`), and all testable logic takes plain numbers or a `rolls: number[]` list – no hidden state or fake RNG functions.
2. **NPCs have no moves** and do not roll; the language model never rolls and never invents outcomes.
3. Relationships are **directed edges with `history[]`**, never prose. Stale labels are replaced, not carried forward.
4. `secrets` and GM-only knowledge **never reach the prompt unfiltered**.
5. **No abstract oracle tag** reaches the output unconcretized.
6. `stateDeltas` are **validated server-side** (IDs, presence, existing edges, clamping), never applied directly by the model.
7. **Archive ≠ Prompt:** history is a window (≤ 6 turns), older entries are fetched on demand by entity ID/tag.
8. **Minimal context:** full cards only for focused NPCs; all other present NPCs appear as one-line stubs.

---

## 6. Ordering Principles

| Principle | Consequence for the build order |
|---|---|
| **Smallest feedback loop first** | A1 ends with a green test before any domain logic begins. |
| **Data model before behavior** | Ranks/tracks/schemas first, then functions on top of them. |
| **Pure before impure** | Pure rules and context selection first, then store, then AI. |
| **Guided tutorials before graded tasks** | T1 (Vitest) and T2 (Zod) teach the tools on trivial numbers before A1–A10 apply them to Ironsworn rules. |
| **Deterministic before stochastic** | Dice and tables with explicit inputs first, the model last. |
| **Contract before implementation** | Zod schema for consequence/deltas before the first model call. |
| **Architecture before infrastructure** | `ContextBuilder` (A8) **before** store (A9): selection is a pure function, independent of where state comes from. |

**Technical vs. didactic order**

- *Technically hard:* T1 → A1, T1 → T2 → A2, A2 → A3 → A5 → A10, A2/A7 → A10. Without a predecessor, a symbol or skill is missing.
- *Didactically chosen:* T1/T2 before A1/A2, A8 before A9, A10 last. Technically A9 could come before A8 – but then context selection would disappear into file-reading code and could not be tested in isolation.

```text
T1 ──► A1 ──► A2 ──► A3 ──► A4
 │            ▲       │
 └──► T2 ─────┘       └────► A5 ──► A6 ──► A7 ──► A8 ──► A9 ──► A10
```

**Four questions for every new task**

1. Which assumption do I need that doesn't exist yet? → build that first.
2. Can I check this in 10 lines with `expect(...)`? → if not, it's too early or too mixed.
3. Does this layer change if I swap storage or UI? → if yes, it's coupled to the shell too early.
4. What can I test with a fixture instead of real I/O? → fixture first.

---

## 7. Test Strategy

| Level | What is checked | Means |
|---|---|---|
| Unit | Rules, ranks, dice boundaries, momentum, Pay-the-Price recursion | Vitest + explicit inputs (`roll`, `rolls: number[]`, `challengeDice`), never `Math.random` in tests |
| Golden | `ContextBuilder`: prompt contains **only** focused full cards, rest stubs only, history ≤ 6 | Fixture state + string/length checks |
| Validation | Zod rejects unknown IDs, invalid deltas, secrets in the prompt | Schema tests |
| Integration | Store → Context → Concretization → Deltas → Persistence | Mock adapter, then real model |

T1 and T2 use standalone practice files (`tests/tutorial-vitest.test.ts`, `tests/tutorial-zod.test.ts`) so learning the tools stays separate from Ironsworn rules; they can be kept as a reference or deleted later.

**Determinism by design from A1:** `Math.random()` is called only inside `d6()`, `d10()`, and `d100()`. Every testable function takes explicit numbers (`roll`, `challengeDice`) or a plain `rolls: number[]` list, so tests never need a fake RNG and are always reproducible.

---

## 8. Grading (Exam Mode)

Each task is graded **0–10 points**. **8 points or more = passed**, otherwise targeted feedback + a small follow-up exercise, then re-grading. **No full solution** from the grader – you write the code yourself.

| Criterion | Weight |
|---|---|
| Correctness against the rulebook | 3 |
| Edge cases (ties, clamping, recursion, boundaries) | 2 |
| Type safety & Zod schema usage | 2 |
| Test coverage & determinism | 2 |
| Layer separation / context minimalism | 1 |

**Flow per task**

1. Grader gives the spec + a list of concrete test cases (no implementation, no test code).
2. You write the implementation and (from A7 onward) your own tests.
3. Grader reads your work, assigns points per rubric, names concrete weaknesses.
4. Below 8 points: fix + optional follow-up question → re-grade.
5. Only after passing → next task.

**Didactic progression of tests:**

- **T1–T2:** guided tutorials (short teach-section + worked example + practice exercise), graded with the same 0–10 rubric.
- **A1–A6:** concrete test cases given as a list → you write the `test`/`expect` lines yourself.
- **A7–A10:** spec + acceptance criteria only → you design the cases, tests, and implementation yourself.

---

## 9. Milestones

| Milestone | Tasks | Done when |
|---|---|---|
| **M0 – Foundation** | T1, T2, A1–A4 | Vitest + Zod tutorials passed, pure dice conversion, tracks, action/progress roll, all self-written tests green |
| **M1 – State & Rules** | A5–A6 | Momentum complete, *Pay the Price* incl. recursion, all tests green |
| **M2 – Relationships & Context** | A7–A8 | Directed edges with history, ContextBuilder with focus tiers and prompt-budget test |
| **M3 – Persistence** | A9 | Atomic writes, JSONL log, ring buffer, restart test |
| **M4 – Concretization** | A10 | Oracle tag → concrete consequence + validated deltas (mock adapter, then real model) |

---

## 10. Existing Files

`notes.md` (Chartopia comparison) and `docs/ironsworn-rulebook.md` are reference material and stay unchanged. In particular, `notes.md` documents discrepancies between the rulebook and Chartopia (e.g., Oracle 19 `81–93/94–00` in the book vs. `81–90/91–100`): **Always treat the rulebook as the source of truth.**
