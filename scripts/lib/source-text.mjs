/**
 * Small, dependency-free helpers for inspecting TypeScript source text.
 *
 * Why not use the TypeScript compiler API? TypeScript 7 (the native compiler)
 * no longer exposes `ts.createSourceFile` to Node. A simple character state
 * machine is enough here, is easy to read, and behaves identically everywhere.
 *
 * `stripCommentsAndStrings` replaces every comment character and string
 * character with a space (keeping newlines intact). Because character positions
 * do not change, an index found in the stripped text points to the exact same
 * line in the original file.
 */

/**
 * @param {string} source
 * @param {boolean} [keepStrings=false] when true, string literal contents are kept (only comments blanked)
 * @returns {string} same length as `source`, with comments (and optionally strings) blanked out
 */
export function stripCommentsAndStrings(source, keepStrings = false) {
  const chars = source.split("");
  let state = "code"; // code | line-comment | block-comment | single | double | template

  for (let i = 0; i < chars.length; i++) {
    const c = chars[i];
    const next = i + 1 < chars.length ? chars[i + 1] : "";

    if (state === "line-comment") {
      if (c === "\n") {
        state = "code"; // keep the newline itself so line numbers stay aligned
      } else {
        chars[i] = " ";
      }
    } else if (state === "block-comment") {
      if (c === "*" && next === "/") {
        chars[i] = " ";
        chars[i + 1] = " ";
        i++;
        state = "code";
      } else if (c !== "\n") {
        chars[i] = " ";
      }
    } else if (state === "single" || state === "double" || state === "template") {
      const quote = state === "single" ? "'" : state === "double" ? '"' : "`";
      if (c === "\\") {
        // Escaped character (e.g. \" or \\): skip both (keep raw when keepStrings), never skip a newline position.
        if (!keepStrings) {
          chars[i] = " ";
          if (i + 1 < chars.length && chars[i + 1] !== "\n") chars[i + 1] = " ";
        }
        i++;
      } else if (c === quote) {
        if (!keepStrings) chars[i] = " ";
        state = "code";
      } else if (!keepStrings && c !== "\n") {
        chars[i] = " ";
      }
    } else {
      // state === "code"
      if (c === "/" && next === "/") {
        chars[i] = " ";
        chars[i + 1] = " ";
        i++;
        state = "line-comment";
      } else if (c === "/" && next === "*") {
        chars[i] = " ";
        chars[i + 1] = " ";
        i++;
        state = "block-comment";
      } else if (c === "'") {
        if (!keepStrings) chars[i] = " ";
        state = "single";
      } else if (c === '"') {
        if (!keepStrings) chars[i] = " ";
        state = "double";
      } else if (c === "`") {
        if (!keepStrings) chars[i] = " ";
        state = "template";
      }
    }
  }

  return chars.join("");
}

/**
 * Finds the index of the `}` matching the `{` at `openIndex` in already-stripped code.
 * Returns -1 if braces never close.
 *
 * @param {string} code
 * @param {number} openIndex
 */
export function findMatchingBrace(code, openIndex) {
  let depth = 0;
  for (let i = openIndex; i < code.length; i++) {
    if (code[i] === "{") depth++;
    if (code[i] === "}") {
      depth--;
      if (depth === 0) return i;
    }
  }
  return -1;
}

/**
 * Counts parameters inside a parameter-list string like "a: number, b = 1".
 * Empty / whitespace-only list => 0.
 *
 * @param {string} paramsText
 */
export function countParameters(paramsText) {
  const trimmed = paramsText.trim();
  if (trimmed.length === 0) return 0;
  let depth = 0;
  let count = 1;
  for (const ch of trimmed) {
    if (ch === "<" || ch === "{" || ch === "[" || ch === "(") depth++;
    if (ch === ">" || ch === "}" || ch === "]" || ch === ")") depth--;
    if (ch === "," && depth === 0) count++;
  }
  return count;
}

/**
 * Finds named function ranges in already-stripped code. Supports:
 * - `function d6() { ... }`
 * - `const d6 = () => { ... }` and `const d6 = (a) => ...;` (concise body up to `;` or newline)
 * - method shorthand `d6() { ... }` (object literal / class methods)
 *
 * @param {string} code stripped code (same length as original)
 * @returns {Array<{ name: string, paramCount: number, bodyStart: number, bodyEnd: number }>}
 */
export function findNamedFunctionRanges(code) {
  const ranges = [];
  const controlKeywords = new Set(["if", "for", "while", "switch", "catch", "function"]);

  function pushBlockRange(name, paramText, openBraceIndex) {
    const closeIndex = findMatchingBrace(code, openBraceIndex);
    if (closeIndex !== -1) {
      ranges.push({
        name,
        paramCount: countParameters(paramText),
        bodyStart: openBraceIndex + 1,
        bodyEnd: closeIndex,
      });
    }
  }

  // 1. function declarations / expressions: `function d6(...) ... {`
  const fnPattern = /\bfunction\s+([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*(?::[^{]+)?\{/g;
  let m = fnPattern.exec(code);
  while (m !== null) {
    pushBlockRange(m[1], m[2], m.index + m[0].length - 1);
    m = fnPattern.exec(code);
  }

  // 2. arrow functions assigned to a variable: `const d6 = (...) => ...`
  const arrowPattern = /\b(?:const|let|var)\s+([A-Za-z_$][\w$]*)\s*=\s*(?:\(([^)]*)\)|([A-Za-z_$][\w$]*))\s*(?::[^=]+)?=>\s*/g;
  m = arrowPattern.exec(code);
  while (m !== null) {
    const afterArrow = arrowPattern.lastIndex;
    if (code[afterArrow] === "{") {
      pushBlockRange(m[1], m[2] ?? m[3] ?? "", afterArrow);
    } else {
      // Concise body: runs to `;` or end of line, whichever comes first.
      let end = afterArrow;
      while (end < code.length && code[end] !== ";" && code[end] !== "\n") end++;
      ranges.push({
        name: m[1],
        paramCount: countParameters(m[2] ?? m[3] ?? ""),
        bodyStart: afterArrow,
        bodyEnd: end,
      });
    }
    m = arrowPattern.exec(code);
  }

  // 3. method shorthand: `d6(...) { ... }` (not preceded by `.` or keyword like `function`/`if`)
  const methodPattern = /([A-Za-z_$][\w$]*)\s*\(([^)]*)\)\s*(?::[^{]+)?\{/g;
  m = methodPattern.exec(code);
  while (m !== null) {
    const name = m[1];
    const before = code.slice(Math.max(0, m.index - 20), m.index);
    const precededByDot = /\.\s*$/.test(before);
    const precededByFunction = /\bfunction\s*$/.test(before);
    if (!controlKeywords.has(name) && !precededByDot && !precededByFunction) {
      pushBlockRange(name, m[2], m.index + m[0].length - 1);
    }
    m = methodPattern.exec(code);
  }

  return ranges;
}

/**
 * 1-based line number for a character index in the original source text.
 *
 * @param {string} originalSource
 * @param {number} index
 */
export function lineNumberAt(originalSource, index) {
  let line = 1;
  for (let i = 0; i < index && i < originalSource.length; i++) {
    if (originalSource[i] === "\n") line++;
  }
  return line;
}
