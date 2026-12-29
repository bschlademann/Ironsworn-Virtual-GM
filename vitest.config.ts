import { defineConfig } from "vitest/config";

// Default test run (`npm test` -> `vitest run`): learner-written tests only.
// Grader reference tests live in `exam-tests/` and run in CI via `vitest.exam.config.ts`.
export default defineConfig({
  test: {
    include: ["tests/**/*.test.ts"],
    exclude: ["node_modules/**", "exam-tests/**"],
    testTimeout: 15000,
  },
});
