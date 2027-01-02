/**
 * The writing itself: the ink of one passage of a facsimile, given back stroke by stroke on a canvas. Used by the
 * page timelapse.html and by the 4D view of the model, which lays the canvas on the leaf.
 */
import { schedule, type Step, type Timeline } from "./schedule";

const NONE = 255;
const BEFORE = 254;
/** How long a correction keeps its colour after it is drawn, ms of the timeline. */
const FADE = 2200;
const TINT: Record<string, [number, number, number]> = {
  true: [0, 0, 255],
  false: [255, 0, 0],
  unknown: [80, 68, 113],
};

async function bitmap(url: string, cors: boolean): Promise<ImageBitmap> {
  const res = await fetch(url, cors ? { mode: "cors" } : {});
  if (!res.ok) throw new Error(`${url}: ${res.status}`);
  return createImageBitmap(await res.blob(), { colorSpaceConversion: "none", premultiplyAlpha: "none" });
}

function pixels(b: ImageBitmap): Uint8ClampedArray {
  const c = new OffscreenCanvas(b.width, b.height);
  const g = c.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(b, 0, 0);
  return g.getImageData(0, 0, b.width, b.height).data;
}

/** The paper under the ink: the average colour of the ink-free pixels around, in cells of 8 pixels. */
function paper(rgba: Uint8ClampedArray, inkAt: (i: number) => boolean, w: number, h: number): Float32Array {
  const S = 8, cw = Math.ceil(w / S), ch = Math.ceil(h / S);
  const sum = new Float32Array(cw * ch * 3), n = new Float32Array(cw * ch);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    const i = y * w + x;
    if (inkAt(i)) continue;
    const c = ((y / S) | 0) * cw + ((x / S) | 0);
    sum[c * 3]! += rgba[i * 4]!; sum[c * 3 + 1]! += rgba[i * 4 + 1]!; sum[c * 3 + 2]! += rgba[i * 4 + 2]!; n[c]!++;
  }
  // cells that are all ink take the mean of their neighbours, until none is left
  for (let pass = 0; pass < 12; pass++) {
    let open = 0;
    for (let c = 0; c < cw * ch; c++) {
      if (n[c]) continue;
      open++;
      const cx = c % cw, cy = (c / cw) | 0;
      let r = 0, g = 0, b = 0, m = 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const x = cx + dx, y = cy + dy;
        if (x < 0 || y < 0 || x >= cw || y >= ch) continue;
        const d = y * cw + x;
        if (!n[d] || n[d]! < 0) continue;
        r += sum[d * 3]! / n[d]!; g += sum[d * 3 + 1]! / n[d]!; b += sum[d * 3 + 2]! / n[d]!; m++;
      }
      if (m) { sum[c * 3] = r / m; sum[c * 3 + 1] = g / m; sum[c * 3 + 2] = b / m; n[c] = -1; }
    }
    for (let c = 0; c < cw * ch; c++) if (n[c]! < 0) n[c] = 1;
    if (!open) break;
  }
  const out = new Float32Array(w * h * 3);
  for (let y = 0; y < h; y++) for (let x = 0; x < w; x++) {
    // bilinear between cell centres
    const fx = Math.min(Math.max(x / S - 0.5, 0), cw - 1), fy = Math.min(Math.max(y / S - 0.5, 0), ch - 1);
    const x0 = fx | 0, y0 = fy | 0, x1 = Math.min(x0 + 1, cw - 1), y1 = Math.min(y0 + 1, ch - 1);
    const ax = fx - x0, ay = fy - y0;
    for (let k = 0; k < 3; k++) {
      const v = (c: number) => sum[c * 3 + k]! / (n[c] || 1);
      const top = v(y0 * cw + x0) * (1 - ax) + v(y0 * cw + x1) * ax;
      const bot = v(y1 * cw + x0) * (1 - ax) + v(y1 * cw + x1) * ax;
      out[(y * w + x) * 3 + k] = top * (1 - ay) + bot * ay;
    }
  }
  return out;
}

export interface Writer {
  readonly timeline: Timeline;
  /** The passage as written so far; as large as the timeline's region. */
  readonly canvas: HTMLCanvasElement;
  readonly plan: { steps: Step[]; total: number };
  readonly time: number;
  /** Draws the passage as it is at this time (ms); returns where the pen is, if it is writing. */
  seek(to: number): [number, number] | null;
  setSpeed(speed: number): void;
  setGhost(ghost: number): void;
  setKeep(keep: boolean): void;
}

export interface WriterOptions { speed?: number; ghost?: number; keep?: boolean }

/** `base` is the folder with timeline.json and ink.png. */
export async function loadWriter(base: string, options: WriterOptions = {}): Promise<Writer> {
  const t: Timeline = await (await fetch(base + "timeline.json")).json();
  const [x0, y0, w, h] = t.region;
  const facsUrl = `${t.iiif}${t.facs}/${x0},${y0},${w},${h}/full/0/default.jpg`;
  const [inkB, facsB] = await Promise.all([bitmap(base + "ink.png", false), bitmap(facsUrl, true)]);
  if (inkB.width !== w || inkB.height !== h || facsB.width !== w || facsB.height !== h)
    throw new Error(`Billederne har ikke størrelsen ${w} × ${h}.`);
  const ink = pixels(inkB), orig = pixels(facsB);
  const N = w * h;
  const seg = new Uint8Array(N), pos = new Uint16Array(N), strength = new Uint8Array(N);
  for (let i = 0; i < N; i++) {
    seg[i] = ink[i * 4]!;
    pos[i] = (ink[i * 4 + 1]! << 4) | (ink[i * 4 + 2]! >> 4);
    strength[i] = ink[i * 4 + 2]! & 15;
  }
  const isInk = (i: number) => seg[i] !== NONE && seg[i] !== BEFORE;
  const under = paper(orig, isInk, w, h);

  // pixels of each segment, in pen order
  const nSeg = t.segments.length;
  const count = new Uint32Array(nSeg + 1);
  for (let i = 0; i < N; i++) if (isInk(i)) count[seg[i]!]!++;
  const offs = new Uint32Array(nSeg + 1);
  for (let s = 0; s < nSeg; s++) offs[s + 1] = offs[s]! + count[s]!;
  const fill = offs.slice();
  const keys = new Float64Array(offs[nSeg]!);
  for (let i = 0; i < N; i++) if (isInk(i)) keys[fill[seg[i]!]!++] = pos[i]! * 4194304 + i;
  for (let s = 0; s < nSeg; s++) keys.subarray(offs[s]!, offs[s + 1]!).sort();
  const order = new Uint32Array(keys.length), orderPos = new Uint16Array(keys.length);
  keys.forEach((k, j) => { order[j] = k % 4194304; orderPos[j] = Math.floor(k / 4194304); });

  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  const g = canvas.getContext("2d")!;
  const img = g.createImageData(w, h);
  const px = img.data;

  let ghost = options.ghost ?? 0.2;
  let speed = options.speed ?? 50;
  let keep = options.keep ?? false;
  let plan = schedule(t, speed);
  let time = 0;
  const done = new Uint32Array(plan.steps.length + 1);

  const blank = (i: number) => {
    const q = i * 4;
    if (!isInk(i)) { px[q] = orig[q]!; px[q + 1] = orig[q + 1]!; px[q + 2] = orig[q + 2]!; px[q + 3] = 255; return; }
    for (let k = 0; k < 3; k++) px[q + k] = under[i * 3 + k]! + (orig[q + k]! - under[i * 3 + k]!) * ghost;
    px[q + 3] = 255;
  };
  const show = (i: number, tint?: [number, number, number], f = 0) => {
    const q = i * 4;
    if (!tint || f <= 0) { px[q] = orig[q]!; px[q + 1] = orig[q + 1]!; px[q + 2] = orig[q + 2]!; return; }
    const a = f * Math.min(1, strength[i]! / 10);
    for (let k = 0; k < 3; k++) {
      const o = orig[q + k]!, p = under[i * 3 + k]!;
      // the tint where the ink is, mixed by how dark the ink is there
      px[q + k] = o + ((p + (tint[k]! - p) * 0.95) - o) * a;
    }
  };
  const reset = () => {
    for (let i = 0; i < N; i++) blank(i);
    done.fill(0);
    g.putImageData(img, 0, 0);
  };

  // dirty rectangle of the frame
  let dx0 = w, dy0 = h, dx1 = -1, dy1 = -1;
  const touch = (i: number) => {
    const x = i % w, y = (i / w) | 0;
    if (x < dx0) dx0 = x; if (x > dx1) dx1 = x; if (y < dy0) dy0 = y; if (y > dy1) dy1 = y;
  };
  let tip: [number, number] | null = null;

  const fadeOf = (st: Step, now: number) => {
    if (!st.correction) return 0;
    if (keep) return 1;
    const end = st.start + st.duration;
    return now <= end ? 1 : Math.max(0, 1 - (now - end) / FADE);
  };

  const advance = (now: number) => {
    tip = null;
    plan.steps.forEach((st, k) => {
      if (st.start > now) return;
      const s = st.segment, a = offs[s]!, b = offs[s + 1]!;
      const p = Math.min(1, (now - st.start) / st.duration) * 4095;
      let j = a + done[k]!;
      const tint = st.correction ? TINT[st.correction.instant] : undefined;
      const f = fadeOf(st, now);
      while (j < b && orderPos[j]! <= p) { show(order[j]!, tint, f); touch(order[j]!); j++; }
      if (p < 4095 && j > a) { const i = order[j - 1]!; tip = [i % w, (i / w) | 0]; }
      done[k] = j - a;
      // a correction that is still changing colour: repaint what is drawn of it
      if (tint && !keep && f > 0 && f < 1) for (let m = a; m < j; m++) { show(order[m]!, tint, f); touch(order[m]!); }
      if (tint && !keep && f === 0 && done[k]! > 0 && now - st.start - st.duration < FADE + 400)
        for (let m = a; m < j; m++) { show(order[m]!); touch(order[m]!); }
    });
    if (dx1 >= 0) g.putImageData(img, 0, 0, dx0, dy0, dx1 - dx0 + 1, dy1 - dy0 + 1);
    dx0 = w; dy0 = h; dx1 = -1; dy1 = -1;
    return tip;
  };

  const seek = (to: number) => {
    to = Math.max(0, Math.min(to, plan.total));
    if (to < time) reset();
    time = to;
    return advance(time);
  };
  const again = (at: number) => { reset(); time = 0; seek(at); };

  reset();
  seek(0);
  return {
    timeline: t, canvas, seek,
    get plan() { return plan; },
    get time() { return time; },
    setSpeed(v) { const frac = time / plan.total; speed = v; plan = schedule(t, speed); again(frac * plan.total); },
    setGhost(v) { ghost = v; again(time); },
    setKeep(v) { keep = v; again(time); },
  };
}
