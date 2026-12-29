import { test, expect } from "vitest";
import {
  StatsSchema,
  MomentumSchema,
  VowSchema,
  CharacterSchema,
  KnowledgeEntrySchema,
  NpcSchema,
  SceneSchema,
  TurnHistoryEntrySchema,
} from "../src/domain/entities";
import {
  RelationshipKindSchema,
  DispositionSchema,
  RelationshipHistoryEntrySchema,
  RelationshipSchema,
  relationshipKey,
  upsertRelationship,
  replaceStaleLabel,
} from "../src/domain/relationships";
import type { RelationshipChange, RelationshipState } from "../src/domain/relationships";
import { deepFreeze } from "./helpers";

test("reference A7: entity schemas validate shapes, integer bounds, rank and knowledge enums", () => {
  const stats = { edge: 3, heart: 2, iron: 4, shadow: 1, wits: 3 };
  expect(StatsSchema.safeParse(stats).success).toBe(true);
  expect(StatsSchema.safeParse({ ...stats, edge: 2.5 }).success).toBe(false);

  expect(MomentumSchema.safeParse({ current: 2, max: 10, reset: 2 }).success).toBe(true);

  const vow = { id: "vow-1", text: "Unite the clans", rank: "formidable", ticks: 12 };
  expect(VowSchema.safeParse(vow).success).toBe(true);
  expect(VowSchema.safeParse({ ...vow, ticks: 41 }).success).toBe(false);
  expect(VowSchema.safeParse({ ...vow, ticks: -1 }).success).toBe(false);
  expect(VowSchema.safeParse({ ...vow, rank: "legendary" }).success).toBe(false);

  const character = {
    id: "pc",
    name: "Asha",
    stats,
    health: 5,
    spirit: 4,
    supply: 3,
    momentum: { current: 2, max: 10, reset: 2 },
    debilities: [],
    vows: [vow],
  };
  expect(CharacterSchema.safeParse(character).success).toBe(true);
  expect(CharacterSchema.safeParse({ ...character, health: 6 }).success).toBe(false);
  expect(CharacterSchema.safeParse({ ...character, spirit: -1 }).success).toBe(false);

  for (const state of ["knows", "believes", "suspects", "unaware"]) {
    expect(KnowledgeEntrySchema.safeParse({ factId: "f1", summary: "s", state }).success).toBe(true);
  }
  expect(KnowledgeEntrySchema.safeParse({ factId: "f1", summary: "s", state: "heard" }).success).toBe(false);

  const npc = {
    id: "brok",
    name: "Brok",
    ogas: { occupation: "Smith", goal: "Protect forge", attitude: "Wary", stake: "Livelihood" },
    knowledge: [{ factId: "f1", summary: "s", state: "knows" }],
    secrets: ["hidden"],
  };
  expect(NpcSchema.safeParse(npc).success).toBe(true);
  expect(SceneSchema.safeParse({ location: "Hallow", situation: "Rain", presentNpcIds: ["brok"] }).success).toBe(true);
  expect(SceneSchema.safeParse({ location: "", situation: "Rain", presentNpcIds: [] }).success).toBe(false);
  expect(TurnHistoryEntrySchema.safeParse({ id: "t1", at: "2026-12-29T00:00:00Z", text: "met" }).success).toBe(true);
});

test("reference A7: relationship schemas enforce kinds, dispositions, and affinity -10..10", () => {
  for (const kind of ["kinship", "employment", "debt", "rivalry", "romance", "other"]) {
    expect(RelationshipKindSchema.safeParse(kind).success).toBe(true);
  }
  expect(RelationshipKindSchema.safeParse("soulmate").success).toBe(false);

  for (const disposition of ["friendly", "indifferent", "hostile"]) {
    expect(DispositionSchema.safeParse(disposition).success).toBe(true);
  }
  expect(DispositionSchema.safeParse("meh").success).toBe(false);

  const edge = {
    fromId: "brok",
    toId: "pc",
    kind: "rivalry",
    label: "Competitor",
    notes: "",
    affinity: 0,
    disposition: "indifferent",
    history: [],
  };
  expect(RelationshipSchema.safeParse(edge).success).toBe(true);
  expect(RelationshipSchema.safeParse({ ...edge, affinity: 10 }).success).toBe(true);
  expect(RelationshipSchema.safeParse({ ...edge, affinity: -10 }).success).toBe(true);
  expect(RelationshipSchema.safeParse({ ...edge, affinity: 11 }).success).toBe(false);
  expect(RelationshipSchema.safeParse({ ...edge, affinity: -11 }).success).toBe(false);
  expect(RelationshipSchema.safeParse({ ...edge, kind: "soulmate" }).success).toBe(false);
  expect(RelationshipSchema.safeParse({ ...edge, disposition: "meh" }).success).toBe(false);

  expect(
    RelationshipHistoryEntrySchema.safeParse({
      reason: "Met",
      at: "2026-12-29T00:00:00Z",
      previousLabel: "Stranger",
    }).success
  ).toBe(true);
});

function baseChange(overrides: Partial<RelationshipChange> = {}): RelationshipChange {
  return {
    fromId: "brok",
    toId: "pc",
    kind: "rivalry",
    reason: "First meeting",
    at: "2026-12-29T10:00:00.000Z",
    ...overrides,
  };
}

test("reference A7: relationshipKey is directed and upsertRelationship separates brok->pc from pc->brok", () => {
  expect(relationshipKey("brok", "pc")).toBe("brok->pc");
  expect(relationshipKey("pc", "brok")).toBe("pc->brok");
  expect(relationshipKey("brok", "pc")).not.toBe(relationshipKey("pc", "brok"));

  const s1 = upsertRelationship({}, baseChange({ fromId: "brok", toId: "pc", affinityDelta: 3 }));
  const s2 = upsertRelationship(s1, baseChange({ fromId: "pc", toId: "brok", kind: "employment", affinityDelta: -2 }));
  expect(Object.keys(s2).sort()).toEqual(["brok->pc", "pc->brok"]);
  expect(s2["brok->pc"].affinity).toBe(3);
  expect(s2["brok->pc"].kind).toBe("rivalry");
  expect(s2["pc->brok"].affinity).toBe(-2);
  expect(s2["pc->brok"].kind).toBe("employment");
});

test("reference A7: upsertRelationship defaults, clamping, history accumulation, and immutability", () => {
  const c1 = baseChange({ affinityDelta: -11, label: "believes the PC is a town guard" });
  const s1 = upsertRelationship({}, c1);
  const key = relationshipKey("brok", "pc");
  const e1 = s1[key];
  expect(e1).toBeDefined();
  expect(e1.affinity).toBe(-10);
  expect(e1.disposition).toBe("indifferent");
  expect(e1.label).toBe("believes the PC is a town guard");
  expect(e1.notes).toBe("");
  expect(e1.history.length).toBe(1);
  expect(e1.history[0]).toMatchObject({ reason: c1.reason, at: c1.at, delta: -11, disposition: "indifferent" });

  // Clamp positive delta too.
  expect(upsertRelationship({}, baseChange({ affinityDelta: 11 }))[key].affinity).toBe(10);

  // Existing edge: omitted disposition preserved; affinity accumulates from existing and clamps.
  const friendly = upsertRelationship(s1, baseChange({ disposition: "friendly", affinityDelta: 5, reason: "Helped", at: "2026-12-29T11:00:00Z" }));
  expect(friendly[key].disposition).toBe("friendly");
  expect(friendly[key].affinity).toBe(-5); // -10 + 5
  expect(friendly[key].history.length).toBe(2);
  expect(friendly[key].history[0]).toEqual(e1.history[0]);

  const cooler = upsertRelationship(friendly, baseChange({ affinityDelta: -2, reason: "cooler", at: "2026-12-29T12:00:00Z" }));
  expect(cooler[key].disposition).toBe("friendly"); // unchanged when omitted!
  expect(cooler[key].affinity).toBe(-7);
  expect(cooler[key].label).toBe("believes the PC is a town guard"); // unchanged when label omitted
  expect(cooler[key].history.length).toBe(3);

  // Immutability under deep freeze.
  const frozen = deepFreeze(cooler);
  const beforeJson = JSON.stringify(frozen);
  const next = upsertRelationship(frozen, baseChange({ affinityDelta: 20, reason: "Huge favor", at: "2026-12-29T13:00:00Z" }));
  expect(JSON.stringify(frozen)).toBe(beforeJson);
  expect(next).not.toBe(frozen);
  expect(next[key]).not.toBe(frozen[key]);
  expect(next[key].history).not.toBe(frozen[key].history);
  expect(next[key].affinity).toBe(10); // -7 + 20 = 13 clamped to 10
  expect(next[key].history.length).toBe(4);
});

test("reference A7: unknown kind/disposition throw in upsertRelationship instead of entering state", () => {
  const badKind = { ...baseChange(), kind: "soulmate" } as unknown as RelationshipChange;
  expect(() => upsertRelationship({}, badKind)).toThrow();

  const badDisp = { ...baseChange(), disposition: "meh" } as unknown as RelationshipChange;
  expect(() => upsertRelationship({}, badDisp)).toThrow();
});

test("reference A7: replaceStaleLabel moves old label into history only and never mutates state", () => {
  const key = relationshipKey("brok", "pc");
  const initial = upsertRelationship(
    {},
    baseChange({ label: "believes the PC is a town guard", disposition: "indifferent", notes: "met at gate" })
  );
  const frozen = deepFreeze(initial);
  const replaced = replaceStaleLabel(
    frozen,
    "brok",
    "pc",
    "knows the PC is Asha the scout",
    "Saw her seal",
    "2026-12-30T09:00:00Z"
  );

  const edge = replaced[key];
  expect(edge.label).toBe("knows the PC is Asha the scout");
  expect(edge.notes).toBe("met at gate");
  expect(edge.disposition).toBe("indifferent");
  expect(edge.affinity).toBe(initial[key].affinity);

  // Old label gone from every current (non-history) field, present in history.
  expect(JSON.stringify({ ...edge, history: [] })).not.toContain("believes the PC is a town guard");
  expect(JSON.stringify(edge.history)).toContain("believes the PC is a town guard");

  expect(edge.history.length).toBe(initial[key].history.length + 1);
  expect(edge.history[0]).toEqual(initial[key].history[0]);
  const last = edge.history[edge.history.length - 1];
  expect(last).toMatchObject({
    reason: "Saw her seal",
    at: "2026-12-30T09:00:00Z",
    previousLabel: "believes the PC is a town guard",
    disposition: "indifferent",
  });

  // Original untouched.
  expect(initial[key].label).toBe("believes the PC is a town guard");
  expect(initial[key].history.length).toBe(1);

  // Unknown edge -> state unchanged.
  const missing = replaceStaleLabel(initial as RelationshipState, "nobody", "pc", "x", "r", "2026-12-30T10:00:00Z");
  expect(missing).toEqual(initial);
});
