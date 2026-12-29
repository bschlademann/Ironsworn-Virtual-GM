import fs from "node:fs";
import path from "node:path";
import { test, expect } from "vitest";

// T2 produces a learner test file (tests/tutorial-zod.test.ts), not src/ code.
// CI already runs that file and checks T2-C1..T2-C10 pass in Vitest + tsc typecheck.
// Here we independently verify it really uses Vitest + Zod APIs (not node:test or hand-rolled fakes).
const targetPath = path.resolve(process.cwd(), "tests/tutorial-zod.test.ts");

function stripComments(source: string): string {
  // Remove block comments and line comments without touching string literals.
  let out = "";
  let i = 0;
  let mode: "code" | "single" | "double" | "template" = "code";
  while (i < source.length) {
    const c = source[i];
    const next = source[i + 1];
    if (mode === "code") {
      if (c === "/" && next === "/") {
        while (i < source.length && source[i] !== "\n") i++;
        continue;
      }
      if (c === "/" && next === "*") {
        i += 2;
        while (i < source.length && !(source[i] === "*" && source[i + 1] === "/")) i++;
        i += 2;
        out += " ";
        continue;
      }
      if (c === "'") mode = "single";
      else if (c === '"') mode = "double";
      else if (c === "`") mode = "template";
      out += c;
      i++;
      continue;
    }
    if (c === "\\") {
      out += c + (source[i + 1] ?? "");
      i += 2;
      continue;
    }
    if ((mode === "single" && c === "'") || (mode === "double" && c === '"') || (mode === "template" && c === "`")) {
      mode = "code";
    }
    out += c;
    i++;
  }
  return out;
}

test("T2 reference: tutorial-zod.test.ts exists and imports zod and vitest (never node:test)", () => {
  expect(fs.existsSync(targetPath), "tests/tutorial-zod.test.ts must exist").toBe(true);
  const code = stripComments(fs.readFileSync(targetPath, "utf8"));

  const importSpecs = [...code.matchAll(/\bfrom\s*["']([^"']+)["']/g)].map((m) => m[1]);
  expect(importSpecs).toContain("zod");
  expect(importSpecs).toContain("vitest");
  expect(importSpecs.some((s) => s === "node:test" || s.endsWith("/node:test") || s === "test")).toBe(false);
});

test("T2 reference: defines DieSchema, RankSchema, TrackSchema and uses required Zod APIs", () => {
  const code = stripComments(fs.readFileSync(targetPath, "utf8"));

  expect(/\bDieSchema\b/.test(code)).toBe(true);
  expect(/\bRankSchema\b/.test(code)).toBe(true);
  expect(/\bTrackSchema\b/.test(code)).toBe(true);

  // Required Zod API usage (code tokens, outside comments).
  expect(/\.parse\s*\(/.test(code), "uses .parse()").toBe(true);
  expect(/\.safeParse\s*\(/.test(code), "uses .safeParse()").toBe(true);
  expect(/\bz\s*\.\s*enum\s*\(/.test(code), "uses z.enum()").toBe(true);
  expect(/\bz\s*\.\s*object\s*\(/.test(code), "uses z.object()").toBe(true);
  expect(/\bz\s*\.\s*infer\s*</.test(code), "uses z.infer<...>").toBe(true);
  expect(/\.nullable\s*\(/.test(code), "uses .nullable() for Bond rank null").toBe(true);
});

test("T2 reference: contains tests for every case ID T2-C1 through T2-C10", () => {
  const code = stripComments(fs.readFileSync(targetPath, "utf8"));
  for (let i = 1; i <= 10; i++) {
    const id = `T2-C${i}`;
    const regex = new RegExp(`(?<![A-Za-z0-9])${id}(?![A-Za-z0-9])`);
    expect(regex.test(code), `missing test title containing ${id}`).toBe(true);
  }
});
