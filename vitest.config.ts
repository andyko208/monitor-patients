import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// Two test projects so the existing node-based backend suite and the new
// jsdom-based frontend suite coexist. Vitest prefers this file over
// vite.config.ts, so the build-only root/proxy settings there don't leak in.
export default defineConfig({
  test: {
    projects: [
      {
        test: {
          name: "backend",
          environment: "node",
          include: ["src/**/*.test.ts"],
          exclude: ["src/public/**"],
        },
      },
      {
        plugins: [react()],
        test: {
          name: "web",
          globals: true,
          environment: "jsdom",
          include: ["src/public/**/*.test.{ts,tsx}"],
          setupFiles: ["src/public/test/setup.ts"],
        },
      },
    ],
    coverage: {
      provider: "v8",
      include: ["src/public/src/**/*.{ts,tsx}"],
      exclude: ["src/public/src/main.tsx", "src/public/**/*.test.{ts,tsx}"],
      reporter: ["text", "html"],
    },
  },
});
