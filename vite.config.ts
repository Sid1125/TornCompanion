import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
// A normal static MV3 bundle; no extension HTML parser or runtime loader.
export default defineConfig({
  plugins: [react()],
  build: {
    target: "es2022",
    rollupOptions: {
      input: { workspace: "index.html", worker: "src/background/service-worker.ts" },
      output: { entryFileNames: chunk=>chunk.name==="worker"?"worker.js":"assets/[name]-[hash].js" }
    }
  }
});
