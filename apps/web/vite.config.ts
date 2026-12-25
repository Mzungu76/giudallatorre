import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { improntaDi } from "./src/lib/versione.ts";

// Le risorse statiche (carte, ritagli, scena, manifest, icone) stanno in /public alla radice del repository.
export default defineConfig({
  root: fileURLToPath(new URL(".", import.meta.url)),
  publicDir: fileURLToPath(new URL("../../public", import.meta.url)),
  plugins: [react(), {
    // `versione.json`: l'impronta dei file pubblicati, che l'app aperta confronta con la propria (src/lib/versione.ts)
    name: "versione", apply: "build",
    writeBundle(o) { const v = improntaDi([readFileSync(join(o.dir!, "index.html"), "utf8")]); if (!v) throw new Error("versione.json: nessun file con impronta in index.html"); writeFileSync(join(o.dir!, "versione.json"), JSON.stringify({ v })); },
  }],
  build: { outDir: "dist", emptyOutDir: true, target: "es2022" },
  server: { port: 5173, proxy: { "/api": "http://127.0.0.1:8787", "/ws": { target: "ws://127.0.0.1:8787", ws: true } } },
});
