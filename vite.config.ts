import { resolve } from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { defineConfig, loadEnv } from "vite";

const rootDir = import.meta.dirname;

export default defineConfig(({ mode }) => {
  const apiPort = loadEnv(mode, rootDir, "PORT").PORT || "3001";

  return {
    root: resolve(rootDir, "src/web"),
    plugins: [react(), tailwindcss()],
    build: {
      outDir: resolve(rootDir, "dist/client"),
      emptyOutDir: true,
    },
    server: {
      host: true,
      port: 5173,
      strictPort: true,
      proxy: { "/api/": `http://127.0.0.1:${apiPort}` },
    },
  };
});
