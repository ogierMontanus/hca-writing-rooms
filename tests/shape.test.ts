import { describe, expect, it } from "vitest";
import { parseManuscript, type Point } from "../src/model/manuscript";
import { bend, patchFromOutline, turnAngles } from "../src/scene/geometry";
import { raw } from "./data";

const m = parseManuscript(raw());

/** Shortest and longest extent of an outline, measured straight across in the middle part of the other direction. */
function extent(o: Point[], axis: 0 | 1, from = 0.1): Point {
  const other = 1 - axis, v = o.map((p) => p[other]!), lo = Math.min(...v), hi = Math.max(...v), found: number[] = [];
  for (let k = from; k <= 1 - from; k += 0.02) {
    const at = lo + k * (hi - lo), hits: number[] = [];
    o.forEach((p, i) => {
      const q = o[(i + 1) % o.length]!;
      if ((p[other]! < at) !== (q[other]! < at)) hits.push(p[axis] + ((at - p[other]!) / (q[other]! - p[other]!)) * (q[axis] - p[axis]));
    });
    found.push(Math.max(...hits) - Math.min(...hits));
  }
  return [Math.min(...found), Math.max(...found)];
}

describe("sizes against the manuscript description", () => {
  // The description gives one figure where the edge slopes; these two ends lie outside +-2 mm. See README.
  const known: Record<string, number> = { "leaf1 height min": 264.1, "B height min": 69.6 };
  for (const p of m.pieces) for (const [name, axis] of [["width", 0], ["height", 1]] as const) {
    // B slopes: nearer its corners a horizontal line would run out through the top or bottom edge.
    const [min, max] = extent(p.outline, axis, p.id === "B" && axis === 0 ? 0.25 : 0.1), doc = p.documentedSize![name];
    for (const [end, value, wanted] of [["min", min, doc[0]], ["max", max, doc[1]]] as const) {
      const key = `${p.id} ${name} ${end}`;
      it(`${key}: ${value.toFixed(1)} (described ${wanted})`, () => {
        if (key in known) expect(Math.abs(value - known[key]!)).toBeLessThan(0.5);
        else expect(Math.abs(value - wanted)).toBeLessThanOrEqual(2);
      });
    }
  }
});

describe("geometry", () => {
  it("keeps lengths and never dips below the hinge", () => {
    for (let t = 0; t <= 1; t += 0.05) {
      const a = turnAngles(t);
      let length = 0, last = bend(0, 0, 220, a);
      for (let s = 1; s <= 220; s++) {
        const p = bend(s, 0, 220, a);
        length += Math.hypot(p.x - last.x, p.z - last.z); last = p;
        expect(p.z).toBeGreaterThan(-1e-6);
      }
      expect(length).toBeCloseTo(220, 1);
    }
  });
  it("ends flat on either side", () => {
    expect(bend(100, 0, 220, turnAngles(0)).x).toBeCloseTo(100);
    expect(bend(100, 0, 220, turnAngles(1)).x).toBeCloseTo(-100);
  });
  it.each(m.pieces.map((p) => [p.id, p] as const))("the mesh of %s follows the outline without folds", (_, p) => {
    const { points, border, cols, rows } = patchFromOutline(p.outline);
    const area = (q: Point[]) => q.reduce((s, a, i) => { const b = q[(i + 1) % q.length]!; return s + a[0] * b[1] - b[0] * a[1]; }, 0) / 2;
    const at = (i: number): Point => [points[2 * i]!, points[2 * i + 1]!];
    expect(Math.abs(area(border.map(at)) / area(p.outline))).toBeCloseTo(1, 2);
    let folded = 0;
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c;
      folded -= Math.min(0, area([at(a), at(a + 1), at(a + cols + 2), at(a + cols + 1)]));
    }
    expect(folded).toBeLessThan(0.5);              // mm2; a ragged corner may turn over a sliver
  });
});
