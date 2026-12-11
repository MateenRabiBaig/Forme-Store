import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";
import { fileURLToPath } from "node:url";
import { loadEnv } from "vite";

const serverDir = fileURLToPath(new URL("../server/", import.meta.url));

export default defineConfig(({ mode }) => {
  const { PORT } = loadEnv(mode, serverDir, "PORT");
  const proxy = { "/api": `http://127.0.0.1:${Number(PORT) || 8787}` };
  return {
    plugins: [react()],
    server: {
      port: 5173,
      fs: { allow: [".."] }, // Allow imports from the shared product, search and cart modules.
      proxy,
    },
    preview: { proxy },
    test: { environment: "jsdom", setupFiles: ["./test/setup.js"], globals: true, maxWorkers: 1 },
  };
});
