import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, expect, beforeEach, afterEach } from "vitest";
import { StateDeltaSchema, ConcreteConsequenceSchema } from "../src/gm/contract";
import { concretize, MockGmAdapter, applyDeltas, appendDeltaLog } from "../src/gm/concretize";
import type { ApplyDeltasResult, GmAdapterRequest, ConcretizeResult } from "../src/gm/concretize";
import { createHttpGmAdapter, buildGmPrompt, parseChatCompletionContent } from "../src/gm/model-adapter";
import type { CampaignData } from "../src/store/campaign-store";
import { saveCampaign, loadCampaign } from "../src/store/campaign-store";
import { payThePrice } from "../src/domain/pay-the-price";
import { buildBriefing } from "../src/context/builder";
import type { Relationship } from "../src/domain/relationships";
import type { StateDelta, ConcreteConsequence } from "../src/gm/contract";
import { deepFreeze } from "./helpers";

const ORACLE_TAG = "The current situation worsens";
const AT = "2026-12-29T15:00:00.000Z";

let root = "";
let cleanupDirs: string[] = [];

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "isw-exam-a10-"));
  cleanupDirs.push(root);
});

afterEach(() => {
  for (const dir of cleanupDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  cleanupDirs = [];
});

function concretePayload(overrides: Record<string, unknown> = {}): ConcreteConsequence {
  return {
    oracleTag: ORACLE_TAG,
    event: "Smith of Hallow's roof beam snaps in the gale at Hallow Forge",
    whyItFits: "A worsening situation threatens the blacksmith's livelihood and forge.",
    stateDeltas: [{ kind: "momentum", delta: -2 }],
    alternatives: ["Rescue the smith from the collapsing roof", "Grab your gear and flee the forge"],
    ...overrides,
  };
}

function edge(fromId: string, toId: string, affinity: number, label = "Acquaintance"): Relationship {
  return {
    fromId,
    toId,
    kind: "rivalry",
    label,
    notes: "",
    affinity,
    disposition: "indifferent",
    history: [{ reason: "Initial impression", at: "2026-12-29T10:00:00.000Z", disposition: "indifferent" }],
  };
}

function campaignFixture(): CampaignData {
  return {
    character: {
      id: "pc",
      name: "Asha",
      stats: { edge: 3, heart: 2, iron: 4, shadow: 1, wits: 3 },
      health: 5,
      spirit: 4,
      supply: 3,
      momentum: { current: 4, max: 10, reset: 2 },
      debilities: [],
      vows: [{ id: "vow-1", text: "Unite the clans", rank: "troublesome", ticks: 12 }],
    },
    npcs: [
      {
        id: "brok",
        name: "Brok Ironhand",
        ogas: { occupation: "Blacksmith", goal: "Keep forge lit", attitude: "Wary", stake: "His forge" },
        knowledge: [],
        secrets: [],
      },
      {
        id: "cora",
        name: "Cora Reed",
        ogas: { occupation: "Hunter", goal: "Feed village", attitude: "Friendly", stake: "Winter stores" },
        knowledge: [],
        secrets: [],
      },
      {
        id: "ghost",
        name: "Ghost Absent",
        ogas: { occupation: "Hermit", goal: "Hide", attitude: "Fearful", stake: "Secret" },
        knowledge: [],
        secrets: [],
      },
    ],
    relationships: [
      edge("brok", "pc", 4, "Trusts her blade"),
      edge("brok", "cora", 2, "Old friend"),
      edge("ghost", "pc", -1, "Watched from afar"),
    ],
    history: [{ id: "h1", at: "2026-12-29T11:00:00.000Z", text: "Arrived at Hallow Forge" }],
  };
}

const PRESENT = ["brok", "cora"];

test("reference A10: StateDeltaSchema and ConcreteConsequenceSchema enforce discriminated union and tuple shapes", () => {
  expect(StateDeltaSchema.safeParse({ kind: "momentum", delta: -2 }).success).toBe(true);
  expect(StateDeltaSchema.safeParse({ kind: "track", trackId: "vow-1", ticks: 4 }).success).toBe(true);
  expect(StateDeltaSchema.safeParse({ kind: "relationship", fromId: "brok", toId: "pc", delta: -1, reason: "Lied" }).success).toBe(true);
  expect(StateDeltaSchema.safeParse({ kind: "relationship", fromId: "brok", toId: "pc", label: "Friend", reason: "Saved life" }).success).toBe(true);

  expect(StateDeltaSchema.safeParse({ kind: "health", delta: -1 }).success).toBe(false);
  expect(StateDeltaSchema.safeParse({ kind: "momentum", delta: 1.5 }).success).toBe(false);
  expect(StateDeltaSchema.safeParse({ kind: "track", ticks: 2 }).success).toBe(false);
  expect(StateDeltaSchema.safeParse({ kind: "relationship", fromId: "brok", toId: "pc", delta: 1 }).success).toBe(false); // missing reason

  const good = concretePayload();
  expect(ConcreteConsequenceSchema.safeParse(good).success).toBe(true);
  expect(ConcreteConsequenceSchema.safeParse({ ...good, event: "" }).success).toBe(false);
  expect(ConcreteConsequenceSchema.safeParse({ ...good, whyItFits: "" }).success).toBe(false);
  expect(ConcreteConsequenceSchema.safeParse({ ...good, alternatives: ["only one"] }).success).toBe(false);
  expect(ConcreteConsequenceSchema.safeParse({ ...good, alternatives: ["a", "b", "c"] }).success).toBe(false);
  expect(ConcreteConsequenceSchema.safeParse({ ...good, stateDeltas: [{ kind: "bogus" }] }).success).toBe(false);
});

test("reference A10: MockGmAdapter returns scripted responses in order, records requests, repeats last when exhausted", async () => {
  const r1 = concretePayload({ event: "First concrete event" });
  const r2 = concretePayload({ event: "Second concrete event" });
  const mock = new MockGmAdapter([r1, r2]);

  const req1: GmAdapterRequest = { oracleTag: ORACLE_TAG, briefing: "brief-1", attempt: 1 };
  const req2: GmAdapterRequest = { oracleTag: ORACLE_TAG, briefing: "brief-2", attempt: 2, errorMessage: "bad" };
  const out1 = await mock.propose(req1);
  const out2 = await mock.propose(req2);
  expect(out1).toEqual(r1);
  expect(out2).toEqual(r2);
  expect(mock.requests).toEqual([req1, req2]);

  // Beyond scripted responses -> repeats last response rather than undefined.
  const out3 = await mock.propose({ ...req1, attempt: 3 });
  expect(out3).toEqual(r2);

  const empty = new MockGmAdapter([]);
  await expect(Promise.resolve().then(() => empty.propose(req1))).rejects.toThrow();
});

test("reference A10: concretize succeeds on attempt 1 with valid object OR valid JSON string (no unnecessary retry)", async () => {
  const payload = concretePayload();
  const mockObj = new MockGmAdapter([payload, concretePayload({ event: "Should never be used" })]);
  const res1 = await concretize(ORACLE_TAG, "BRIEFING-TEXT-123", mockObj);
  expect(res1.usedFallback).toBe(false);
  expect(res1.attempts).toBe(1);
  expect(res1.consequence).toEqual(payload);
  expect(mockObj.requests.length).toBe(1);
  expect(mockObj.requests[0]).toMatchObject({ oracleTag: ORACLE_TAG, briefing: "BRIEFING-TEXT-123", attempt: 1 });

  const mockStr = new MockGmAdapter([JSON.stringify(payload)]);
  const res2 = await concretize(ORACLE_TAG, "BRIEFING-TEXT-123", mockStr);
  expect(res2.usedFallback).toBe(false);
  expect(res2.attempts).toBe(1);
  expect(res2.consequence).toEqual(payload);
  expect(mockStr.requests.length).toBe(1);
});

test("reference A10: A10-C2 invalid JSON retries exactly once with errorMessage; 2 failures -> exact fallback, never 3 calls", async () => {
  const payload = concretePayload();
  const retryOk = new MockGmAdapter(["{ this is not json", JSON.stringify(payload), "third-never-called"]);
  const okRes = await concretize(ORACLE_TAG, "brief", retryOk);
  expect(okRes.usedFallback).toBe(false);
  expect(okRes.attempts).toBe(2);
  expect(okRes.consequence).toEqual(payload);
  expect(retryOk.requests.length).toBe(2);
  expect(retryOk.requests[1].attempt).toBe(2);
  expect(typeof retryOk.requests[1].errorMessage).toBe("string");
  expect(retryOk.requests[1].errorMessage!.length).toBeGreaterThan(0);

  // Zod-invalid object on attempt 1 also triggers one retry.
  const schemaRetry = new MockGmAdapter([{ ...payload, alternatives: ["only one"] }, payload]);
  const schemaRes = await concretize(ORACLE_TAG, "brief", schemaRetry);
  expect(schemaRes.usedFallback).toBe(false);
  expect(schemaRes.attempts).toBe(2);
  expect(schemaRes.consequence).toEqual(payload);
  expect(schemaRetry.requests.length).toBe(2);

  // Two failures -> exact fallback; mock has extra bad items to prove concretize stops at 2 calls.
  const failMock = new MockGmAdapter(["bad json {{{", "still bad json", concretePayload(), concretePayload()]);
  const failRes = await concretize(ORACLE_TAG, "brief", failMock);
  expect(failMock.requests.length).toBe(2);
  expect(failMock.requests[1].attempt).toBe(2);
  expect(typeof failMock.requests[1].errorMessage).toBe("string");
  expect(failMock.requests[1].errorMessage!.length).toBeGreaterThan(0);

  expect(failRes.usedFallback).toBe(true);
  expect(failRes.attempts).toBe(2);
  expect(typeof failRes.error).toBe("string");
  expect(failRes.error!.length).toBeGreaterThan(0);
  expect(failRes.consequence).toEqual({
    oracleTag: ORACLE_TAG,
    event: "Hold and reassess (no validated GM proposal)",
    whyItFits: failRes.consequence.whyItFits,
    stateDeltas: [],
    alternatives: [ORACLE_TAG, "Take no action"],
  });
  expect(failRes.consequence.whyItFits.length).toBeGreaterThan(0);
  expect(failRes.consequence.whyItFits).toBe(failRes.error);

  // Fallback stateDeltas applied to state -> no state change at all.
  const state = campaignFixture();
  const before = structuredClone(state);
  const applied = applyDeltas(state, failRes.consequence.stateDeltas, PRESENT, AT);
  expect(applied.next).toEqual(state);
  expect(applied.applied).toEqual([]);
  expect(applied.rejected).toEqual([]);
  expect(state).toEqual(before);
});

test("reference A10: concretize handles adapter throwing/rejecting as a validation failure and retries once", async () => {
  let calls = 0;
  const flakyAdapter = {
    propose(request: GmAdapterRequest): unknown {
      calls++;
      if (calls === 1) throw new Error("model timed out");
      expect(request.attempt).toBe(2);
      expect(request.errorMessage).toContain("model timed out");
      return JSON.stringify(concretePayload());
    },
  };
  const res = await concretize(ORACLE_TAG, "brief", flakyAdapter);
  expect(calls).toBe(2);
  expect(res.usedFallback).toBe(false);
  expect(res.attempts).toBe(2);

  const alwaysThrows = {
    async propose(): Promise<unknown> {
      throw new Error("persistent outage");
    },
  };
  const failRes: ConcretizeResult = await concretize(ORACLE_TAG, "brief", alwaysThrows);
  expect(failRes.usedFallback).toBe(true);
  expect(failRes.attempts).toBe(2);
  expect(failRes.consequence.stateDeltas).toEqual([]);
});

test("reference A10: A10-C4 event echoing oracleTag is rejected and retried once (exact and normalized echo)", async () => {
  const echoExact = concretePayload({ event: ORACLE_TAG });
  const echoNormalized = concretePayload({ event: `  ${ORACLE_TAG.toUpperCase()}.  ` });
  const good = concretePayload();

  const recoverMock = new MockGmAdapter([echoExact, good, concretePayload({ event: "never used" })]);
  const recovered = await concretize(ORACLE_TAG, "brief", recoverMock);
  expect(recoverMock.requests.length).toBe(2);
  expect(recovered.usedFallback).toBe(false);
  expect(recovered.attempts).toBe(2);
  expect(recovered.consequence).toEqual(good);

  const normalizedMock = new MockGmAdapter([echoNormalized, echoExact]);
  const failed = await concretize(ORACLE_TAG, "brief", normalizedMock);
  expect(normalizedMock.requests.length).toBe(2);
  expect(failed.usedFallback).toBe(true);
  expect(failed.consequence.stateDeltas).toEqual([]);
});

test("reference A10: applyDeltas validates momentum and track ranges without partial clamping and without mutation", () => {
  const state = campaignFixture(); // momentum 4/10 reset 2, vow ticks 12

  // Momentum within [-6, max].
  const okM = applyDeltas(state, [{ kind: "momentum", delta: 6 }], PRESENT, AT); // 4 + 6 = 10
  expect(okM.applied.length).toBe(1);
  expect(okM.rejected.length).toBe(0);
  expect(okM.next.character.momentum).toEqual({ current: 10, max: 10, reset: 2 });

  // Exact -6 is allowed, below -6 is rejected (not clamped to -6).
  const exactMin = applyDeltas({ ...state, character: { ...state.character, momentum: { current: -4, max: 10, reset: 2 } } }, [{ kind: "momentum", delta: -2 }], PRESENT, AT);
  expect(exactMin.rejected.length).toBe(0);
  expect(exactMin.next.character.momentum.current).toBe(-6);

  const belowMin = applyDeltas(state, [{ kind: "momentum", delta: -12 }], PRESENT, AT); // 4 - 12 = -8
  expect(belowMin.rejected.length).toBe(1);
  expect(belowMin.applied.length).toBe(0);
  expect(belowMin.rejected[0].reason.length).toBeGreaterThan(0);
  expect(belowMin.next.character.momentum.current).toBe(4); // unchanged, not clamped!

  const aboveMax = applyDeltas(state, [{ kind: "momentum", delta: 20 }], PRESENT, AT);
  expect(aboveMax.rejected.length).toBe(1);
  expect(aboveMax.next.character.momentum.current).toBe(4); // unchanged, not clamped to 10!

  // Track deltas match vow.id via trackId, stay in 0..MAX_TICKS (40).
  const okT = applyDeltas(state, [{ kind: "track", trackId: "vow-1", ticks: 4 }], PRESENT, AT);
  expect(okT.applied.length).toBe(1);
  expect(okT.next.character.vows[0].ticks).toBe(16);
  expect(okT.next.character.vows[0].rank).toBe("troublesome");

  const exact40 = applyDeltas(
    { ...state, character: { ...state.character, vows: [{ ...state.character.vows[0], ticks: 28 }] } },
    [{ kind: "track", trackId: "vow-1", ticks: 12 }],
    PRESENT,
    AT
  );
  expect(exact40.rejected.length).toBe(0);
  expect(exact40.next.character.vows[0].ticks).toBe(40);

  for (const badTrack of [
    { kind: "track", trackId: "vow-1", ticks: 29 } as StateDelta, // 12 + 29 = 41 -> reject (not clamp)
    { kind: "track", trackId: "vow-1", ticks: -13 } as StateDelta, // 12 - 13 = -1 -> reject
    { kind: "track", trackId: "no-such-vow", ticks: 4 } as StateDelta, // unknown vow id
  ]) {
    const res = applyDeltas(state, [badTrack], PRESENT, AT);
    expect(res.applied).toEqual([]);
    expect(res.rejected.length).toBe(1);
    expect(res.next.character.vows[0].ticks).toBe(12);
  }

  expect(state.character.momentum.current).toBe(4);
  expect(state.character.vows[0].ticks).toBe(12);
});

test("reference A10: A10-C3 applyDeltas relationship rules: unknown, absent, self, missing edge, range, label", () => {
  const state = campaignFixture(); // edges brok->pc (aff 4), brok->cora (aff 2), ghost->pc (aff -1); present: brok, cora

  const rejectedCases: StateDelta[] = [
    { kind: "relationship", fromId: "unknown_npc", toId: "pc", delta: 1, reason: "x" }, // unknown fromId
    { kind: "relationship", fromId: "brok", toId: "unknown_npc", delta: 1, reason: "x" }, // unknown toId
    { kind: "relationship", fromId: "ghost", toId: "pc", delta: 1, reason: "x" }, // absent NPC fromId (edge exists, NPC in store, NOT present)
    { kind: "relationship", fromId: "brok", toId: "ghost", delta: 1, reason: "x" }, // absent target (even nonexistent edge check aside)
    { kind: "relationship", fromId: "brok", toId: "brok", delta: 1, reason: "x" }, // self-edge
    { kind: "relationship", fromId: "cora", toId: "pc", delta: 1, reason: "x" }, // edge cora->pc does not exist
    { kind: "relationship", fromId: "brok", toId: "pc", reason: "x" }, // neither delta nor label
    { kind: "relationship", fromId: "brok", toId: "pc", delta: -20, reason: "x" }, // 4 - 20 = -16 out of range
    { kind: "relationship", fromId: "brok", toId: "pc", delta: 20, reason: "x" }, // 4 + 20 = 24 out of range
    { kind: "relationship", fromId: "brok", toId: "pc", label: "   ", reason: "x" }, // blank label
  ];

  for (const delta of rejectedCases) {
    const res = applyDeltas(state, [delta], PRESENT, AT);
    expect(res.applied, JSON.stringify(delta)).toEqual([]);
    expect(res.rejected.length).toBe(1);
    expect(res.rejected[0].delta).toEqual(delta);
    expect(res.rejected[0].reason.length).toBeGreaterThan(0);
    expect(res.next.relationships).toEqual(state.relationships); // zero changes
  }

  // Valid relationship delta: affinity updated, history appended with reason/at, PC recognized via "pc" or character.id.
  const validDelta = applyDeltas(
    state,
    [
      { kind: "relationship", fromId: "brok", toId: "pc", delta: 3, reason: "Stood together against the raiders" },
      { kind: "relationship", fromId: "brok", toId: "cora", label: "Sworn hunting partner", reason: "Pact made" },
    ],
    PRESENT,
    AT
  );
  expect(validDelta.rejected).toEqual([]);
  expect(validDelta.applied.length).toBe(2);

  const brokPc = validDelta.next.relationships.find((r) => r.fromId === "brok" && r.toId === "pc")!;
  expect(brokPc.affinity).toBe(7);
  expect(brokPc.label).toBe("Trusts her blade"); // unchanged when label omitted
  expect(brokPc.history.length).toBe(2);
  expect(brokPc.history[1]).toMatchObject({ reason: "Stood together against the raiders", at: AT });

  const brokCora = validDelta.next.relationships.find((r) => r.fromId === "brok" && r.toId === "cora")!;
  expect(brokCora.label).toBe("Sworn hunting partner");
  expect(brokCora.affinity).toBe(2); // unchanged when delta omitted
  expect(brokCora.history.length).toBe(2);

  // Original state untouched.
  expect(state.relationships[0].affinity).toBe(4);
  expect(state.relationships[0].history.length).toBe(1);
});

test("reference A10: applyDeltas evaluates sequentially in order, preserves rejected order, deep-freeze safe", () => {
  const frozen = deepFreeze(campaignFixture()); // brok->pc affinity starts at 4
  const d1: StateDelta = { kind: "relationship", fromId: "brok", toId: "pc", delta: 3, reason: "step 1" }; // 4 -> 7
  const d2: StateDelta = { kind: "relationship", fromId: "brok", toId: "pc", delta: 3, reason: "step 2" }; // 7 -> 10
  const d3: StateDelta = { kind: "relationship", fromId: "brok", toId: "pc", delta: 1, reason: "step 3" }; // 10 + 1 = 11 -> reject!
  const badTrack: StateDelta = { kind: "track", trackId: "missing", ticks: 1 };

  const res: ApplyDeltasResult = applyDeltas(frozen, [d1, badTrack, d2, d3], PRESENT, AT);
  expect(res.applied).toEqual([d1, d2]);
  expect(res.rejected.map((r) => r.delta)).toEqual([badTrack, d3]);

  const edgeResult = res.next.relationships.find((r) => r.fromId === "brok" && r.toId === "pc")!;
  expect(edgeResult.affinity).toBe(10);
  expect(edgeResult.history.length).toBe(1 + 2); // initial 1 + 2 applied entries only

  // Input state never mutated; all-rejected next is a fresh deep-equal clone.
  expect(frozen.relationships[0].affinity).toBe(4);
  const allRejected = applyDeltas(frozen, [badTrack], PRESENT, AT);
  expect(allRejected.next).toEqual(frozen);
  expect(allRejected.next).not.toBe(frozen);
});

test("reference A10: A10-C3 appendDeltaLog records applied and rejected deltas as JSONL lines", () => {
  const state = campaignFixture();
  const validM: StateDelta = { kind: "momentum", delta: -2 };
  const unknownRel: StateDelta = { kind: "relationship", fromId: "unknown_npc", toId: "pc", delta: 1, reason: "Lie exposed" };
  const result = applyDeltas(state, [unknownRel, validM], PRESENT, AT);

  appendDeltaLog(root, "log-camp", result, AT);
  // Also check a second call appends rather than overwriting.
  appendDeltaLog(root, "log-camp", result, AT);

  const filePath = path.join(root, "log-camp", "log", "2026-12-29.jsonl");
  expect(fs.existsSync(filePath)).toBe(true);
  const lines = fs.readFileSync(filePath, "utf8").split("\n").filter((l) => l.length > 0);
  expect(lines.length).toBe(4); // (1 applied + 1 rejected) x 2 calls

  const parsed = lines.map((l) => JSON.parse(l));
  expect(parsed.filter((p) => p.type === "delta-applied").length).toBe(2);
  expect(parsed.filter((p) => p.type === "delta-rejected").length).toBe(2);
  const rejectedLine = parsed.find((p) => p.type === "delta-rejected");
  const appliedLine = parsed.find((p) => p.type === "delta-applied");
  expect(rejectedLine).toBeDefined();
  expect(appliedLine).toBeDefined();
  expect(rejectedLine.at).toBe(AT);
  expect(rejectedLine.stateDelta).toEqual(unknownRel);
  expect(typeof rejectedLine.details).toBe("string");
  expect(rejectedLine.details.length).toBeGreaterThan(0);
  expect(appliedLine.at).toBe(AT);
  expect(appliedLine.stateDelta).toEqual(validM);
});

test("reference A10: A10-C1 offline model helpers buildGmPrompt and parseChatCompletionContent (zero network)", () => {
  expect(typeof createHttpGmAdapter).toBe("function"); // implemented, but never called in CI

  const briefing = "## Character\n- Stats: edge 3, heart 2, iron 4, shadow 1, wits 3\nBond note: Smith of Hallow";
  const prompt = buildGmPrompt(ORACLE_TAG, briefing);
  expect(typeof prompt).toBe("string");
  expect(prompt).toContain(ORACLE_TAG);
  expect(prompt).toContain(briefing);
  expect(/json/i.test(prompt)).toBe(true);
  expect(prompt).toContain("stateDeltas");
  expect(prompt).toContain("alternatives");

  const retryPrompt = buildGmPrompt(ORACLE_TAG, briefing, "Schema failed: alternatives too short");
  expect(retryPrompt).toContain("Schema failed: alternatives too short");

  expect(parseChatCompletionContent({ choices: [{ message: { content: "{\"ok\":true}" } }] })).toBe('{"ok":true}');
  expect(parseChatCompletionContent({ choices: [{ message: { content: "plain text" } }, { message: { content: "ignored" } }] })).toBe("plain text");
  for (const bad of [{}, { choices: [] }, { choices: [{ message: {} }] }, { choices: [{ message: { content: 42 } }] }, null, undefined, "raw"]) {
    expect(() => parseChatCompletionContent(bad)).toThrow();
  }
});

test("reference A10: A10-C5 full mock pipeline: payThePrice -> buildBriefing -> concretize -> applyDeltas -> save -> load", async () => {
  const initialState = campaignFixture();
  saveCampaign(root, "pipeline-camp", initialState);
  const loadedState = loadCampaign(root, "pipeline-camp");
  const stateSnapshot = JSON.stringify(loadedState);

  const price = payThePrice([33]);
  expect(price.tag).toBe(ORACLE_TAG);

  const briefing = buildBriefing({
    character: loadedState.character,
    scene: { location: "Hallow Forge", situation: "Storm", presentNpcIds: PRESENT },
    npcs: loadedState.npcs.filter((n) => PRESENT.includes(n.id)),
    relationships: loadedState.relationships,
    focusNpcIds: ["brok"],
    recentHistory: loadedState.history,
    oracleTag: price.tag,
  });
  expect(briefing).toContain(ORACLE_TAG);

  const proposal = concretePayload({
    event: "Smith of Hallow's forge roof collapses in the storm at Hallow",
    stateDeltas: [
      { kind: "momentum", delta: -2 },
      { kind: "track", trackId: "vow-1", ticks: 4 },
      { kind: "relationship", fromId: "stranger-not-in-scene", toId: "pc", delta: -2, reason: "Blamed Asha" },
    ],
  });
  const mock = new MockGmAdapter([proposal]);
  const result = await concretize(price.tag, briefing, mock);
  expect(result.usedFallback).toBe(false);

  const applied = applyDeltas(loadedState, result.consequence.stateDeltas, PRESENT, AT);
  expect(applied.applied.length).toBe(2); // momentum + track applied
  expect(applied.rejected.length).toBe(1); // unknown stranger rejected

  appendDeltaLog(root, "pipeline-camp", applied, AT);
  saveCampaign(root, "pipeline-camp", applied.next);

  const reloaded = loadCampaign(root, "pipeline-camp");
  expect(reloaded.character.momentum.current).toBe(2); // 4 - 2
  expect(reloaded.character.vows[0].ticks).toBe(16); // 12 + 4
  expect(reloaded.relationships.some((r) => r.fromId === "stranger-not-in-scene")).toBe(false);
  expect(reloaded.character).toEqual(applied.next.character);
  const sortedExpectedNpcs = [...applied.next.npcs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  expect(reloaded.npcs).toEqual(sortedExpectedNpcs);

  // Input state and concretize never mutated.
  expect(JSON.stringify(loadedState)).toBe(stateSnapshot);
  expect(fs.existsSync(path.join(root, "pipeline-camp", "log", "2026-12-29.jsonl"))).toBe(true);
});
