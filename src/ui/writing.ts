/**
 * The 4D view of a manuscript with `writing` in its data file: the model in three dimensions, and time. The passage is
 * written again on its leaf; the next stages move the camera to what came after it, for example a letter.
 */
import * as THREE from "three";
import type { Box, Lang, Manuscript, Piece, Writing } from "../model/manuscript";
import type { ManuscriptScene } from "../scene/scene";
import type { Step } from "../timelapse/schedule";
import { loadWriter, type Writer } from "../timelapse/writer";
import { h } from "./dom";

const TEXTS = {
  da: {
    play: "Afspil", pause: "Pause", again: "Igen", restart: "Forfra", time: "Tid", speed: "Fart", close: "Luk 4D-visning",
    next: "Næste stadie", back: "Forrige stadie", stage: (n: number, of: number) => `Stadie ${n} af ${of}`,
    loading: "Henter skrivningen …", failed: "Skrivningen kunne ikke hentes. Kontrollér forbindelsen, og prøv igen.",
    writing: "skriver", done: "færdig", kind: { strike: "streger ud", add: "føjer til", retrace: "trækker op" },
    when: { true: "før sætningen var færdig", false: "efter at sætningen var færdig", unknown: "på et uvist tidspunkt" },
    keys: "Rettelserne får en farve, mens de skrives:",
    colour: { true: "blå", false: "rød", unknown: "violet" },
    how: "Blækket er faksimilens eget. Rækkefølgen af ord og rettelser følger opmærkningen i manus-data; rækkefølgen inden i et ord er beregnet, ikke iagttaget. Farten siger intet om, hvor hurtigt Andersen skrev.",
  },
  en: {
    play: "Play", pause: "Pause", again: "Again", restart: "Start over", time: "Time", speed: "Speed", close: "Close 4D view",
    next: "Next stage", back: "Previous stage", stage: (n: number, of: number) => `Stage ${n} of ${of}`,
    loading: "Loading the writing …", failed: "The writing could not be loaded. Check your connection and try again.",
    writing: "writing", done: "finished", kind: { strike: "crossing out", add: "adding", retrace: "tracing over" },
    when: { true: "before the sentence was finished", false: "after the sentence was finished", unknown: "at an unknown time" },
    keys: "Each correction is coloured while it is written:",
    colour: { true: "blue", false: "red", unknown: "violet" },
    how: "The ink is the facsimile’s own. The order of words and corrections follows the mark-up in manus-data; the order within a word is computed, not observed. The speed says nothing about how fast Andersen wrote.",
  },
};
const SPEEDS = [25, 50, 100, 200, 400];

export class WritingView {
  /** The button over the model that opens the view. */
  readonly invite: HTMLButtonElement;
  active = false;
  private stage = 0;
  /** How many leaves were turned before the view opened; closing goes back there. */
  private before = 0;
  private writer: Writer | null = null;
  private loading: Promise<void> | null = null;
  private failed = false;
  private playing = false;
  private speed = 100;
  private frame = 0;
  private wait = 0;
  private page = document.createElement("canvas");
  private texture: THREE.CanvasTexture;
  private photo: HTMLImageElement | null = null;
  private tip: [number, number] | null = null;
  private play = h("button", { type: "button", "data-action": "4d-play", onclick: () => this.toggle() });
  private slider = h("input", { type: "range", min: "0", max: "1", step: "1", value: "0" });
  private clock = h("span", {});
  private doing = h("p", { class: "mv-doing", "aria-live": "polite" });

  private w: Writing;
  constructor(private m: Manuscript, private scene: ManuscriptScene, private base: string, private lang: () => Lang, private rebuild: () => void) {
    this.w = m.writing!;
    this.invite = h("button", { type: "button", class: "mv-4d", "data-action": "4d", hidden: true, onclick: () => this.open() });
    this.texture = new THREE.CanvasTexture(this.page);
    this.texture.colorSpace = THREE.SRGBColorSpace;
    this.texture.anisotropy = 8;
    this.slider.oninput = () => { this.setPlaying(false); this.seek(Number(this.slider.value)); };
  }

  private get t() { return TEXTS[this.lang()]; }
  private piece(id: string): Piece { return this.m.pieces.find((p) => p.id === id)!; }
  private bounds(p: Piece): Box {
    const xs = p.outline.map((q) => q[0]), ys = p.outline.map((q) => q[1]);
    return [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  }
  /** A rectangle [x0, y0, x1, y1] on the full photograph, in mm on the leaf that is written. */
  private onLeaf([x0, y0, x1, y1]: Box): Box {
    const [cx, cy, cw, ch] = this.w.crop, [a, b, c, d] = this.bounds(this.piece(this.w.piece));
    const x = (v: number) => a + ((v - cx) / cw) * (c - a), y = (v: number) => b + ((v - cy) / ch) * (d - b);
    return [Math.max(a, x(x0)), Math.max(b, y(y0)), Math.min(c, x(x1)), Math.min(d, y(y1))];
  }

  open(): void {
    if (this.active) return;
    this.active = true;
    this.scene.locked = true;
    this.before = this.scene.state.position;
    this.scene.openAt(this.w.piece);
    this.go(0);
    (this.play as HTMLElement).focus({ preventScroll: true });
  }

  close(): void {
    this.stop();
    this.active = false;
    this.scene.locked = false;
    this.scene.setFront(this.w.piece, null);
    this.scene.openAfter(this.before);
    this.scene.focus(null);
    this.rebuild();
    this.invite.focus({ preventScroll: true });
  }

  dispose(): void { this.stop(); this.texture.dispose(); }

  private stop(): void { window.clearTimeout(this.wait); this.setPlaying(false); }

  private go(stage: number): void {
    this.stop();
    this.stage = stage;
    const s = this.w.stages[stage]!, leaf = this.bounds(this.piece(this.w.piece)), other = this.bounds(this.piece(s.piece));
    this.rebuild();
    if (s.mark) this.scene.focus([Math.min(leaf[0], other[0]), Math.min(leaf[1], other[1]), Math.max(leaf[2], other[2]), Math.max(leaf[3], other[3])]);
    else if (s.write && this.writer) this.focusPassage();
    else this.scene.focus(other);
    this.load().then(() => {
      if (!this.active || this.stage !== stage) return;
      if (s.write) {
        this.focusPassage();
        this.seek(0);
        // let the camera arrive first; with reduced motion the passage stands finished until the reader starts it
        if (matchMedia("(prefers-reduced-motion: reduce)").matches) this.seek(this.writer!.plan.total);
        else this.wait = window.setTimeout(() => this.setPlaying(true), 900);
      } else this.seek(this.writer!.plan.total);
    }, () => {});
  }

  private focusPassage(): void {
    const [x, y, w, h] = this.writer!.timeline.region;
    this.scene.focus(this.onLeaf([x, y, x + w, y + h]));
  }

  private load(): Promise<void> {
    return this.loading ??= (async () => {
      const photo = new Image();
      photo.crossOrigin = "anonymous";
      photo.src = new URL(this.piece(this.w.piece).front.image, this.base).href;
      const [writer] = await Promise.all([loadWriter(new URL(this.w.timeline, this.base).href, { speed: this.speed }), photo.decode()]);
      this.writer = writer;
      this.photo = photo;
      this.page.width = photo.naturalWidth;
      this.page.height = photo.naturalHeight;
      this.slider.max = String(Math.round(writer.plan.total));
      this.failed = false;
    })().catch((error) => {
      console.error(error);
      this.loading = null;
      this.failed = true;
      this.doing.textContent = this.t.failed;
      throw error;
    });
  }

  private seek(to: number): void {
    const writer = this.writer;
    if (!writer) return;
    this.tip = writer.seek(to);
    this.draw();
    this.slider.value = String(Math.round(writer.time));
    const time = (ms: number) => { const s = Math.round(ms / 1000); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, "0")}`; };
    this.clock.textContent = `${time(writer.time)} / ${time(writer.plan.total)}`;
    this.label();
  }

  /** The leaf as it is now: the photograph, the passage as written so far, the pen, and the marked passage. */
  private draw(): void {
    const writer = this.writer!, g = this.page.getContext("2d")!, [cx, cy, cw, ch] = this.w.crop;
    const k = this.page.width / cw, [x, y, w, h] = writer.timeline.region;
    g.setTransform(1, 0, 0, 1, 0, 0);
    g.drawImage(this.photo!, 0, 0, this.page.width, this.page.height);
    g.setTransform(k, 0, 0, this.page.height / ch, -cx * k, -cy * (this.page.height / ch));
    g.drawImage(writer.canvas, x, y, w, h);
    if (this.tip) {
      const [px, py] = [x + this.tip[0], y + this.tip[1]];
      for (const [r, colour] of [[9, "rgba(255,255,255,.6)"], [4, "#1f1b17"]] as const) {
        g.beginPath(); g.arc(px, py, r, 0, Math.PI * 2); g.fillStyle = colour; g.fill();
      }
    }
    const s = this.w.stages[this.stage]!;
    if (s.mark && this.w.mark) {
      const [x0, y0, x1, y1] = this.w.mark;
      g.lineWidth = 7; g.strokeStyle = "#d60000";
      g.fillStyle = "rgba(214,0,0,.08)";
      g.fillRect(x0, y0, x1 - x0, y1 - y0);
      g.strokeRect(x0, y0, x1 - x0, y1 - y0);
    }
    this.texture.needsUpdate = true;
    this.scene.setFront(this.w.piece, this.texture);
  }

  private label(): void {
    const writer = this.writer, t = this.t;
    if (!writer) { this.doing.textContent = this.failed ? t.failed : t.loading; return; }
    if (!this.w.stages[this.stage]!.write) { this.doing.textContent = ""; return; }
    const now = writer.time, step: Step | undefined = writer.plan.steps.find((s) => s.start <= now && now < s.start + s.duration);
    const c = step?.correction;
    const text = c ? `${t.kind[c.kind]} (${t.colour[c.instant]}): ${t.when[c.instant]}` : step ? t.writing : now >= writer.plan.total - 1 ? t.done : "";
    if (this.doing.textContent !== text) this.doing.textContent = text;
  }

  private toggle(): void {
    if (!this.writer) { this.load().then(() => this.go(this.stage), () => {}); return; }
    window.clearTimeout(this.wait);
    if (!this.playing && this.writer.time >= this.writer.plan.total) this.seek(0);
    this.setPlaying(!this.playing);
  }

  private setPlaying(on: boolean): void {
    cancelAnimationFrame(this.frame);
    this.playing = on;
    const t = this.t, done = !!this.writer && this.writer.time >= this.writer.plan.total;
    this.play.textContent = on ? t.pause : done ? t.again : t.play;
    if (!on) return;
    let last = performance.now();
    const step = (ts: number) => {
      const writer = this.writer!;
      this.seek(writer.time + Math.max(0, Math.min(ts - last, 100)));
      last = ts;
      if (writer.time >= writer.plan.total) { this.setPlaying(false); return; }
      this.frame = requestAnimationFrame(step);
    };
    this.frame = requestAnimationFrame(step);
  }

  /** The buttons under the model. */
  controls(): HTMLElement[] {
    const t = this.t, s = this.w.stages[this.stage]!, next = this.w.stages[this.stage + 1], prev = this.w.stages[this.stage - 1];
    const button = (key: string, text: string, action: () => void) => h("button", { type: "button", "data-action": key, onclick: action }, text);
    const groups: HTMLElement[] = [];
    if (s.write) {
      this.play.textContent = this.playing ? t.pause : t.play;
      this.slider.setAttribute("aria-label", t.time);
      const speed = h("select", {}, ...SPEEDS.map((v) => h("option", { value: String(v) }, String(v))));
      speed.value = String(this.speed);
      speed.onchange = () => {
        this.speed = Number(speed.value);
        this.writer?.setSpeed(this.speed);
        if (this.writer) { this.slider.max = String(Math.round(this.writer.plan.total)); this.seek(this.writer.time); }
      };
      groups.push(h("div", { class: "mv-group" }, this.play, button("4d-restart", t.restart, () => { this.stop(); this.seek(0); this.setPlaying(true); })),
        h("div", { class: "mv-scrub" }, this.slider, this.clock), h("label", {}, `${t.speed} `, speed));
    }
    groups.push(h("div", { class: "mv-group" },
      ...(prev ? [button("4d-back", `← ${prev.title[this.lang()]}`, () => this.go(this.stage - 1))] : []),
      ...(next ? [button("4d-next", `${t.next}: ${next.title[this.lang()]} →`, () => this.go(this.stage + 1))] : []),
      ...(s.also ? [button("4d-also", s.also.label[this.lang()], () => this.scene.focus(this.bounds(this.piece(s.also!.piece))))] : []),
      button("4d-close", t.close, () => this.close())));
    return groups;
  }

  /** The explanation beside the model. */
  panel(): HTMLElement[] {
    const t = this.t, lang = this.lang(), s = this.w.stages[this.stage]!;
    this.label();
    return [
      h("h1", {}, this.w.title[lang]),
      h("p", { class: "mv-flag" }, `${this.w.invite[lang]} · ${t.stage(this.stage + 1, this.w.stages.length)}`),
      h("h2", {}, s.title[lang]),
      ...s.text[lang].split("\n\n").map((x) => h("p", {}, x)),
      ...(s.write ? [this.doing, h("p", { class: "mv-flag" }, t.keys), h("ul", { class: "mv-keys" },
        ...(["true", "false", "unknown"] as const).map((k) => h("li", {}, `${t.colour[k]}: ${t.when[k]}`))), h("p", { class: "mv-credit" }, t.how)] : []),
      ...(this.m.about?.credit ? [h("p", { class: "mv-credit" }, this.m.about.credit[lang])] : []),
    ];
  }
}
