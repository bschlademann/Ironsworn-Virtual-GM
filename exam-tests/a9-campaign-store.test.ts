import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { test, expect, beforeEach, afterEach } from "vitest";
import {
  isValidSlug,
  writeJsonAtomic,
  saveCampaign,
  loadCampaign,
  appendHistory,
  appendLog,
} from "../src/store/campaign-store";
import type { CampaignData } from "../src/store/campaign-store";
import type { TurnHistoryEntry } from "../src/domain/entities";
import type { Relationship } from "../src/domain/relationships";

let root = "";
let cleanupDirs: string[] = [];

beforeEach(() => {
  root = fs.mkdtempSync(path.join(os.tmpdir(), "isw-exam-a9-"));
  cleanupDirs.push(root);
});

afterEach(() => {
  for (const dir of cleanupDirs) {
    fs.rmSync(dir, { recursive: true, force: true });
  }
  cleanupDirs = [];
});

function entry(id: string, at = "2026-12-29T12:00:00.000Z"): TurnHistoryEntry {
  return { id, at, text: `Event ${id}` };
}

function sampleCampaign(): CampaignData {
  const rel: Relationship = {
    fromId: "brok",
    toId: "pc",
    kind: "debt",
    label: "Owes a blade",
    notes: "Forged in haste",
    affinity: 3,
    disposition: "friendly",
    history: [{ reason: "Forged blade", at: "2026-12-29T11:00:00.000Z", delta: 3, disposition: "friendly" }],
  };
  return {
    character: {
      id: "pc",
      name: "Asha",
      stats: { edge: 3, heart: 2, iron: 4, shadow: 1, wits: 3 },
      health: 5,
      spirit: 4,
      supply: 3,
      momentum: { current: 4, max: 10, reset: 2 },
      debilities: ["wounded"],
      vows: [{ id: "v1", text: "Unite the clans", rank: "troublesome", ticks: 12 }],
    },
    npcs: [
      {
        id: "zara",
        name: "Zara",
        ogas: { occupation: "Scout", goal: "Map passes", attitude: "Curious", stake: "Clan safety" },
        knowledge: [{ factId: "f1", summary: "Pass is blocked", state: "believes" }],
        secrets: ["Knows the shortcut"],
      },
      {
        id: "brok",
        name: "Brok",
        ogas: { occupation: "Smith", goal: "Keep forge lit", attitude: "Gruff", stake: "Forge" },
        knowledge: [],
        secrets: [],
      },
    ],
    relationships: [rel],
    history: [entry("h1"), entry("h2"), entry("h3")],
  };
}

function listFilesRecursive(dir: string): string[] {
  if (!fs.existsSync(dir)) return [];
  const out: string[] = [];
  for (const item of fs.readdirSync(dir, { withFileTypes: true })) {
    const full = path.join(dir, item.name);
    if (item.isDirectory()) out.push(...listFilesRecursive(full));
    else out.push(full);
  }
  return out;
}

test("reference A9: isValidSlug accepts simple slugs and rejects traversal, slashes, uppercase, length > 63", () => {
  expect(isValidSlug("camp-1")).toBe(true);
  expect(isValidSlug("a")).toBe(true);
  expect(isValidSlug("ironlands-2026")).toBe(true);
  expect(isValidSlug("a" + "b".repeat(62))).toBe(true); // length 63

  for (const bad of ["", "../evil", "..", "a/b", "a\\b", "-lead", "UPPER", "has space", "a".repeat(64), ".hidden"]) {
    expect(isValidSlug(bad), `expected isValidSlug(${JSON.stringify(bad)}) to be false`).toBe(false);
  }
});

test("reference A9: A9-C1 save + load round-trips full campaign, writes layout files, sorts npcs, removes stale NPC files", () => {
  const data = sampleCampaign();
  saveCampaign(root, "camp-1", data);

  const base = path.join(root, "camp-1");
  expect(fs.existsSync(path.join(base, "character.json"))).toBe(true);
  expect(fs.existsSync(path.join(base, "relationships.json"))).toBe(true);
  expect(fs.existsSync(path.join(base, "history.json"))).toBe(true);
  expect(fs.existsSync(path.join(base, "npcs", "brok.json"))).toBe(true);
  expect(fs.existsSync(path.join(base, "npcs", "zara.json"))).toBe(true);

  const loaded = loadCampaign(root, "camp-1");
  expect(loaded.character).toEqual(data.character);
  expect(loaded.relationships).toEqual(data.relationships);
  expect(loaded.history).toEqual(data.history);
  const sortedInputNpcs = [...data.npcs].sort((a, b) => (a.id < b.id ? -1 : a.id > b.id ? 1 : 0));
  expect(loaded.npcs).toEqual(sortedInputNpcs);
  expect(loaded.npcs.map((n) => n.id)).toEqual(["brok", "zara"]); // sorted by id ascending

  // Stale NPC files from an earlier save must not reappear on load.
  const second: CampaignData = { ...data, npcs: data.npcs.filter((n) => n.id !== "zara") };
  saveCampaign(root, "camp-1", second);
  expect(fs.existsSync(path.join(base, "npcs", "zara.json"))).toBe(false);
  expect(loadCampaign(root, "camp-1").npcs.map((n) => n.id)).toEqual(["brok"]);

  // No leftover .tmp files anywhere.
  const allFiles = listFilesRecursive(base);
  expect(allFiles.filter((f) => f.endsWith(".tmp"))).toEqual([]);
});

test("reference A9: slug validation blocks path traversal on every campaign function", () => {
  const data = sampleCampaign();
  const outsideDir = path.join(path.dirname(root), "escaped-campaign");
  try {
    expect(() => saveCampaign(root, "../escaped-campaign", data)).toThrow();
    expect(() => loadCampaign(root, "../escaped-campaign")).toThrow();
    expect(() => appendHistory(root, "..", entry("x"))).toThrow();
    expect(() => appendLog(root, "a/b", { type: "turn", at: "2026-12-29T00:00:00Z" })).toThrow();
    expect(fs.existsSync(outsideDir)).toBe(false);
  } finally {
    fs.rmSync(outsideDir, { recursive: true, force: true });
  }
});

test("reference A9: A9-C2 history ring buffer keeps newest 20 via appendHistory (even before save) and saveCampaign", () => {
  // appendHistory works before saveCampaign exists.
  for (let i = 1; i <= 30; i++) {
    appendHistory(root, "fresh-ring", entry(`e${i}`));
  }
  const ringFile = path.join(root, "fresh-ring", "history.json");
  const stored: TurnHistoryEntry[] = JSON.parse(fs.readFileSync(ringFile, "utf8"));
  expect(stored.length).toBe(20);
  expect(stored[0].id).toBe("e11");
  expect(stored[19].id).toBe("e30");

  // saveCampaign slices data.history to last 20 without mutating input.
  const data = sampleCampaign();
  data.history = Array.from({ length: 30 }, (_, i) => entry(`s${i + 1}`));
  saveCampaign(root, "save-ring", data);
  const fromSave = JSON.parse(fs.readFileSync(path.join(root, "save-ring", "history.json"), "utf8"));
  expect(fromSave.length).toBe(20);
  expect(fromSave[0].id).toBe("s11");
  expect(fromSave[19].id).toBe("s30");
  expect(data.history.length).toBe(30);
  expect(loadCampaign(root, "save-ring").history.length).toBe(20);
});

test("reference A9: A9-C3 writeJsonAtomic writes via .tmp in same dir, runs beforeRename before rename, cleans .tmp on failure", () => {
  const nestedFile = path.join(root, "deep", "nested", "state.json");
  writeJsonAtomic(nestedFile, { version: 1 });
  expect(JSON.parse(fs.readFileSync(nestedFile, "utf8"))).toEqual({ version: 1 });
  expect(fs.readFileSync(nestedFile, "utf8")).toBe(JSON.stringify({ version: 1 }, null, 2) + "\n");

  let observedDuringHook: { tmpPath: string; targetTextAtHookTime: string } | null = null;
  writeJsonAtomic(nestedFile, { version: 2 }, (tmpPath: string) => {
    observedDuringHook = {
      tmpPath,
      targetTextAtHookTime: fs.readFileSync(nestedFile, "utf8"),
    };
    expect(tmpPath.endsWith(".tmp")).toBe(true);
    expect(fs.existsSync(tmpPath)).toBe(true); // tmp file already written when hook runs
    // Target has NOT been overwritten yet.
    expect(JSON.parse(fs.readFileSync(nestedFile, "utf8"))).toEqual({ version: 1 });
  });
  expect(observedDuringHook).not.toBeNull();
  expect(observedDuringHook!.tmpPath).toBe(nestedFile + ".tmp");
  expect(JSON.parse(fs.readFileSync(nestedFile, "utf8"))).toEqual({ version: 2 });
  expect(fs.existsSync(nestedFile + ".tmp")).toBe(false);

  // Simulated crash/corruption inside beforeRename: old target intact, .tmp removed, error rethrown.
  expect(() =>
    writeJsonAtomic(nestedFile, { version: 3 }, (tmp) => {
      fs.writeFileSync(tmp, "{ broken json");
      throw new Error("simulated crash");
    })
  ).toThrow(/simulated crash/);

  expect(JSON.parse(fs.readFileSync(nestedFile, "utf8"))).toEqual({ version: 2 });
  expect(fs.existsSync(nestedFile + ".tmp")).toBe(false);
  expect(listFilesRecursive(path.dirname(nestedFile)).filter((f) => f.endsWith(".tmp"))).toEqual([]);
});

test("reference A9: loadCampaign validates parsed JSON with Zod and throws on corrupted files", () => {
  const data = sampleCampaign();
  saveCampaign(root, "camp-corrupt", data);
  const charPath = path.join(root, "camp-corrupt", "character.json");

  fs.writeFileSync(charPath, "{ not valid json", "utf8");
  expect(() => loadCampaign(root, "camp-corrupt")).toThrow();

  fs.writeFileSync(charPath, JSON.stringify({ ...data.character, health: 99 }), "utf8");
  expect(() => loadCampaign(root, "camp-corrupt")).toThrow();

  saveCampaign(root, "camp-corrupt", data);
  const npcPath = path.join(root, "camp-corrupt", "npcs", "brok.json");
  fs.writeFileSync(npcPath, JSON.stringify({ id: "brok" }), "utf8"); // missing required NPC fields
  expect(() => loadCampaign(root, "camp-corrupt")).toThrow();
});

test("reference A9: A9-C4 appendLog writes one compact JSON line per entry, split by YYYY-MM-DD UTC date", () => {
  const prevTz = process.env.TZ;
  try {
    // Force UTC+14 so local-date implementations would file this under 2026-12-30.
    process.env.TZ = "Pacific/Kiritimati";

    const e1 = { type: "turn", at: "2026-12-29T23:30:00.000Z", action: "Face Danger", oracleTag: "The current situation worsens" };
    const e2 = {
      type: "delta-applied",
      at: "2026-12-29T12:00:00.000Z",
      stateDelta: { kind: "momentum", delta: -2 },
      details: "ok",
    };
    const e3 = { type: "turn", at: "2026-12-30T00:05:00.000Z", action: "Sojourn" };

    const p1 = appendLog(root, "log-camp", e1);
    const p2 = appendLog(root, "log-camp", e2);
    const p3 = appendLog(root, "log-camp", e3);

    expect(path.basename(p1)).toBe("2026-12-29.jsonl");
    expect(path.basename(p2)).toBe("2026-12-29.jsonl");
    expect(path.basename(p3)).toBe("2026-12-30.jsonl");
    expect(p1).toBe(p2);
    expect(fs.existsSync(p1)).toBe(true);
    expect(fs.existsSync(p3)).toBe(true);

    const day1Lines = fs.readFileSync(p1, "utf8").split("\n").filter((l) => l.length > 0);
    const day2Lines = fs.readFileSync(p3, "utf8").split("\n").filter((l) => l.length > 0);

    expect(day1Lines.length).toBe(2);
    expect(day2Lines.length).toBe(1);
    expect(JSON.parse(day1Lines[0])).toEqual(e1);
    expect(JSON.parse(day1Lines[1])).toEqual(e2);
    expect(JSON.parse(day2Lines[0])).toEqual(e3);

    // Compact single-line JSON: no embedded newlines beyond line separators, trailing newline present.
    const raw1 = fs.readFileSync(p1, "utf8");
    expect(raw1.endsWith("\n")).toBe(true);
    expect(raw1).toBe(JSON.stringify(e1) + "\n" + JSON.stringify(e2) + "\n");
  } finally {
    if (prevTz === undefined) delete process.env.TZ;
    else process.env.TZ = prevTz;
  }
});
