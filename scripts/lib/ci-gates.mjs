/**
 * Pure helpers mapping CI gate outcomes to issue checklist keys.
 */

/**
 * `updateCiChecklist` expects keys WITHOUT the `ci:` prefix.
 * Checklist items in issues use:
 *   <!-- ci:typecheck -->, <!-- ci:unit-tests -->, <!-- ci:exam-tests -->,
 *   <!-- ci:static -->, <!-- ci:case:T2-C1 -->
 *
 * @param {{
 *   typecheck: boolean,
 *   unitTests: boolean,
 *   examTests: boolean,
 *   staticCheck: boolean,
 *   caseResults?: Record<string, boolean>
 * }} input
 * @returns {Record<string, boolean>}
 */
export function buildCiResultsByKey(input) {
  const results = {
    typecheck: input.typecheck === true,
    "unit-tests": input.unitTests === true,
    "exam-tests": input.examTests === true,
    static: input.staticCheck === true,
  };

  for (const [caseId, passed] of Object.entries(input.caseResults ?? {})) {
    results[`case:${caseId}`] = passed === true;
  }
  return results;
}
