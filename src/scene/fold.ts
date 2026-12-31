import type { Folding } from "../model/manuscript";

/** A point of the paper and its normal. x runs from the spine, y down from the top edge, z up from the table (mm). */
export interface Vertex { x: number; y: number; z: number; nx: number; ny: number; nz: number }

const ease = (t: number) => { const c = Math.min(1, Math.max(0, t)); return c * c * (3 - 2 * c); };
const SPACE = 0.45;     // room between the layers on either side of a crease, as GAP in the scene

/** The packet before a step: its middle and size, and how far it has to be lifted to stay on the table. */
interface Planned { axisZ: number; flap: number; lift: number; cx: number; cy: number; cz: number; half: number }

/**
 * Folds the closed manuscript, step by step, like a letter. Each crease turns the part of the packet on one side of
 * a straight line 180° about that line, towards the front (over the top) or the back (under it). The axis lies
 * just above or below the packet, so the folded part lands on the outside and the layers stay in order.
 * `turn: "round"` turns the packet half round on the table, `"over"` turns it upside down.
 */
export class Folder {
  private plan: Planned[] = [];

  /** `box`: the closed leaves, [x0, y0, x1, y1]; `zMin`, `zMax`: the bottom and top of the stack. */
  constructor(readonly folding: Folding, box: [number, number, number, number], zMin: number, zMax: number) {
    let [x0, y0, x1, y1] = box, lo = zMin, hi = zMax, sink = Math.max(0, -zMin);
    this.boxes.push(box);
    for (const step of folding.steps) {
      if (this.plan.length) this.boxes.push([x0, y0, x1, y1]);
      const here = { cx: (x0 + x1) / 2, cy: (y0 + y1) / 2, cz: (lo + hi) / 2, half: (x1 - x0) / 2 };
      if (step.turn) { this.plan.push({ axisZ: 0, flap: 0, lift: sink, ...here }); continue; }
      const [a0, a1] = step.axis === "x" ? [x0, x1] : [y0, y1], c = step.at;
      const flap = step.moves === "after" ? a1 - c : c - a0;
      // The folded part is mirrored in the crease; the packet is what stays plus that mirror image.
      const kept = step.moves === "after" ? [a0, c] : [c, a1], mirrored = step.moves === "after" ? [2 * c - a1, c] : [c, 2 * c - a0];
      const span = [Math.min(kept[0]!, mirrored[0]!), Math.max(kept[1]!, mirrored[1]!)] as [number, number];
      if (step.axis === "x") [x0, x1] = span; else [y0, y1] = span;
      const axisZ = step.towards === "front" ? hi + SPACE / 2 : lo - SPACE / 2;
      if (step.towards === "front") hi = 2 * axisZ - lo; else lo = 2 * axisZ - hi;
      sink = Math.max(0, -lo);
      this.plan.push({ axisZ, flap, lift: sink, ...here });
    }
    this.boxes.push([x0, y0, x1, y1]);
  }

  /** The packet after each number of steps, [x0, y0, x1, y1] in mm on the leaf: [0] open, [count] folded up. */
  readonly boxes: [number, number, number, number][] = [];
  get count(): number { return this.folding.steps.length; }

  /** Moves v to where it is when `done` steps are folded (0 open, a fraction while a step moves). */
  apply(v: Vertex, done: number): void {
    const n = this.count, at = Math.min(n, Math.max(0, done));
    let lift = 0;
    for (let k = 0; k < n; k++) {
      const f = ease(at - k), step = this.folding.steps[k]!, plan = this.plan[k]!;
      if (f <= 0) break;
      const before = k ? this.plan[k - 1]!.lift : 0;
      lift = before + (plan.lift - before) * f;
      if (step.turn === "round") { spin(v, plan.cx, plan.cy, Math.PI * f); continue; }
      else if (step.turn === "over") {
        // Turned about the packet's long middle line, lifted so that its edge does not go through the table
        const angle = Math.PI * f, cos = Math.cos(angle), sin = Math.sin(angle), dx = v.x - plan.cx, dz = v.z - plan.cz;
        v.x = plan.cx + dx * cos - dz * sin; v.z = plan.cz + dx * sin + dz * cos;
        const nx = v.nx * cos - v.nz * sin; v.nz = v.nx * sin + v.nz * cos; v.nx = nx;
        lift += plan.half * Math.sin(angle);
        continue;
      }
      if (step.turn) continue;
      const along = step.axis === "x" ? v.x : v.y, d = along - step.at;
      const moves = step.moves === "after" ? d > 1e-6 : d < -1e-6;
      if (moves) {
        const side = step.moves === "after" ? 1 : -1, front = step.towards === "front" ? 1 : -1;
        const angle = Math.PI * f * side * front, cos = Math.cos(angle), sin = Math.sin(angle), e = v.z - plan.axisZ;
        const nd = step.axis === "x" ? v.nx : v.ny;
        const d2 = d * cos - e * sin, e2 = d * sin + e * cos, nd2 = nd * cos - v.nz * sin, nz2 = nd * sin + v.nz * cos;
        if (step.axis === "x") { v.x = step.at + d2; v.nx = nd2; } else { v.y = step.at + d2; v.ny = nd2; }
        v.z = plan.axisZ + e2; v.nz = nz2;
      }
      // A fold under the packet would go through the table: the packet is lifted while the flap swings under it.
      if (step.towards === "back") lift += plan.flap * Math.sin(Math.PI * f);
    }
    v.z += lift;
  }
}

function spin(v: Vertex, cx: number, cy: number, angle: number): void {
  const cos = Math.cos(angle), sin = Math.sin(angle), dx = v.x - cx, dy = v.y - cy;
  v.x = cx + dx * cos - dy * sin; v.y = cy + dx * sin + dy * cos;
  const nx = v.nx * cos - v.ny * sin; v.ny = v.nx * sin + v.ny * cos; v.nx = nx;
}
