import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeCatalogue, manuscriptUrl } from "../src/model/catalogue";
import { parseManuscript, type Manuscript } from "../src/model/manuscript";
import { ManuscriptState } from "../src/model/state";
import { raw, withExtraPiece } from "./data";

const settle = (s: ManuscriptState) => { for (let i = 0; i < 500 && !s.atRest; i++) s.tick(0.05); expect(s.atRest).toBe(true); };
const make = (m: Manuscript = parseManuscript(raw())) => new ManuscriptState(m);

describe("state", () => {
  it("starts on the recto with the section in place", () => {
    const s = make();
    expect(s.position).toBe(0);
    expect(s.reachable().map((p) => p.id)).toEqual(["A", "strip"]);
    expect(s.canTurn(-1)).toBe(false);
    expect(s.lift("B")).toBe(false);
  });
  it("lifts and lowers", () => {
    const s = make();
    expect(s.lift("A")).toBe(true); settle(s); expect(s.get("A")).toBe(1);
    s.lift("A"); settle(s); expect(s.get("A")).toBe(0);
  });
  it("takes the section on top along when the strip under it is lifted", () => {
    const s = make();
    s.lift("strip"); while (s.get("A") < 1) { expect(s.get("strip")).toBe(0); s.tick(0.05); }
    settle(s); expect([s.get("A"), s.get("strip")]).toEqual([1, 1]);
    s.lift("A"); settle(s); expect([s.get("A"), s.get("strip")]).toEqual([0, 0]);
  });
  it("lowers a lifted section before the leaf moves", () => {
    const s = make();
    s.lift("A"); settle(s); s.turn(1);
    while (s.get("A") > 0) { expect(s.get("leaf1")).toBe(0); s.tick(0.05); }
    settle(s);
    expect(s.get("leaf1")).toBe(1);
    expect(s.reachable().map((p) => p.id)).toEqual(["B"]);
  });
  it("never has a section up while a leaf moves, whatever the order of requests", () => {
    const s = make(parseManuscript(withExtraPiece()));
    let seed = 7;
    const rnd = (n: number) => (seed = (seed * 48271) % 2147483647) % n;
    for (let i = 0; i < 4000; i++) {
      const act = rnd(40), id = ["A", "B", "C", "leaf1", "strip"][rnd(5)]!;
      if (act === 0) s.turn(1); else if (act === 1) s.turn(-1); else if (act < 5) s.lift(id);
      else if (act === 5) s.hold(id); else if (act < 9) s.drag(rnd(101) / 100); else if (act === 9) s.release();
      s.tick(0.07);
      const l = s.get("leaf1"), up = ["A", "B", "C", "strip"].filter((q) => s.get(q) > 0);
      if (l > 0 && l < 1) expect(up).toEqual([]);
      if (l === 1) expect(up.filter((q) => q !== "B")).toEqual([]);
      if (l === 0) expect(up).not.toContain("B");
      if (s.get("A") > 0) expect(s.get("C")).toBe(1);
      if (s.get("strip") > 0) expect(s.get("A")).toBe(1);
    }
    s.release(); settle(s);
  });
  it("can be dragged, and falls to the nearer side when let go", () => {
    const s = make();
    expect(s.hold("A")).toBe(true); s.drag(0.7); s.tick(0.1); expect(s.get("A")).toBe(0.7);
    s.release(); settle(s); expect(s.get("A")).toBe(1);
    expect(s.hold("leaf1")).toBe(false);
  });
  it("lays the strip down when the section on top is shown lifted", () => {
    const s = make();
    s.show("strip", true); settle(s); s.show("A", true); settle(s);
    expect([s.get("A"), s.get("strip")]).toEqual([1, 0]);
  });
  it("shows a section on the other page", () => {
    const s = make();
    expect(s.show("B", true)).toBe(true); settle(s);
    expect([s.get("leaf1"), s.get("B")]).toEqual([1, 1]);
    s.show("A", false); settle(s);
    expect([s.get("leaf1"), s.get("A"), s.get("B")]).toEqual([0, 0, 0]);
  });
});

describe("manuscript file", () => {
  it("accepts the real file and an extra piece", () => {
    expect(parseManuscript(raw()).pieces).toHaveLength(4);
    expect(parseManuscript(withExtraPiece()).pieces).toHaveLength(5);
  });
  it("lists every problem at once", () => {
    const m = raw(), piece = (id: string) => m.pieces.find((p: any) => p.id === id);
    m.format = 2; piece("A").attach.to = "leaf9"; piece("B").outline = [[0, 0]]; delete piece("leaf1").label.en; delete piece("strip").today.image;
    m.about.stages[3].show.highlight = "red";
    let message = "";
    try { parseManuscript(m); } catch (e) { message = (e as Error).message; }
    for (const part of ["format", "piece A: attach.to", "piece B: outline", "piece leaf1: label", "piece strip: today", "stage 4 shows an unknown highlight"]) expect(message).toContain(part);
    expect(message.split("\n")).toHaveLength(7);
  });
  it("needs an id that can be a folder name", () => {
    const m = raw(); m.id = "../x";
    expect(() => parseManuscript(m)).toThrow(/id must be/);
  });
  it.each([null, 3, "x", {}, { pieces: [null] }, { pieces: {}, about: null }, { about: { stages: 4 } }])("rejects %j with a readable error", (m) => {
    expect(() => parseManuscript(m)).toThrow(/^Invalid manuscript file/);
  });
  it("accepts a rectangle of its own for the back picture, and rejects an empty one", () => {
    const m = raw() as any;
    m.pieces[0].backBox = [-2, -2, 220, 270];
    expect(parseManuscript(m).pieces[0]!.backBox).toEqual([-2, -2, 220, 270]);
    m.pieces[0].backBox = [0, 0, 0, 10];
    expect(() => parseManuscript(m)).toThrow(/backBox/);
  });
});

describe("list of manuscripts", () => {
  it("lays the leaf and what is pasted on its recto today on the desk", () => {
    const [entry] = makeCatalogue([parseManuscript(raw())]);
    expect(entry!.desk.label).toEqual({ da: "Kladden til ”Iisjomfruen”, blad 1", en: "The draft of “Iisjomfruen”, leaf 1" });
    expect(entry!.desk.sheets.map((s) => s.image)).toEqual(["leaf1-front.jpg", "A-front.jpg"]);   // the strip is on leaf 14 now
    expect(manuscriptUrl(entry!.id)).toBe("manuscripts/iisjomfruen/manuscript.json");
  });
  it("takes the title when there is no name, and keeps a fixed order", () => {
    const other = raw(); other.id = "kometen"; delete other.name; delete other.summary;
    const list = makeCatalogue([other, raw()].map(parseManuscript));
    expect(list.map((e) => e.id)).toEqual(["iisjomfruen", "kometen"]);
    expect(list[1]!.name).toEqual(other.title); expect(list[1]!.summary).toBeUndefined();
  });
  it("finds every manuscript folder when the site is built", () => {
    const folders = readdirSync("public/manuscripts", { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name).sort();
    const ids = folders.map((f) => parseManuscript(JSON.parse(readFileSync(`public/manuscripts/${f}/manuscript.json`, "utf-8"))).id);
    expect(ids).toEqual(folders);
  });
});
