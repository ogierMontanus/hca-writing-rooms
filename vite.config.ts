import { existsSync, readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { defineConfig, type Plugin } from "vitest/config";
import { CATALOGUE_FILE, makeCatalogue } from "./src/model/catalogue.ts";
import { parseManuscript } from "./src/model/manuscript.ts";
import { makeOverview, OVERVIEW_FILE, type Register } from "./src/model/overview.ts";

const FOLDER = "public/manuscripts";

/** Every folder in public/manuscripts with a manuscript.json, checked. A faulty file stops the build. */
function manuscriptList() {
  const all = readdirSync(FOLDER, { withFileTypes: true }).filter((d) => d.isDirectory() && existsSync(join(FOLDER, d.name, "manuscript.json"))).map((d) => {
    const file = join(FOLDER, d.name, "manuscript.json");
    try {
      const m = parseManuscript(JSON.parse(readFileSync(file, "utf-8")));
      if (m.id !== d.name) throw new Error(`id is "${m.id}", but the folder is called "${d.name}"`);
      return m;
    } catch (e) { throw new Error(`${file}: ${(e as Error).message}`); }
  });
  if (!all.length) throw new Error(`No manuscripts in ${FOLDER}`);
  return makeCatalogue(all);
}
const catalogue = () => JSON.stringify(manuscriptList());
/** Every manuscript under its work and collection, also those without a model. What cannot be placed is named, not fatal. */
function overview(): string {
  const problems: string[] = [], register = JSON.parse(readFileSync("src/data/register.json", "utf-8")) as Register;
  const result = makeOverview(manuscriptList(), register, problems);
  for (const p of problems) console.warn(`src/data/register.json: ${p}`);
  return JSON.stringify(result);
}
const FILES: Record<string, () => string> = { [CATALOGUE_FILE]: catalogue, [OVERVIEW_FILE]: overview };

/** Writes manuscripts/index.json and manuscripts/overview.json into the build, and serves it while developing. */
const manuscripts = (): Plugin => ({
  name: "manuscripts",
  configureServer(server) {
    server.watcher.add([FOLDER, "src/data/register.json"]);
    server.watcher.on("all", (_, path) => { if (path.endsWith("manuscript.json") || path.endsWith("register.json")) server.ws.send({ type: "full-reload" }); });
    server.middlewares.use((req, res, next) => {
      const file = Object.keys(FILES).find((f) => req.url?.split("?")[0]!.endsWith(`/${f}`));
      if (!file) return next();
      try { res.setHeader("Content-Type", "application/json"); res.end(FILES[file]!()); } catch (e) { next(e); }
    });
  },
  generateBundle() { for (const [fileName, make] of Object.entries(FILES)) this.emitFile({ type: "asset", fileName, source: make() }); },
});

export default defineConfig({
  base: "./",
  plugins: [manuscripts()],
  build: { rolldownOptions: { input: ["index.html", "manuscript.html", "timelapse.html"] }, chunkSizeWarningLimit: 900 },
  test: { include: ["tests/**/*.test.ts"] },
});
