import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import tailwindcss from "@tailwindcss/vite";

// The frontend lives in src/public and builds into dist/public, which is served
// same-origin by both the Fastify dev server (@fastify/static) and the
// Cloudflare Worker (env.ASSETS). Keeping the output path identical to the old
// esbuild pipeline means zero backend/deploy changes.
export default defineConfig({
  root: "src/public",
  base: "/",
  plugins: [react(), tailwindcss()],
  build: {
    outDir: "../../dist/public",
    emptyOutDir: true,
  },
  server: {
    port: 5173,
    // Preserve the same-origin assumption during development: relative /api/*
    // and /healthz calls are proxied to the Fastify backend on :3000.
    proxy: {
      "/api": "http://localhost:3000",
      "/healthz": "http://localhost:3000",
    },
  },
});
