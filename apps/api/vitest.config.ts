import { configDefaults, defineConfig } from "vitest/config";

// These suites build fresh in-memory Firestore fixtures for each test.
const reusableFiles = [
  "tests/habit-repository.test.ts",
  "tests/milestone-repository.test.ts",
  "tests/planner-repository.test.ts",
  "tests/tag-lookup.test.ts",
  "tests/tag-repository.test.ts",
];

export default defineConfig({
  test: {
    pool: "forks",
    projects: [
      {
        test: {
          name: "isolated",
          exclude: [...configDefaults.exclude, ...reusableFiles],
        },
      },
      {
        test: {
          name: "reused",
          include: reusableFiles,
          isolate: false,
        },
      },
    ],
  },
});
