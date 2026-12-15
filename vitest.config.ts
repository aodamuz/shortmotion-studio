import path from "node:path";
import { defineConfig } from "vitest/config";

export default defineConfig({
  resolve: {
    alias: {
      "@": path.resolve(import.meta.dirname, "src"),
      "@components": path.resolve(import.meta.dirname, "src/components"),
      "@layouts": path.resolve(import.meta.dirname, "src/layouts"),
      "@studio": path.resolve(import.meta.dirname, "src/studio"),
      "@styles": path.resolve(import.meta.dirname, "src/styles"),
      "@assets": path.resolve(import.meta.dirname, "src/assets"),
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts", "src/**/*.test.tsx"],
    restoreMocks: true,
    clearMocks: true,
    coverage: {
      provider: "v8",
      reporter: ["text", "text-summary", "json-summary"],
      reportsDirectory: "coverage",
      include: ["src/studio/**/*.ts", "src/pages/api/**/*.ts"],
      exclude: [
        "src/**/*.test.ts",
        "src/**/*.test.tsx",
        "src/studio/types.ts",
        "src/studio/core/index.ts",
      ],
    },
  },
});
