import { defineConfig } from "vitest/config";

export default defineConfig({
  // tsconfig memakai "jsx": "preserve" untuk Next; tes komponen butuh JSX diubah ke runtime otomatis React.
  oxc: { jsx: { runtime: "automatic" } },
  test: {
    include: ["tests/**/*.test.ts"],
    environment: "node",
  },
});
