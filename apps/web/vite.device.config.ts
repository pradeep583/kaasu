// Builds the phone app: the web app plus the API and database, all running on the device.
import { readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
/// <reference types="vitest/config" />
import { defineConfig, type Plugin } from "vite";
import react from "@vitejs/plugin-react";

const here = (path: string) => fileURLToPath(new URL(path, import.meta.url));

/** Prisma asks for "x.wasm?module" (a compiled WebAssembly module), which Vite doesn't know about. */
function wasmModule(): Plugin {
  return {
    name: "wasm-module",
    enforce: "pre",
    resolveId(id, importer) {
      if (!id.endsWith(".wasm?module") || !importer) return null;
      return `\0wasm:${resolve(dirname(importer), id.replace("?module", ""))}`;
    },
    load(id) {
      if (!id.startsWith("\0wasm:")) return null;
      const base64 = readFileSync(id.slice("\0wasm:".length)).toString("base64");
      return `const bytes = Uint8Array.from(atob("${base64}"), (c) => c.charCodeAt(0));\nexport default await WebAssembly.compile(bytes);`;
    },
  };
}

export default defineConfig({
  plugins: [
    wasmModule(),
    react(),
    { name: "device-entry", transformIndexHtml: { order: "pre", handler: (html) => html.replace("/src/main.tsx", "/src/device/main.ts") } },
  ],
  resolve: {
    // Server-only packages the API routes import, swapped for in-app equivalents.
    alias: [
      { find: /^express$/, replacement: here("./src/device/express.ts") },
      { find: /^express-rate-limit$/, replacement: here("./src/device/rate-limit.ts") },
      { find: /^jsonwebtoken$/, replacement: here("./src/device/jwt.ts") },
      { find: /^node:crypto$/, replacement: here("./src/device/node-crypto.ts") },
      { find: /^@prisma\/client$/, replacement: here("./src/device/prisma.ts") },
      { find: /^csv-parse\/sync$/, replacement: "csv-parse/browser/esm/sync" },
    ],
  },
  define: { "process.env.JWT_SECRET": '"not-used-on-device"', "process.env.PORT": "undefined", "process.env.WEB_ORIGIN": "undefined" },
  optimizeDeps: { exclude: ["@electric-sql/pglite"] },
  worker: { format: "es", plugins: () => [wasmModule()] },
  test: { include: ["src/device/**/*.devicetest.ts"], environment: "node" },
  build: { outDir: "dist-device", target: "es2022", chunkSizeWarningLimit: 6000 },
});
