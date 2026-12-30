import test from "node:test";
import assert from "node:assert/strict";

import {
  stripCommentsAndStrings,
  findMatchingBrace,
  countParameters,
  findNamedFunctionRanges,
  lineNumberAt,
} from "../lib/source-text.mjs";

test("stripCommentsAndStrings blanks comments and strings while preserving length and line numbers", () => {
  const source = [
    "// Math.random() in a line comment",
    "/* block",
    "   Math.random() */",
    'const a = "Math.random()";',
    "const b = 'it\\'s fine';",
    "const t = `template Math.random() with \\` tick`;",
    "const real = Math.random();",
  ].join("\n");

  const stripped = stripCommentsAndStrings(source);
  assert.equal(stripped.length, source.length);

  const matches = [...stripped.matchAll(/Math\s*\.\s*random/g)];
  assert.equal(matches.length, 1, "only the real code call remains");
  assert.equal(lineNumberAt(source, matches[0].index), 7);
  assert.ok(stripped.includes("\n"), "newlines kept");
  assert.ok(!stripped.includes("template"));
  assert.ok(!stripped.includes("line comment"));
});

test("findMatchingBrace matches nested braces", () => {
  const code = "{ outer { inner } end }";
  assert.equal(findMatchingBrace(code, 0), code.length - 1);
  const innerOpen = code.indexOf("{", 1);
  assert.equal(findMatchingBrace(code, innerOpen), code.indexOf("}") - 0 === 19 ? code.indexOf("}") : code.indexOf("}"));
  assert.equal(findMatchingBrace("{ unclosed", 0), -1);
});

test("countParameters handles empty, typed, default, and destructured parameters", () => {
  assert.equal(countParameters(""), 0);
  assert.equal(countParameters("   "), 0);
  assert.equal(countParameters("sides: number, roll: number"), 2);
  assert.equal(countParameters("input: { progressScore: number, challengeDice: number[] }"), 1);
  assert.equal(countParameters("debilityCount = 0"), 1);
});

test("findNamedFunctionRanges finds function declarations and arrow consts with bodies", () => {
  const code = stripCommentsAndStrings(`
    export function d6() { return Math.floor(Math.random() * 6) + 1; }
    export function d100FromRands(a: number, b: number): number { return 1; }
    export const d10 = () => { return Math.floor(Math.random() * 10) + 1; };
  `);
  const ranges = findNamedFunctionRanges(code);
  const names = ranges.map((r) => r.name);
  assert.ok(names.includes("d6"));
  assert.ok(names.includes("d100FromRands"));
  assert.ok(names.includes("d10"));
  const d6 = ranges.find((r) => r.name === "d6");
  assert.equal(d6.paramCount, 0);
  assert.equal(d100Param(ranges), 2);
});

function d100Param(ranges) {
  return ranges.find((r) => r.name === "d100FromRands").paramCount;
}

test("findNamedFunctionRanges handles concise arrows, single-param arrows, and object methods", () => {
  const code = stripCommentsAndStrings(`
    export const d6 = () => Math.floor(Math.random() * 6) + 1;
    export const d10 = (bonus) => { return Math.floor(Math.random() * 10) + 1 + bonus; };
    const obj = { d100() { return Math.random(); } };
    if (x) { doSomething(); }
  `);
  const ranges = findNamedFunctionRanges(code);
  const d6 = ranges.find((r) => r.name === "d6");
  assert.ok(d6, "concise arrow d6 found");
  assert.ok(code.slice(d6.bodyStart, d6.bodyEnd).includes("Math.random()"));

  const d10 = ranges.find((r) => r.name === "d10");
  assert.equal(d10.paramCount, 1);

  assert.ok(ranges.some((r) => r.name === "d100"), "method shorthand d100 found");
  assert.ok(!ranges.some((r) => r.name === "if"), "control keyword 'if' is not treated as a function name");
});

test("stripCommentsAndStrings with keepStrings=true preserves import paths while stripping comments", () => {
  const source = '// import fs from "node:fs"\nimport { readFileSync } from "node:fs";\n';
  const kept = stripCommentsAndStrings(source, true);
  assert.ok(kept.includes('"node:fs"'));
  assert.ok(!kept.includes("// import"));
  assert.equal(kept.length, source.length);
});
