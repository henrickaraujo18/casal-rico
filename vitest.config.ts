import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import path from "node:path";

export default defineConfig({
  plugins: [react()],
  resolve: { alias: { "@": path.resolve(__dirname, "src"), "server-only": path.resolve(__dirname, "tests/vazio.ts") } },
  test: {
    environment: "node",
    include: ["tests/unidade/**/*.test.ts?(x)", "tests/integracao/**/*.test.ts"],
    fileParallelism: false,
    globalSetup: process.argv.some((a) => a.includes("integracao")) ? ["tests/integracao/preparar.ts"] : [],
    testTimeout: 20000,
  },
});
