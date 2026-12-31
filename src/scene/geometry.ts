import type { Point } from "../model/manuscript";

/** Free edge leads, spine follows: the paper bends as if lifted by its edge. */
const LEAD = 0.28;
const ease = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };

/** Angle at the hinge and at the free edge for a turn from the right (0) to the left (1). */
export function turnAngles(t: number): [hinge: number, edge: number] {
  return [Math.PI * ease((t - LEAD) / (1 - LEAD)), Math.PI * ease(t / (1 - LEAD))];
}

export interface Bent { x: number; z: number; nx: number; nz: number }

/**
 * Point of a sheet of length L that is bent into an arc, at distance s from the hinge and offset h along the
 * normal. Lengths are preserved, and for angles between 0 and pi the sheet never dips below its hinge.
 */
export function bend(s: number, h: number, L: number, [a0, a1]: [number, number]): Bent {
  const k = (a1 - a0) / L;
  const a = a0 + k * s;
  const straight = Math.abs(k * L) < 1e-6;
  const x = straight ? s * Math.cos(a0) : (Math.sin(a) - Math.sin(a0)) / k;
  const z = straight ? s * Math.sin(a0) : (Math.cos(a0) - Math.cos(a)) / k;
  const nx = -Math.sin(a), nz = Math.cos(a);
  return { x: x + h * nx, z: z + h * nz, nx, nz };
}

export interface Patch { cols: number; rows: number; points: Float32Array; border: number[] }

/** Points along a line at the given fractions (0 to 1) of its length. */
function resample(line: Point[], at: number[]): Point[] {
  const d = [0];
  for (let i = 1; i < line.length; i++) d.push(d[i - 1]! + Math.hypot(line[i]![0] - line[i - 1]![0], line[i]![1] - line[i - 1]![1]));
  const total = d[d.length - 1]!;
  const out: Point[] = [];
  for (let k = 0, i = 1; k < at.length; k++) {
    const here = total * at[k]!;
    while (i < line.length - 1 && d[i]! < here) i++;
    const span = d[i]! - d[i - 1]! || 1, f = Math.min(1, Math.max(0, (here - d[i - 1]!) / span));
    out.push([line[i - 1]![0] + f * (line[i]![0] - line[i - 1]![0]), line[i - 1]![1] + f * (line[i]![1] - line[i - 1]![1])]);
  }
  return out;
}

/** n even steps from 0 to 1, with the given fractions added, so that grid lines fall exactly on them (e.g. folds). */
export function gridSteps(n: number, extra: number[] = []): number[] {
  const all = [...Array.from({ length: n + 1 }, (_, k) => k / n), ...extra.filter((f) => f > 0 && f < 1)].sort((a, b) => a - b);
  return all.filter((f, i) => i === 0 || f - all[i - 1]! > 0.25 / n);
}

/**
 * Grid that follows a roughly four-sided outline exactly along its border (a Coons patch). `across` and `down` are
 * fractions of the width and height that must be grid lines, so that a fold can bend the paper along them.
 */
export function patchFromOutline(outline: Point[], across: number[] = [], down: number[] = []): Patch {
  const us = gridSteps(110, across), vs = gridSteps(130, down), cols = us.length - 1, rows = vs.length - 1;
  const extreme = (sx: number, sy: number) =>
    outline.reduce((best, p, i) => (sx * p[0] + sy * p[1] > sx * outline[best]![0] + sy * outline[best]![1] ? i : best), 0);
  const tl = extreme(-1, -1), tr = extreme(1, -1), br = extreme(1, 1), bl = extreme(-1, 1);
  const n = outline.length;
  const walk = (a: number, b: number, dir: number) => {
    const out: Point[] = [outline[a]!];
    for (let i = a; i !== b;) { i = (i + dir + n) % n; out.push(outline[i]!); }
    return out;
  };
  // Direction in which the outline runs from the top left to the top right corner
  const steps = (dir: number) => (dir * (tr - tl) + n) % n, dir = steps(1) <= steps(-1) ? 1 : -1;
  const top = resample(walk(tl, tr, dir), us), right = resample(walk(tr, br, dir), vs);
  const bottom = resample(walk(bl, br, -dir), us), left = resample(walk(tl, bl, -dir), vs);

  const points = new Float32Array((cols + 1) * (rows + 1) * 2);
  for (let r = 0; r <= rows; r++) for (let c = 0; c <= cols; c++) {
    const u = us[c]!, v = vs[r]!;
    for (const k of [0, 1] as const) {
      const corner = (1 - u) * (1 - v) * top[0]![k] + u * (1 - v) * top[cols]![k] + (1 - u) * v * bottom[0]![k] + u * v * bottom[cols]![k];
      points[(r * (cols + 1) + c) * 2 + k] = (1 - v) * top[c]![k] + v * bottom[c]![k] + (1 - u) * left[r]![k] + u * right[r]![k] - corner;
    }
  }
  const at = (r: number, c: number) => r * (cols + 1) + c, border: number[] = [];
  for (let c = 0; c < cols; c++) border.push(at(0, c));
  for (let r = 0; r < rows; r++) border.push(at(r, cols));
  for (let c = cols; c > 0; c--) border.push(at(rows, c));
  for (let r = rows; r > 0; r--) border.push(at(r, 0));
  return { cols, rows, points, border };
}
