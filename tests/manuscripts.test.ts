import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseManuscript } from "../src/model/manuscript";
import { ManuscriptState } from "../src/model/state";

const load = (id: string) => parseManuscript(JSON.parse(readFileSync(`public/manuscripts/${id}/manuscript.json`, "utf-8")));

describe("every manuscript file", () => {
  it.each(readdirSync("public/manuscripts"))("%s is valid", (id) => {
    expect(load(id).id).toBe(id);
  });

  // Sides that have no page in the edition at beta.auh.sdu.dk/opm (31 Dec 2026): the work is not there,
  // or the edition leaves out the photographs of that slip.
  const NOT_IN_EDITION: Record<string, string[]> = {
    "hjertesorg-renskrift": ["*"], "lille-claus-og-store-claus-kladde": ["*"], "veirmoellen-renskrift": ["*"],
    "et-godt-humeur-kladde": ["slip-2v"], "hyrdinden-og-skorsteensfeieren-trykmanuskript": ["slip-2v"],
    "paradisets-have-kladde": ["leaf7 front"],
    // sides that were not photographed
    "keiserens-nye-klaeder-trykmanuskript": ["cover back", "leaf4 back", "lap back"],
  };
  it.each(readdirSync("public/manuscripts"))("%s links every side to its page in the edition", (id) => {
    const skip = NOT_IN_EDITION[id] ?? [];
    for (const p of load(id).pieces.filter((p) => !p.lost))
      for (const [name, side] of [["front", p.front], ["back", p.back]] as const) {
        if (skip.includes("*") || skip.includes(p.id) || skip.includes(`${p.id} ${name}`)) expect(side.page, `${p.id} ${side.image}`).toBeUndefined();
        else expect(side.page, `${p.id} ${side.image}`).toMatch(/^https:\/\/beta\.auh\.sdu\.dk\/opm\/.+\/facs\/\d{3}\.html$/);
      }
  });

  // The works whose manuscript description manus-data lists and has (31 December 2026); see tools/link_msdesc.py.
  const WITH_DESCRIPTION = ["anne-lisbeth", "den-lille-havfrue", "den-store-soeslange", "hyrdinden-og-skorsteensfeieren", "iisjomfruen", "keiserens-nye-klaeder", "paradisets-have", "psychen", "skarnbassen"];
  it.each(readdirSync("public/manuscripts"))("%s refers to the description of its work only where it is published", (id) => {
    const work = WITH_DESCRIPTION.find((w) => id.startsWith(w));
    if (work) expect(load(id).msDesc).toBe(`https://beta.auh.sdu.dk/opm/${work}/msDesc/001.html`);
    else expect(load(id).msDesc).toBeUndefined();
  });

  it("the slip in the second draft can be lifted once leaf 1 is turned", () => {
    const s = new ManuscriptState(load("kometen-kladde2"));
    expect(s.show("lap", true)).toBe(true);
    expect([s.position, s.goal("lap")]).toEqual([1, 1]);
  });
});
