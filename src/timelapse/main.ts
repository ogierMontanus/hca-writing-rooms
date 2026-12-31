/**
 * Writing timelapse: the ink of the facsimile appears stroke by stroke, in the order the TEI reconstructs.
 * Nothing is typed in a font: every pixel shown is a pixel of the photograph.
 *
 * timelapse.html?work=keiserens-nye-klaeder&speed=50&opacity=.2
 *   speed    pen speed; 50 is the default, 100 twice as fast
 *   opacity  how strongly the ink not yet written shows through, 0 to 1 (default .2)
 *   colour=1 keep the colours of the corrections (by default they fade to ink)
 */
import "./timelapse.css";
import { reading, schedule, type Step, type Timeline } from "./schedule";

const NONE = 255;
const BEFORE = 254;
/** How long a correction keeps its colour after it is drawn, ms of the timeline. */
const FADE = 2200;
const TINT: Record<string, [number, number, number]> = {
  true: [0, 0, 255],
  false: [255, 0, 0],
  unknown: [80, 68, 113],
};

const params = new URLSearchParams(location.search);
const work = (params.get("work") ?? "keiserens-nye-klaeder").replace(/[^a-z0-9-]/g, "");
const num = (name: string, fallback: number, lo: number, hi: number) => {
  const v = Number(params.get(name));
  return params.has(name) && Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : fallback;
};

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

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

async function start() {
  const base = `timelapse/${work}/`;
  const t: Timeline = await (await fetch(base + "timeline.json")).json();
  const [x0, y0, w, h] = t.region;
  document.title = `Skrive-timelapse: ${t.title}`;
  $("#title").textContent = t.title;
  $("#source").textContent = t.source;
  const facsUrl = `${t.iiif}${t.facs}/${x0},${y0},${w},${h}/full/0/default.jpg`;
  $<HTMLAnchorElement>("#facs-link").href = `${t.iiif}${t.facs}/full/full/0/default.jpg`;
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

  const canvas = $<HTMLCanvasElement>("#page"), pen = $<HTMLCanvasElement>("#pen");
  for (const c of [canvas, pen]) { c.width = w; c.height = h; }
  $(".tl-sheet").style.aspectRatio = `${w} / ${h}`;
  const g = canvas.getContext("2d")!, gp = pen.getContext("2d")!;
  const img = g.createImageData(w, h);
  const px = img.data;

  let ghost = num("opacity", 0.2, 0, 1);
  let speed = num("speed", 50, 5, 1000);
  let keep = params.get("colour") === "1";
  let plan = schedule(t, speed);
  let time = 0, playing = false, last = 0;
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
    gp.clearRect(0, 0, w, h);
    if (tip) {
      gp.beginPath();
      gp.arc(tip[0], tip[1], 7, 0, Math.PI * 2);
      gp.fillStyle = "rgba(255,255,255,.55)";
      gp.fill();
      gp.beginPath();
      gp.arc(tip[0], tip[1], 3.2, 0, Math.PI * 2);
      gp.fillStyle = "#1f1b17";
      gp.fill();
    }
    caption(now);
  };

  const seek = (to: number) => {
    to = Math.max(0, Math.min(to, plan.total));
    if (to < time) reset();
    time = to;
    advance(time);
    slider.value = String(Math.round(time));
    clock.textContent = `${fmt(time)} / ${fmt(plan.total)}`;
  };

  // reading text below the facsimile
  const text = $("#text");
  let lastCaption = "";
  const caption = (now: number) => {
    const words = reading(t, plan.steps, now);
    const html = words.map((wd, n) => {
      const esc = (s: string) => s.replace(/&/g, "&amp;").replace(/</g, "&lt;");
      let inner: string;
      if (wd.struck) {
        const [a, b] = wd.struck;
        inner = `${esc(wd.text.slice(0, a))}<del class="c-${wd.change}">${esc(wd.text.slice(a, b))}</del>${esc(wd.text.slice(b))}`;
      } else if (wd.added) {
        const [a, b] = wd.added;
        inner = `${esc(wd.text.slice(0, a))}<ins class="c-${wd.change}">${esc(wd.text.slice(a, b))}</ins>${esc(wd.text.slice(b))}`;
      } else if (wd.retraced) inner = `<mark class="c-${wd.change}">${esc(wd.text)}</mark>`;
      else inner = esc(wd.text);
      const next = words[n + 1];
      const sep = !next ? "" : next.paragraph ? "<br>" : wd.join ? "" : " ";
      return `<span class="w${wd.now ? " now" : ""}">${inner}</span>${sep}`;
    }).join("");
    if (html !== lastCaption) { text.innerHTML = html; lastCaption = html; }
    const now_ = plan.steps.find((st) => st.start <= now && now < st.start + st.duration);
    $("#doing").textContent = now_?.correction ? now_.correction.label : now_ ? "skriver" : now >= plan.total - 1 ? "færdig" : "";
  };

  const fmt = (ms: number) => {
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  const playBtn = $<HTMLButtonElement>("#play"), slider = $<HTMLInputElement>("#scrub"), clock = $("#clock");
  slider.max = String(Math.round(plan.total));
  const setPlaying = (on: boolean) => {
    playing = on;
    playBtn.textContent = on ? "Pause" : time >= plan.total ? "Igen" : "Afspil";
    playBtn.setAttribute("aria-pressed", String(on));
    if (on) { last = performance.now(); requestAnimationFrame(frame); }
  };
  const frame = (ts: number) => {
    if (!playing) return;
    const dt = Math.min(ts - last, 100);
    last = ts;
    seek(time + dt);
    if (time >= plan.total) { setPlaying(false); return; }
    requestAnimationFrame(frame);
  };
  playBtn.onclick = () => {
    if (!playing && time >= plan.total) seek(0);
    setPlaying(!playing);
  };
  $<HTMLButtonElement>("#restart").onclick = () => { seek(0); setPlaying(true); };
  slider.oninput = () => seek(Number(slider.value));

  const speedSel = $<HTMLSelectElement>("#speed");
  if (![...speedSel.options].some((o) => Number(o.value) === speed)) speedSel.add(new Option(String(speed), String(speed)));
  speedSel.value = String(speed);
  speedSel.onchange = () => {
    const frac = time / plan.total;
    speed = Number(speedSel.value);
    plan = schedule(t, speed);
    slider.max = String(Math.round(plan.total));
    reset();
    time = 0;
    seek(frac * plan.total);
  };
  const ghostIn = $<HTMLInputElement>("#ghost");
  ghostIn.value = String(ghost);
  ghostIn.oninput = () => { ghost = Number(ghostIn.value); const at = time; time = 0; reset(); seek(at); };
  const keepIn = $<HTMLInputElement>("#keep");
  keepIn.checked = keep;
  keepIn.onchange = () => { keep = keepIn.checked; const at = time; time = 0; reset(); seek(at); };
  document.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.key === " ") { e.preventDefault(); playBtn.click(); }
    if (e.key === "ArrowRight") seek(time + 5000);
    if (e.key === "ArrowLeft") seek(time - 5000);
  });

  reset();
  seek(0);
  $("#status").hidden = true;
  $("#stage").classList.add("ready");
  if (params.get("autoplay") !== "0") setPlaying(true);
  // for tests: jump to a time and read what is shown
  Object.assign(window, { timelapse: { seek, plan: () => plan, time: () => time, pause: () => setPlaying(false) } });
}

start().catch((e) => {
  const s = $("#status");
  s.hidden = false;
  s.textContent = `Timelapsen kunne ikke indlæses: ${(e as Error).message}`;
  console.error(e);
});
