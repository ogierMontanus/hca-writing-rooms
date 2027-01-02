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
import { reading } from "./schedule";
import { loadWriter } from "./writer";

const params = new URLSearchParams(location.search);
const work = (params.get("work") ?? "keiserens-nye-klaeder").replace(/[^a-z0-9-]/g, "");
const num = (name: string, fallback: number, lo: number, hi: number) => {
  const v = Number(params.get(name));
  return params.has(name) && Number.isFinite(v) ? Math.min(Math.max(v, lo), hi) : fallback;
};

const $ = <T extends HTMLElement>(sel: string) => document.querySelector(sel) as T;

async function start() {
  const base = `timelapse/${work}/`;
  const writer = await loadWriter(base, { speed: num("speed", 50, 5, 1000), ghost: num("opacity", 0.2, 0, 1), keep: params.get("colour") === "1" });
  const t = writer.timeline;
  const [, , w, h] = t.region;
  document.title = `Skrive-timelapse: ${t.title}`;
  $("#title").textContent = t.title;
  $("#source").textContent = t.source;
  $<HTMLAnchorElement>("#facs-link").href = `${t.iiif}${t.facs}/full/full/0/default.jpg`;

  const canvas = $<HTMLCanvasElement>("#page"), pen = $<HTMLCanvasElement>("#pen");
  for (const c of [canvas, pen]) { c.width = w; c.height = h; }
  $(".tl-sheet").style.aspectRatio = `${w} / ${h}`;
  const g = canvas.getContext("2d")!, gp = pen.getContext("2d")!;
  let speed = num("speed", 50, 5, 1000);
  let playing = false, last = 0;

  const paint = (tip: [number, number] | null) => {
    g.drawImage(writer.canvas, 0, 0);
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
  };
  const seek = (to: number) => {
    paint(writer.seek(to));
    caption(writer.time);
    slider.value = String(Math.round(writer.time));
    clock.textContent = `${fmt(writer.time)} / ${fmt(writer.plan.total)}`;
  };

  // reading text below the facsimile
  const text = $("#text");
  let lastCaption = "";
  const caption = (now: number) => {
    const words = reading(t, writer.plan.steps, now);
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
    const now_ = writer.plan.steps.find((st) => st.start <= now && now < st.start + st.duration);
    $("#doing").textContent = now_?.correction ? now_.correction.label : now_ ? "skriver" : now >= writer.plan.total - 1 ? "færdig" : "";
  };

  const fmt = (ms: number) => {
    const s = Math.round(ms / 1000);
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`;
  };

  const playBtn = $<HTMLButtonElement>("#play"), slider = $<HTMLInputElement>("#scrub"), clock = $("#clock");
  slider.max = String(Math.round(writer.plan.total));
  const setPlaying = (on: boolean) => {
    playing = on;
    playBtn.textContent = on ? "Pause" : writer.time >= writer.plan.total ? "Igen" : "Afspil";
    playBtn.setAttribute("aria-pressed", String(on));
    if (on) { last = performance.now(); requestAnimationFrame(frame); }
  };
  const frame = (ts: number) => {
    if (!playing) return;
    const dt = Math.min(ts - last, 100);
    last = ts;
    seek(writer.time + dt);
    if (writer.time >= writer.plan.total) { setPlaying(false); return; }
    requestAnimationFrame(frame);
  };
  playBtn.onclick = () => {
    if (!playing && writer.time >= writer.plan.total) seek(0);
    setPlaying(!playing);
  };
  $<HTMLButtonElement>("#restart").onclick = () => { seek(0); setPlaying(true); };
  slider.oninput = () => seek(Number(slider.value));

  const speedSel = $<HTMLSelectElement>("#speed");
  if (![...speedSel.options].some((o) => Number(o.value) === speed)) speedSel.add(new Option(String(speed), String(speed)));
  speedSel.value = String(speed);
  speedSel.onchange = () => {
    speed = Number(speedSel.value);
    writer.setSpeed(speed);
    slider.max = String(Math.round(writer.plan.total));
    seek(writer.time);
  };
  const ghostIn = $<HTMLInputElement>("#ghost");
  ghostIn.value = String(num("opacity", 0.2, 0, 1));
  ghostIn.oninput = () => { writer.setGhost(Number(ghostIn.value)); seek(writer.time); };
  const keepIn = $<HTMLInputElement>("#keep");
  keepIn.checked = params.get("colour") === "1";
  keepIn.onchange = () => { writer.setKeep(keepIn.checked); seek(writer.time); };
  document.addEventListener("keydown", (e) => {
    if (e.target instanceof HTMLInputElement || e.target instanceof HTMLSelectElement) return;
    if (e.key === " ") { e.preventDefault(); playBtn.click(); }
    if (e.key === "ArrowRight") seek(writer.time + 5000);
    if (e.key === "ArrowLeft") seek(writer.time - 5000);
  });

  seek(0);
  $("#status").hidden = true;
  $("#stage").classList.add("ready");
  if (params.get("autoplay") !== "0") setPlaying(true);
  // for tests: jump to a time and read what is shown
  Object.assign(window, { timelapse: { seek, plan: () => writer.plan, time: () => writer.time, pause: () => setPlaying(false) } });
}

start().catch((e) => {
  const s = $("#status");
  s.hidden = false;
  s.textContent = `Timelapsen kunne ikke indlæses: ${(e as Error).message}`;
  console.error(e);
});
