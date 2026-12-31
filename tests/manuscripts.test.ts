import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseManuscript } from "../src/model/manuscript";
import { ManuscriptState } from "../src/model/state";

const load = (id: string) => parseManuscript(JSON.parse(readFileSync(`public/manuscripts/${id}/manuscript.json`, "utf-8")));

describe("every manuscript file", () => {
  it.each(readdirSync("public/manuscripts"))("%s is valid", (id) => {
    expect(load(id).id).toBe(id);
  });

  it("the slip in the second draft can be lifted once leaf 1 is turned", () => {
    const s = new ManuscriptState(load("kometen-kladde2"));
    expect(s.show("lap", true)).toBe(true);
    expect([s.position, s.goal("lap")]).toEqual([1, 1]);
  });
});
