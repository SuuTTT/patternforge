import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  plugins: [react()],
  server: {
    port: 18090,
    strictPort: true,
    host: "127.0.0.1"
  },
  preview: {
    port: 18090,
    strictPort: true,
    host: "127.0.0.1"
  },
  test: {
    environment: "node",
    include: ["packages/**/*.test.ts", "apps/studio/src/**/*.test.ts"]
  },
  resolve: {
    alias: {
      "@patternforge/score-model": "/packages/score-model/src/index.ts",
      "@patternforge/engine-strudel": "/packages/engine-strudel/src/index.ts",
      "@patternforge/engine-glicol": "/packages/engine-glicol/src/index.ts",
      "@patternforge/agent-tools": "/packages/agent-tools/src/index.ts"
    }
  }
});
