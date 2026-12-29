import { defineConfig } from "vitest/config";

// Grader reference tests (`exam-tests/`). Run explicitly via:
//   npx vitest run --config vitest.exam.config.ts <selected exam-test files>
export default defineConfig({
  test: {
    include: ["exam-tests/**/*.test.ts"],
    exclude: ["node_modules/**", "tests/**"],
    testTimeout: 15000,
  },
});
