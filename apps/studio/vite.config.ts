import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

const repoRoot = new URL("../..", import.meta.url).pathname;

export default defineConfig({
  plugins: [react()],
  server: {
    allowedHosts: true,
    proxy: {
      "/ml": {
        target: process.env.PATTERNFORGE_ML_PROXY_TARGET ?? "http://127.0.0.1:18110",
        changeOrigin: true,
        rewrite: (path) => path.replace(/^\/ml/, "")
      }
    }
  },
  resolve: {
    alias: {
      "@patternforge/score-model": `${repoRoot}/packages/score-model/src/index.ts`,
      "@patternforge/engine-strudel": `${repoRoot}/packages/engine-strudel/src/index.ts`,
      "@patternforge/engine-glicol": `${repoRoot}/packages/engine-glicol/src/index.ts`,
      "@patternforge/agent-tools": `${repoRoot}/packages/agent-tools/src/index.ts`
    }
  }
});
