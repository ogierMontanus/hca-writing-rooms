import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { parseManuscript } from "../src/model/manuscript";
import { ManuscriptState } from "../src/model/state";
import { Folder, type Vertex } from "../src/scene/fold";

const m = parseManuscript(JSON.parse(readFileSync("public/manuscripts/den-sidste-perle-renskrift1/manuscript.json", "utf-8")));
const folder = () => new Folder(m.folding!, [0, 0, 213, 275], -0.05, 0.5);
const at = (x: number, y: number, z: number, done: number): Vertex => {
  const v = { x, y, z, nx: 0, ny: 0, nz: 1 };
  folder().apply(v, done);
  return v;
};

describe("folding the letter", () => {
  it("ends as a packet of three panels across and half the height", () => {
    expect(folder().boxes[3]).toEqual([60, 0, 137.5, 138]);
    expect(folder().boxes[0]).toEqual([0, 0, 213, 275]);
  });

  it("puts the lower half on top and keeps it face up", () => {
    const v = at(100, 200, 0, 1);
    expect(v.y).toBeCloseTo(76);
    expect(v.z).toBeGreaterThan(0.5);
    expect(v.nz).toBeCloseTo(-1);     // the recto faces down onto the upper half: the verso is now on top
  });

  it("never goes through the table, at any moment", () => {
    for (let t = 0; t <= 5; t += 0.05)
      for (const [x, y] of [[1, 1], [30, 270], [100, 200], [200, 5], [212, 274], [61, 137]] as const)
        for (const z of [-0.05, 0.5]) expect(at(x, y, z, t).z, `${x},${y} at ${t.toFixed(2)}`).toBeGreaterThan(-0.06);
  });

  it("lies inside its box once folded", () => {
    for (const [x, y] of [[1, 1], [30, 270], [100, 200], [200, 5], [212, 274]] as const) {
      const v = at(x, y, 0, 3);
      expect(v.x).toBeGreaterThanOrEqual(60 - 1e-6); expect(v.x).toBeLessThanOrEqual(137.5 + 1e-6);
      expect(v.y).toBeGreaterThanOrEqual(-1e-6); expect(v.y).toBeLessThanOrEqual(138 + 1e-6);
    }
  });
});

describe("the state of a folded manuscript", () => {
  const settle = (s: ManuscriptState) => { for (let i = 0; i < 1000 && !s.atRest; i++) s.tick(0.05); };

  it("starts folded, and leaves turn only once it is open", () => {
    const s = new ManuscriptState(m);
    expect(s.fold).toBe(5);
    expect(s.canTurn(1)).toBe(false);
    expect(s.turn(1)).toBe(false);
    for (const stop of [4, 1, 0]) { expect(s.foldStep(-1)).toBe(true); settle(s); expect(s.fold).toBe(stop); }
    expect(s.canFold(-1)).toBe(false);
    expect(s.turn(1)).toBe(true);
  });

  it("closes the leaves before it folds up again", () => {
    const s = new ManuscriptState(m);
    s.foldTo(0); settle(s); s.turn(1); settle(s);
    expect(s.position).toBe(1);
    s.foldTo(5); settle(s);
    expect([s.position, s.fold]).toEqual([0, 5]);
  });
});
