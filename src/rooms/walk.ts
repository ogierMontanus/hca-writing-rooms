import type { Rect } from "./types";

export type Spot = [x: number, z: number];
const BODY = .2, CELL = .1;

/** Where a visitor can stand and how to get there. Knows nothing about 3D. */
export class Ground {
  constructor(readonly w: number, readonly l: number, readonly solids: Rect[]) {}

  free([x, z]: Spot, body = BODY): boolean {
    if (x < body || z < body || x > this.w - body || z > this.l - body) return false;
    return !this.solids.some((s) => { const dx = x - Math.min(s.x1, Math.max(s.x0, x)), dz = z - Math.min(s.z1, Math.max(s.z0, z)); return dx * dx + dz * dz < body * body; });
  }
  /** One step; slides along whatever is in the way. */
  step([x, z]: Spot, dx: number, dz: number): Spot {
    if (this.free([x + dx, z + dz])) return [x + dx, z + dz];
    if (dx && this.free([x + dx, z])) return [x + dx, z];
    if (dz && this.free([x, z + dz])) return [x, z + dz];
    return [x, z];
  }
  /** Shortest way to the free spot nearest `to`. Empty if there is none. */
  path(from: Spot, to: Spot): Spot[] {
    const nx = Math.floor(this.w / CELL) + 1, nz = Math.floor(this.l / CELL) + 1, n = nx * nz;
    const spot = (i: number): Spot => [(i % nx) * CELL, Math.floor(i / nx) * CELL];
    const open = Array.from({ length: n }, (_, i) => this.free(spot(i)));
    const nearest = (p: Spot, ok: (i: number) => boolean) => { let best = -1, d = Infinity; for (let i = 0; i < n; i++) if (ok(i)) { const q = spot(i), e = Math.hypot(q[0] - p[0], q[1] - p[1]); if (e < d) { d = e; best = i; } } return best; };
    const start = nearest(from, (i) => open[i]!);
    if (start < 0) return [];
    // Dijkstra over the whole floor; a room has only a few thousand cells
    const dist = new Float64Array(n).fill(Infinity), prev = new Int32Array(n).fill(-1), done = new Uint8Array(n), queue = [start];
    dist[start] = 0;
    while (queue.length) {
      let k = 0; for (let j = 1; j < queue.length; j++) if (dist[queue[j]!]! < dist[queue[k]!]!) k = j;
      const i = queue.splice(k, 1)[0]!; if (done[i]) continue; done[i] = 1;
      const x = i % nx, z = Math.floor(i / nx);
      for (let a = -1; a <= 1; a++) for (let b = -1; b <= 1; b++) {
        const X = x + a, Z = z + b, j = Z * nx + X;
        if (X < 0 || Z < 0 || X >= nx || Z >= nz || !open[j] || done[j] || (a && b && (!open[z * nx + X] || !open[Z * nx + x]))) continue;
        const d = dist[i]! + Math.hypot(a, b);
        if (d < dist[j]!) { dist[j] = d; prev[j] = i; queue.push(j); }
      }
    }
    const end = nearest(to, (i) => dist[i]! < Infinity), way: Spot[] = this.free(to) && Math.hypot(spot(end)[0] - to[0], spot(end)[1] - to[1]) < CELL ? [to] : [];
    for (let i = end; i >= 0; i = prev[i]!) way.unshift(spot(i));
    // Cut corners where the straight line is clear
    const clear = (a: Spot, b: Spot) => { const m = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / .04); for (let j = 1; j <= m; j++) if (!this.free([a[0] + (b[0] - a[0]) * j / m, a[1] + (b[1] - a[1]) * j / m], BODY - .02)) return false; return true; };
    const out: Spot[] = []; let at = from;
    for (let i = 0; i < way.length;) { let j = way.length - 1; while (j > i && !clear(at, way[j]!)) j--; out.push(at = way[j]!); i = j + 1; }
    return out;
  }
}
