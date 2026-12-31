import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeCatalogue, type CatalogueEntry } from "../src/model/catalogue";
import { parseManuscript } from "../src/model/manuscript";
import { kindOf, makeOverview, type Register } from "../src/model/overview";

const register = (): Register => JSON.parse(readFileSync("src/data/register.json", "utf-8"));
/** The works and collections of the register, but none of its manuscripts. */
const bare = (): Register => ({ ...register(), manuscripts: [] });
const catalogue = (): CatalogueEntry[] => makeCatalogue(readdirSync("public/manuscripts", { withFileTypes: true }).filter((d) => d.isDirectory())
  .map((d) => parseManuscript(JSON.parse(readFileSync(`public/manuscripts/${d.name}/manuscript.json`, "utf-8")))));
const entry = (id: string, shelfmark: string, name = "Kladden"): CatalogueEntry =>
  ({ id, name: { da: name, en: name }, title: { da: name, en: name }, shelfmark, desk: { label: { da: "", en: "" }, sheets: [{ image: "a.jpg", box: [0, 0, 10, 10] }] } });

describe("overview by work and collection", () => {
  it("places every manuscript in the repository under a work and a collection, without problems", () => {
    const problems: string[] = [], o = makeOverview(catalogue(), register(), problems);
    expect(problems).toEqual([]);
    for (const m of o.manuscripts) {
      expect(o.works.some((w) => w.id === m.work), m.id).toBe(true);
      expect(o.collections.some((c) => c.id === m.collection), m.id).toBe(true);
    }
  });
  it("lists the manuscripts without a model, with the owner's rights and a link to EHDM", () => {
    const o = makeOverview(catalogue(), register()), without = o.manuscripts.filter((m) => m.withoutModel);
    expect(without.map((m) => [m.id, m.work, m.collection])).toEqual([["psychen-renskrift", "psychen", "knuthenborg"]]);
    for (const m of without) {
      expect(m.sheets).toBeUndefined();
      expect(m.withoutModel!.ehdm).toMatch(/^https:\/\/beta\.auh\.sdu\.dk\/opm\//);
      expect(m.withoutModel!.rights.da).toMatch(/rettighederne/);
    }
  });
  it("counts the manuscripts of a work and keeps the drafts before the fair copy", () => {
    const o = makeOverview(catalogue(), register());
    expect(o.manuscripts.filter((m) => m.work === "kometen").map((m) => m.id)).toEqual(["kometen-skolemester", "kometen-kladde1", "kometen-kladde2", "kometen-renskrift"]);
    expect(o.manuscripts.filter((m) => m.work === "psychen")).toHaveLength(2);
    expect(o.works.map((w) => w.id)).toEqual(expect.arrayContaining(["iisjomfruen", "kometen", "psychen"]));
    for (const w of o.works) expect(o.manuscripts.some((m) => m.work === w.id), w.id).toBe(true);   // only works that have manuscripts here
  });
  it("finds work and collection from the id and the shelfmark, however the shelfmark is spelled", () => {
    const o = makeOverview([entry("anne-lisbeth-kladde", "Det Kgl. Bibliotek, Collin 36, 4°, II:52"), entry("hjertesorg", "KB, Abrahams 3, 3"),
      entry("den-lille-havfrue-tryk", "Odense, HCA XVIII 58 A", "Trykmanuskriptet")], bare());
    expect(o.manuscripts.map((m) => [m.id, m.work, m.collection, m.kind])).toEqual([
      ["anne-lisbeth-kladde", "anne-lisbeth", "collin", "kladde"], ["den-lille-havfrue-tryk", "den-lille-havfrue", "hca-hus", "trykmanuskript"], ["hjertesorg", "hjertesorg", "abrahams", "kladde"]]);
  });
  it("still lists what it cannot place, and says why", () => {
    const problems: string[] = [], o = makeOverview([entry("ukendt", "Et sted i Amerika", "Renskriften af ”Ukendt”")], bare(), problems);
    expect(problems).toEqual(['ukendt: no work in the register', 'ukendt: no collection matches "Et sted i Amerika"']);
    expect(o.manuscripts[0]).toMatchObject({ collection: "andre", kind: "renskrift" });
    expect(o.collections.map((c) => c.id)).toEqual(["andre"]);
  });
  it("reads the kind from the name", () => {
    expect(["1. kladde til ”Kometen”", "Renskriften af ”Kometen”", "”Vor gamle Skolemester” (forarbejde til ”Kometen”)", "Trykmanuskriptet", "Brev"].map(kindOf))
      .toEqual(["kladde", "renskrift", "forarbejde", "trykmanuskript", "andet"]);
  });
});
