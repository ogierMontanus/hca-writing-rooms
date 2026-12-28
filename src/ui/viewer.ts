import da from "../i18n/da.json";
import en from "../i18n/en.json";
import { loadManuscript, type Lang, type Manuscript, type Piece, type Text, type View } from "../model/manuscript";
import { ManuscriptScene } from "../scene/scene";
import { h } from "./dom";
import "./viewer.css";

const TEXTS: Record<Lang, typeof da> = { da, en };

export interface ViewerOptions {
  manuscriptUrl: string;
  lang?: Lang;
  /** Adds a close button and lets Escape close the viewer. For use inside another page. */
  closable?: boolean;
}

/** The complete viewer: 3D scene, controls and explanation. Dispatches "close" and "languagechange". */
export class ManuscriptViewer extends EventTarget {
  readonly ready: Promise<void>;
  scene: ManuscriptScene | null = null;
  private m: Manuscript | null = null;
  private lang: Lang;
  private marked = false;
  private plain = false;
  private highlight: string | null = null;
  private hovered: string | null = null;
  private failed: string[] = [];
  private loading = true;
  private gone = false;
  private opener: Element | null = null;

  private stage = h("div", { class: "mv-stage", tabindex: "0", role: "application" });
  private tip = h("p", { class: "mv-tip", hidden: true });
  private message = h("p", { class: "mv-message", role: "alert" });
  private status = h("p", { class: "mv-status", role: "status" });
  private bar = h("div", { class: "mv-bar" });
  private panel = h("aside", { class: "mv-panel" });
  private root = h("section", { class: "mv" });
  private buttons = new Map<string, HTMLButtonElement>();

  constructor(container: HTMLElement, private options: ViewerOptions) {
    super();
    this.lang = options.lang ?? "da";
    this.root.append(h("div", { class: "mv-main" }, this.stage, h("div", { class: "mv-foot" }, this.status, this.bar)), this.panel);
    this.stage.append(this.message, this.tip);
    this.message.textContent = this.t.loading;
    this.root.addEventListener("keydown", this.key);
    container.append(this.root);
    this.ready = this.load();
  }

  private get t() { return TEXTS[this.lang]; }
  private say = (text: Text) => text[this.lang];

  private async load(): Promise<void> {
    try {
      const url = new URL(this.options.manuscriptUrl, document.baseURI).href;
      const m = await loadManuscript(url);
      if (this.gone) return;
      this.m = m;
      await new Promise<void>((done) => {
        this.scene = new ManuscriptScene(m, this.stage, url, {
          change: () => this.refresh(),
          hover: (id) => { if (id !== this.hovered) { this.hovered = id; this.refresh(); } },
          select: () => this.stage.focus({ preventScroll: true }),
        }, () => { this.loading = false; this.refresh(); done(); }, (failedUrl) => { this.failed.push(failedUrl); this.refresh(); });
      });
      if (this.gone) return;
      this.build();
    } catch (error) {
      console.error(error);
      this.loading = false;
      this.message.textContent = this.t.error;
      this.message.hidden = false;
      throw error;
    }
  }

  // --- public ------------------------------------------------------------------------------------------------

  open(): void {
    this.opener = document.activeElement;
    this.root.hidden = false;
    this.stage.focus({ preventScroll: true });
    this.scene?.invalidate();
  }
  close(): void {
    if (this.root.hidden) return;
    this.root.hidden = true;
    if (this.opener instanceof HTMLElement) this.opener.focus();
    this.dispatchEvent(new Event("close"));
  }
  dispose(): void {
    this.gone = true;
    this.scene?.dispose();
    this.root.remove();
  }
  setLanguage(lang: Lang): void {
    if (lang === this.lang) return;
    this.lang = lang;
    this.build();
    this.buttons.get("language")?.focus();
    this.dispatchEvent(new Event("languagechange"));
  }
  get language(): Lang { return this.lang; }

  setMarked(on: boolean): void { this.marked = on; this.scene?.setMarked(on); this.refresh(); }
  setPlain(on: boolean): void { this.plain = on; this.scene?.setPlain(on); this.refresh(); }
  /** Marks one kind of edit, and turns to the section that carries it. */
  setHighlight(id: string | null): void {
    const all = this.m?.pieces.flatMap((p) => (p.highlights ?? []).map((x) => ({ p, x }))) ?? [];
    for (const { x } of all) this.scene?.setHighlight(x.id, x.id === id);
    this.highlight = id;
    const found = all.find(({ x }) => x.id === id);
    if (found) this.scene?.show(found.p.id, found.x.side === "back");
    this.refresh();
  }
  show(view: View): void {
    this.setMarked(view.marked ?? false);
    this.setHighlight(view.highlight ?? null);
    this.scene?.show(view.piece, view.lifted);
  }

  // --- interface ---------------------------------------------------------------------------------------------

  private button(key: string, text: string, action: () => void, extra: Record<string, string> = {}): HTMLButtonElement {
    const b = h("button", { type: "button", ...extra, "data-action": key, onclick: action }, text);
    this.buttons.set(key, b);
    return b;
  }

  /** Writes all texts anew; called at the start and when the language changes. */
  private build(): void {
    const { m, scene, t } = this;
    if (!m || !scene) return;
    const other: Lang = this.lang === "da" ? "en" : "da";
    this.root.lang = this.lang;
    this.root.setAttribute("aria-label", this.say(m.title));
    this.stage.setAttribute("aria-label", t.viewLabel);
    this.buttons.clear();

    const lifts = scene.state.pasted.map((p) => {
      const b = this.button(`lift:${p.id}`, "", () => scene.lift(p.id));
      b.addEventListener("focus", () => scene.setPointed([p.id]));
      b.addEventListener("blur", () => scene.setPointed([]));
      return b;
    });
    const highlights = m.pieces.flatMap((p) => p.highlights ?? []).map((x) =>
      this.button(`highlight:${x.id}`, this.say(x.label), () => this.setHighlight(this.highlight === x.id ? null : x.id), { class: "mv-toggle mv-blue" }));
    this.bar.replaceChildren(
      h("div", { class: "mv-group" }, this.button("previous", t.previous, () => scene.turn(-1)), this.button("next", t.next, () => scene.turn(1)), ...lifts),
      h("div", { class: "mv-group" }, this.button("mark", t.mark, () => this.setMarked(!this.marked), { class: "mv-toggle" }), ...highlights,
        this.button("plain", t.plain, () => this.setPlain(!this.plain), { class: "mv-toggle" })),
      h("div", { class: "mv-group" }, this.button("zoom-in", "+", () => scene.zoom(1.3), { "aria-label": t.zoomIn, title: t.zoomIn }),
        this.button("zoom-out", "−", () => scene.zoom(1 / 1.3), { "aria-label": t.zoomOut, title: t.zoomOut }),
        this.button("reset", t.reset, () => scene.resetView()),
        this.button("language", TEXTS[other].language, () => this.setLanguage(other), { lang: other }),
        ...(this.options.closable ? [this.button("close", t.close, () => this.close())] : [])),
    );

    const a = m.about, all = (texts: Text[]) => texts.map((x) => h("p", {}, this.say(x)));
    this.panel.setAttribute("aria-label", t.panelTitle);
    this.panel.replaceChildren(
      h("h1", {}, this.say(a?.work ?? m.title)), h("p", { class: "mv-shelfmark" }, m.shelfmark), ...all(a?.paragraphs ?? []),
      ...(a?.stages.length ? [h("h2", {}, t.stages), h("ol", { class: "mv-stages" }, ...a.stages.map((s, i) => {
        const li = h("li", {}, h("h3", {}, this.say(s.title)), h("p", { class: "mv-place" }, this.say(s.place)), h("p", {}, this.say(s.text)));
        const entries = m.pieces.flatMap((p) => p.highlights ?? []).find((x) => x.id === s.show?.highlight)?.entries;
        if (entries) li.append(h("p", { class: "mv-entries", lang: "da" }, entries.map((e) => `”${e.text}”`).join(", ")));
        if (s.show) li.append(this.button(`stage:${i}`, t.showStage, () => this.show(s.show!), { "aria-label": `${t.showStage}: ${this.say(s.title)}` }));
        return li;
      }))] : []),
      h("h2", {}, t.pieces),
      ...m.pieces.map((p) => h("div", { class: "mv-piece", "data-piece": p.id }, h("h3", {}, this.say(p.label)), h("p", { class: "mv-size" }, this.size(p)),
        ...(p.description ? all([p.description]) : []))),
      ...all(a?.notes ?? []),
      ...(a?.more ? [h("p", {}, `${this.say(a.more.text)} `, h("a", { href: a.more.url }, a.more.label))] : []),
      ...(a?.credit ? [h("p", { class: "mv-credit" }, this.say(a.credit))] : []),
    );
    this.refresh();
  }

  private size(p: Piece): string {
    const d = p.documentedSize;
    if (!d) return "";
    const range = ([a, b]: [number, number]) => (a === b ? `${a}` : `${a}–${b}`);
    return `${range(d.width)} × ${range(d.height)} ${this.t.sizeUnit}`;
  }

  /** Brings buttons and messages in line with the state. Runs on every frame of a movement. */
  private refresh(): void {
    const { m, scene, t } = this;
    if (!m || !scene) return;
    this.message.hidden = !this.loading && !this.failed.length;
    setText(this.message, this.failed.length ? t.imageError + this.failed.map((u) => u.split("/").pop()).join(", ") : t.loading);
    if (!this.buttons.size) return;

    const s = scene.state, open = s.reachable(), focused = document.activeElement;
    const enable = (key: string, on: boolean) => {
      const b = this.buttons.get(key)!;
      if (b.getAttribute("aria-disabled") !== String(!on)) b.setAttribute("aria-disabled", String(!on));
    };
    enable("previous", s.canTurn(-1)); enable("next", s.canTurn(1));
    for (const p of s.pasted) {
      const b = this.buttons.get(`lift:${p.id}`)!, there = open.includes(p);
      const text = s.goal(p.id) ? t.lower : t.lift;
      setText(b, open.length > 1 ? `${text}: ${this.say(p.label)}` : text);
      if (b.hidden === there) {
        b.hidden = !there;
        if (!there && focused === b) this.stage.focus({ preventScroll: true });
      }
    }
    const press = (key: string, on: boolean) => this.buttons.get(key)?.setAttribute("aria-pressed", String(on));
    press("mark", this.marked); press("plain", this.plain);
    for (const x of m.pieces.flatMap((p) => p.highlights ?? [])) press(`highlight:${x.id}`, this.highlight === x.id);

    if (s.atRest) {
      const pages = [[s.leaves[s.position - 1], t.verso], [s.leaves[s.position], t.recto]] as const;
      setText(this.status, [
        pages.flatMap(([leaf, side]) => (leaf ? [`${this.say(leaf.label)}, ${side}`] : [])).join(" · "),
        ...open.map((p) => `${this.say(p.label)}: ${s.goal(p.id) ? t.lifted : t.down}`),
      ].join(". "));
    }
    const name = m.pieces.find((p) => p.id === this.hovered);
    const tip = name ? this.say(name.label) : t.hint;
    this.tip.hidden = this.loading;
    setText(this.tip, tip);
    for (const el of this.panel.querySelectorAll<HTMLElement>("[data-piece]")) el.classList.toggle("is-hovered", el.dataset.piece === this.hovered);
    scene.setPointed([...(name ? [name.id] : []), ...(focused instanceof HTMLElement && focused.dataset.action?.startsWith("lift:") ? [focused.dataset.action.slice(5)] : [])]);
  }

  private key = (e: KeyboardEvent) => {
    const s = this.scene;
    if (!s || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Escape" && this.options.closable) { this.close(); return; }
    if (this.panel.contains(e.target as Node)) return;    // arrow keys scroll the text there
    const open = s.state.reachable();
    if (e.key === "ArrowRight") s.turn(1);
    else if (e.key === "ArrowLeft") s.turn(-1);
    else if (e.key === "ArrowUp") { const p = open.find((q) => !s.state.goal(q.id)); if (p) s.lift(p.id, true); }
    else if (e.key === "ArrowDown") { const p = open.findLast((q) => s.state.goal(q.id)); if (p) s.lift(p.id, false); }
    else if (e.key === "+") s.zoom(1.3);
    else if (e.key === "-") s.zoom(1 / 1.3);
    else return;
    e.preventDefault();
  };
}

function setText(el: HTMLElement, text: string): void { if (el.textContent !== text) el.textContent = text; }
