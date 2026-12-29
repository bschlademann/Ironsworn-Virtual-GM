// Shared helpers for grader reference tests (never run as a test file itself).

/**
 * Recursively freezes an object/array so any mutation attempt throws a TypeError
 * in ES module strict mode. Used to prove functions never mutate their inputs.
 */
export function deepFreeze<T>(value: T): T {
  if (value !== null && typeof value === "object" && !Object.isFrozen(value)) {
    for (const key of Reflect.ownKeys(value)) {
      const child = (value as Record<PropertyKey, unknown>)[key];
      deepFreeze(child);
    }
    Object.freeze(value);
  }
  return value;
}
