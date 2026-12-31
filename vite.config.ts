import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vitest/config";
import { CATALOGUE_FILE, makeCatalogue } from "./src/model/catalogue.ts";
import { parseManuscript } from "./src/model/manuscript.ts";

const FOLDER = "public/manuscripts";

/** Every folder in public/manuscripts with a manuscript.json, checked. A faulty file stops the build. */
function catalogue(): string {
  const all = readdirSync(FOLDER, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(FOLDER, d.name, "manuscript.json"))).map((d) => {
    const file = join(FOLDER, d.name, "manuscript.json");
    try {
      const m = parseManuscript(JSON.parse(readFileSync(file, "utf-8")));
      if (m.id !== d.name) throw new Error(`id is "${m.id}", but the folder is called "${d.name}"`);
      return m;
    } catch (e) { throw new Error(`${file}: ${(e as Error).message}`); }
  });
  if (!all.length) throw new Error(`No manuscripts in ${FOLDER}`);
  return JSON.stringify(makeCatalogue(all));
}

/** Writes manuscripts/index.json into the build, and serves it while developing. */
const manuscripts = (): Plugin => ({
  name: "manuscripts",
  configureServer(server) {
    server.watcher.add(FOLDER);
    server.watcher.on("all", (_, path) => { if (path.endsWith("manuscript.json")) server.ws.send({ type: "full-reload" }); });
    server.middlewares.use((req, res, next) => {
      if (!req.url?.split("?")[0]!.endsWith(`/${CATALOGUE_FILE}`)) return next();
      try { res.setHeader("Content-Type", "application/json"); res.end(catalogue()); } catch (e) { next(e); }
    });
  },
  generateBundle() { this.emitFile({ type: "asset", fileName: CATALOGUE_FILE, source: catalogue() }); },
});

export default defineConfig({
  base: "./",
  plugins: [manuscripts()],
  build: { rolldownOptions: { input: ["index.html", "manuscript.html", "timelapse.html"] }, chunkSizeWarningLimit: 900 },
  test: { include: ["tests/**/*.test.ts"] },
});
