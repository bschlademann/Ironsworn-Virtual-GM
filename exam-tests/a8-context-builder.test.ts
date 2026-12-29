import { test, expect } from "vitest";
import { buildBriefing } from "../src/context/builder";
import type { ContextInput } from "../src/context/builder";
import type { Character, Npc, Scene, TurnHistoryEntry } from "../src/domain/entities";
import type { Relationship } from "../src/domain/relationships";
import { deepFreeze } from "./helpers";

const CHARACTER: Character = {
  id: "pc",
  name: "Asha",
  stats: { edge: 3, heart: 2, iron: 4, shadow: 1, wits: 3 },
  health: 5,
  spirit: 4,
  supply: 3,
  momentum: { current: 4, max: 10, reset: 2 },
  debilities: ["wounded"],
  vows: [
    { id: "vow-1", text: "Unite the Ironlands clans", rank: "epic", ticks: 16 },
    { id: "vow-2", text: "Find the lost bell", rank: "dangerous", ticks: 8 },
  ],
};

function makeNpc(id: string, name: string, present = true): Npc & { _present?: boolean } {
  void present;
  return {
    id,
    name,
    ogas: {
      occupation: `OCC-${id}-blacksmith`,
      goal: `GOAL-${id}-unique-goal`,
      attitude: `ATT-${id}-unique-attitude`,
      stake: `STAKE-${id}-unique-stake`,
    },
    knowledge: [
      { factId: `fact-known-${id}`, summary: `SUMMARY-KNOWN-${id}-safe`, state: "knows" },
      { factId: `fact-suspect-${id}`, summary: `SUMMARY-SUSPECT-${id}-safe`, state: "suspects" },
      { factId: `fact-unaware-${id}`, summary: `SUMMARY-UNAWARE-${id}-forbidden`, state: "unaware" },
    ],
    secrets: [`SECRET-${id}-forbidden-token`],
  };
}

function edge(fromId: string, toId: string, label: string, notes = "PRIVATE-NOTES-MARKER"): Relationship {
  return {
    fromId,
    toId,
    kind: "rivalry",
    label,
    notes,
    affinity: -4,
    disposition: "hostile",
    history: [{ reason: "init", at: "2026-12-29T00:00:00Z" }],
  };
}

function makeFixture(overrides: Partial<ContextInput> = {}): ContextInput {
  const npcs = [
    makeNpc("brok", "Brok Ironhand"),
    makeNpc("cora", "Cora Reed"),
    makeNpc("dane", "Dane Holt"),
    makeNpc("elsa", "Elsa Venn"),
    makeNpc("finn", "Finn Marr"),
    makeNpc("ghost", "Ghost Absent NPC"), // loaded record, NOT present in scene
  ];
  const scene: Scene = {
    location: "Hallow Forge Square",
    situation: "Rain lashes the anvils",
    presentNpcIds: ["brok", "cora", "dane", "elsa", "finn"],
  };
  const relationships: Relationship[] = [
    edge("brok", "pc", "EDGE-BROK-PC-LABEL"),
    edge("brok", "cora", "EDGE-BROK-CORA-LABEL"),
    edge("brok", "ghost", "EDGE-BROK-TO-ABSENT-LABEL"),
    edge("brok", "brok", "EDGE-BROK-SELF-LABEL"),
    edge("cora", "brok", "EDGE-CORA-TO-BROK-LABEL"),
    edge("cora", "pc", "EDGE-CORA-TO-PC-LABEL"),
    edge("ghost", "pc", "EDGE-GHOST-TO-PC-LABEL"),
  ];
  const history: TurnHistoryEntry[] = Array.from({ length: 12 }, (_, i) => ({
    id: `h-${i}`,
    at: `2026-12-29T12:${String(i).padStart(2, "0")}:00Z`,
    text: `HIST-${i}-content`,
  }));
  return {
    character: CHARACTER,
    scene,
    npcs,
    relationships,
    focusNpcIds: ["brok"],
    recentHistory: history,
    ...overrides,
  };
}

function sectionBlock(text: string, header: string): string {
  const start = text.indexOf(header);
  expect(start, `section header ${header} present`).toBeGreaterThanOrEqual(0);
  const rest = text.slice(start + header.length);
  const nextH2 = rest.search(/\n## /);
  const nextH3 = rest.search(/\n### /);
  const candidates = [nextH2, nextH3].filter((n) => n >= 0);
  const end = candidates.length > 0 ? Math.min(...candidates) : rest.length;
  return rest.slice(0, end);
}

function fullCardBlock(text: string, npcId: string): string {
  return sectionBlock(text, `### Full: ${npcId}`);
}

test("reference A8: five section headers appear once each in the exact required order", () => {
  const briefing = buildBriefing(deepFreeze(makeFixture()) as ContextInput);
  const headers = [
    "## Character",
    "## Scene",
    "## Focused NPCs",
    "## Present NPCs (stubs)",
    "## Recent History",
  ];
  let lastIndex = -1;
  for (const h of headers) {
    const first = briefing.indexOf(h);
    expect(first, `${h} missing`).toBeGreaterThan(lastIndex);
    expect(briefing.lastIndexOf(h), `${h} appears more than once`).toBe(first);
    lastIndex = first;
  }
});

test("reference A8: Character, Scene and Oracle tag lines render the pinned Tier 0 format", () => {
  const withTag = buildBriefing(makeFixture({ oracleTag: "The current situation worsens" }));
  expect(withTag).toContain("- Stats: edge 3, heart 2, iron 4, shadow 1, wits 3");
  expect(withTag).toContain("- Tracks: health 5, spirit 4, supply 3, momentum 4/10 (reset 2)");
  expect(withTag).toContain("- Debilities: wounded");
  expect(withTag).toContain("- Vow [vow-1] (epic): Unite the Ironlands clans — 16 ticks");
  expect(withTag).toContain("- Vow [vow-2] (dangerous): Find the lost bell — 8 ticks");
  expect(withTag).toContain("- Location: Hallow Forge Square");
  expect(withTag).toContain("- Situation: Rain lashes the anvils");
  expect(withTag).toContain("- Oracle tag: The current situation worsens");

  const noTag = buildBriefing(makeFixture({ oracleTag: undefined }));
  expect(noTag).not.toContain("Oracle tag:");
  const noDebilities = buildBriefing(makeFixture({ character: { ...CHARACTER, debilities: [] } }));
  expect(noDebilities).toContain("- Debilities: none");
});

test("reference A8: A8-C1 focus NPC gets full OGAS + knowledge + allowed edges, other 4 present NPCs only stubs", () => {
  const input = makeFixture({ focusNpcIds: ["brok"], oracleTag: "The current situation worsens" });
  const briefing = buildBriefing(deepFreeze(input) as ContextInput);

  const brokCard = fullCardBlock(briefing, "brok");
  expect(brokCard).toContain("- Name: Brok Ironhand");
  expect(brokCard).toContain("- Occupation: OCC-brok-blacksmith");
  expect(brokCard).toContain("- Goal: GOAL-brok-unique-goal");
  expect(brokCard).toContain("- Attitude: ATT-brok-unique-attitude");
  expect(brokCard).toContain("- Stake: STAKE-brok-unique-stake");

  expect(brokCard).toContain("SUMMARY-KNOWN-brok-safe");
  expect(brokCard).toContain("SUMMARY-SUSPECT-brok-safe");
  expect(brokCard).not.toContain("SUMMARY-UNAWARE-brok-forbidden");

  // Allowed edges: brok -> pc (PC) and brok -> cora (present NPC).
  expect(brokCard).toContain("- Edge brok -> pc (rivalry, hostile, affinity -4): EDGE-BROK-PC-LABEL");
  expect(brokCard).toContain("EDGE-BROK-CORA-LABEL");

  // Forbidden edges: absent target, self-edge, and non-focused cora's outgoing edges.
  expect(briefing).not.toContain("EDGE-BROK-TO-ABSENT-LABEL");
  expect(briefing).not.toContain("EDGE-BROK-SELF-LABEL");
  expect(briefing).not.toContain("EDGE-CORA-TO-BROK-LABEL");
  expect(briefing).not.toContain("EDGE-CORA-TO-PC-LABEL");
  expect(briefing).not.toContain("EDGE-GHOST-TO-PC-LABEL");

  // Never print edge.notes.
  expect(briefing).not.toContain("PRIVATE-NOTES-MARKER");

  // The other 4 present NPCs get exact stubs and none of their full-card fields.
  const stubsSection = sectionBlock(briefing, "## Present NPCs (stubs)");
  const expectedStubs = [
    "- Cora Reed: OCC-cora-blacksmith",
    "- Dane Holt: OCC-dane-blacksmith",
    "- Elsa Venn: OCC-elsa-blacksmith",
    "- Finn Marr: OCC-finn-blacksmith",
  ];
  const nonEmptyStubLines = stubsSection.split("\n").map((l) => l.trim()).filter((l) => l.length > 0);
  expect(nonEmptyStubLines.sort()).toEqual([...expectedStubs].sort());
  for (const otherId of ["cora", "dane", "elsa", "finn"]) {
    expect(briefing).not.toContain(`### Full: ${otherId}`);
    expect(briefing).not.toContain(`GOAL-${otherId}-unique-goal`);
    expect(briefing).not.toContain(`ATT-${otherId}-unique-attitude`);
    expect(briefing).not.toContain(`STAKE-${otherId}-unique-stake`);
  }

  // Absent NPC gets neither a full card (even if in focusNpcIds) nor a stub.
  const withGhostFocus = buildBriefing(makeFixture({ focusNpcIds: ["brok", "ghost"] }));
  expect(withGhostFocus).not.toContain("### Full: ghost");
  expect(withGhostFocus).not.toContain("Ghost Absent NPC");
  expect(withGhostFocus).not.toContain("OCC-ghost-blacksmith");
});

test("reference A8: A8-C2 secrets from every NPC (focused or not) never leak", () => {
  const briefing = buildBriefing(makeFixture({ focusNpcIds: ["brok", "cora"] }));
  for (const id of ["brok", "cora", "dane", "elsa", "finn", "ghost"]) {
    expect(briefing).not.toContain(`SECRET-${id}-forbidden-token`);
  }
});

test("reference A8: A8-C4 recent history keeps only last 6 entries, each truncated to <= 500 chars", () => {
  const briefing = buildBriefing(makeFixture());
  for (let i = 0; i <= 5; i++) {
    expect(briefing).not.toContain(`HIST-${i}-content`);
  }
  for (let i = 6; i <= 11; i++) {
    expect(briefing).toContain(`HIST-${i}-content`);
  }
  // Last 6 appear in order.
  expect(briefing.indexOf("HIST-6-content")).toBeLessThan(briefing.indexOf("HIST-7-content"));
  expect(briefing.indexOf("HIST-10-content")).toBeLessThan(briefing.indexOf("HIST-11-content"));

  const longText = "A".repeat(600) + "TAIL-SHOULD-NOT-APPEAR";
  const longBriefing = buildBriefing(
    makeFixture({
      recentHistory: [
        { id: "old", at: "2026-12-29T10:00:00Z", text: "SHORT-FIRST" },
        { id: "long", at: "2026-12-29T11:00:00Z", text: longText },
      ],
    })
  );
  expect(longBriefing).toContain("SHORT-FIRST");
  expect(longBriefing).toContain("A".repeat(500));
  expect(longBriefing).not.toContain("A".repeat(501));
  expect(longBriefing).not.toContain("TAIL-SHOULD-NOT-APPEAR");
});

test("reference A8: A8-C5 empty focusNpcIds produces zero full cards and stubs for all 5 present NPCs", () => {
  const briefing = buildBriefing(makeFixture({ focusNpcIds: [] }));
  expect(briefing).not.toContain("### Full:");
  const section3 = sectionBlock(briefing, "## Focused NPCs");
  expect(section3.trim()).toBe("");

  for (const [name, occ] of [
    ["Brok Ironhand", "OCC-brok-blacksmith"],
    ["Cora Reed", "OCC-cora-blacksmith"],
    ["Dane Holt", "OCC-dane-blacksmith"],
    ["Elsa Venn", "OCC-elsa-blacksmith"],
    ["Finn Marr", "OCC-finn-blacksmith"],
  ]) {
    expect(briefing).toContain(`- ${name}: ${occ}`);
  }
  expect(sectionBlock(briefing, "## Present NPCs (stubs)")).toContain("- Brok Ironhand: OCC-brok-blacksmith");

  // Pure: same input gives identical output twice.
  const input = makeFixture();
  expect(buildBriefing(input)).toBe(buildBriefing(input));
});
