import { createManuscriptViewer, type ManuscriptViewer } from "../index";
import { loadCatalogue, manuscriptUrl, type CatalogueEntry } from "../model/catalogue";
import type { Lang, Text } from "../model/manuscript";
import { h } from "../ui/dom";
import "../ui/viewer.css";
import "./rooms.css";
import { EVIDENCE_COLOUR, RoomScene } from "./room-scene";
import { showGallery, showReading } from "./gallery";
import { ROOM_TEXTS } from "./texts";
import type { Evidence, Photo, RoomDef } from "./types";

/** A room with its controls and explanation. Dispatches "leave", "languagechange" and "manuscriptchange". */
export class RoomViewer extends EventTarget {
  readonly ready: Promise<void>;
  scene: RoomScene | null = null;
  manuscript: ManuscriptViewer | null = null;
  private chosen: string | null = null;
  private hovered: string | null = null;
  private atDesk = false;
  private evidence = false;
  private rest = 0;
  private failed: string | null = null;
  private stage = h("div", { class: "mv-stage", tabindex: "0", role: "application" });
  private tip = h("p", { class: "mv-tip" });
  private message = h("p", { class: "mv-message", role: "alert" });
  private card = h("div", { class: "rv-card", role: "status" });
  private legend = h("ul", { class: "rv-legend", hidden: true });
  private bar = h("div", { class: "mv-bar" });
  private panel = h("aside", { class: "mv-panel" });
  private root = h("section", { class: "mv" });
  private overlay = h("div", { class: "rv-overlay", hidden: true });
  private buttons = new Map<string, HTMLButtonElement>();
  private list: CatalogueEntry[] = [];
  private ms: CatalogueEntry | null = null;

  /** `ms` is the id of the manuscript to lay on the desk; the first in the list if it is not given or not known. */
  constructor(container: HTMLElement, private def: RoomDef, private lang: Lang, private wanted: string | null = null) {
    super();
    this.root.append(h("div", { class: "mv-main" }, this.stage, h("div", { class: "mv-foot" }, this.card, this.bar)), this.panel);
    this.stage.append(this.message, this.legend, this.tip);
    this.message.textContent = this.t.loading; this.tip.hidden = true;
    container.append(this.root, this.overlay);
    this.stage.addEventListener("keydown", this.key); this.stage.addEventListener("keyup", (e) => this.scene?.key(e.key, false));
    this.stage.addEventListener("blur", () => this.scene?.releaseKeys());
    this.ready = this.load();
  }
  get language(): Lang { return this.lang; }
  /** The manuscript on the desk. */
  get manuscriptId(): string | null { return this.ms?.id ?? null; }
  /** The manuscripts that can be chosen. */
  get manuscripts(): readonly CatalogueEntry[] { return this.list; }
  private get t() { return ROOM_TEXTS[this.lang]; }
  private say = (x: Text) => x[this.lang];

  private async load(): Promise<void> {
    await new Promise((r) => setTimeout(r));                // lets the message appear before the room is built
    try {
      this.list = await loadCatalogue();
      const ms = this.ms = this.list.find((e) => e.id === this.wanted) ?? this.list[0]!;
      await new Promise<void>((done) => {
        this.scene = new RoomScene(this.def, ms, this.stage, { select: (id) => this.select(id), hover: (id) => this.hover(id), read: () => this.showReading(), atDesk: (yes) => { this.atDesk = yes; if (yes) this.chosen = "manuscript"; this.refresh(); }, open: () => this.openManuscript() },
          done, (url) => { this.failed = url; });
      });
      this.message.hidden = !this.failed; if (this.failed) this.message.textContent = this.t.imageError + this.failed.split("/").pop();
      this.build();
    } catch (e) { console.error(e); this.message.textContent = this.t.error; throw e; }
  }

  /** Names what the pointer is on. If it rests there, the box below follows; passing over things on the way to the box does not change it. */
  private hover(id: string | null): void {
    clearTimeout(this.rest);
    if (id && id !== this.chosen && this.scene && !this.scene.isShell(id)) this.rest = window.setTimeout(() => this.select(id), 350);
    if (id !== this.hovered) { this.hovered = id; this.refresh(); }
  }
  select(id: string): void { clearTimeout(this.rest); if (id !== this.chosen) { this.chosen = id; this.refresh(); } }
  private photos(): Photo[] { const thing = this.chosen && this.scene?.room.things.get(this.chosen)?.thing; return thing ? this.def.photos?.(thing) ?? [] : []; }
  /** Opens the photographs of the chosen thing. */
  showPhotos(): void {
    const photos = this.photos(), thing = this.scene?.room.things.get(this.chosen ?? "")?.thing;
    if (thing && photos.length) showGallery(this.root, this.say(thing.label), photos, this.lang, this.t.photoCredit);
  }
  showReading(): void { if (this.def.reading) showReading(this.root, this.def.reading, this.lang); }
  showSource(): void { showGallery(this.root, `${this.t.sources}: ${this.say(this.def.title)}`, this.def.pictures.photos, this.lang, this.say(this.def.pictures.credit)); }
  /** Selects a thing and walks over to it. */
  visit(id: string): void { this.select(id); this.scene?.lookAt(id); }
  setEvidence(on: boolean): void { this.evidence = on; this.scene?.setEvidence(on); this.refresh(); }
  setLanguage(lang: Lang): void {
    this.lang = lang; this.build(); this.buttons.get("language")?.focus(); this.dispatchEvent(new Event("languagechange"));
  }
  /** Lays another manuscript on the desk. The next time the manuscript is opened, it is this one. */
  chooseManuscript(id: string): void {
    const ms = this.list.find((e) => e.id === id);
    if (!ms || ms === this.ms || !this.scene || !this.overlay.hidden) return;
    this.ms = ms; this.manuscript?.dispose(); this.manuscript = null; this.overlay.replaceChildren();
    this.message.hidden = true;
    this.scene.layManuscript(ms, undefined, (url) => { this.message.hidden = false; this.message.textContent = this.t.imageError + url.split("/").pop(); });
    this.build(); this.bar.querySelector<HTMLSelectElement>('[data-action="choose"]')?.focus(); this.dispatchEvent(new Event("manuscriptchange"));
  }
  openManuscript(): void {
    if (!this.scene || !this.ms || !this.overlay.hidden) return;
    this.overlay.hidden = false; this.root.inert = true; this.scene.paused = true;
    if (!this.manuscript) {
      this.manuscript = createManuscriptViewer(this.overlay, { manuscriptUrl: manuscriptUrl(this.ms.id), lang: this.lang, closable: true });
      this.manuscript.ready.catch(() => {});
      this.manuscript.addEventListener("close", () => { this.overlay.hidden = true; this.root.inert = false; if (this.scene) { this.scene.paused = false; this.scene.invalidate(); } this.stage.focus({ preventScroll: true }); });
      this.manuscript.addEventListener("languagechange", () => { this.lang = this.manuscript!.language; this.build(); this.dispatchEvent(new Event("languagechange")); });
    }
    if (this.manuscript.language !== this.lang) this.manuscript.setLanguage(this.lang);
    this.manuscript.open();
  }
  dispose(): void { clearTimeout(this.rest); this.manuscript?.dispose(); this.scene?.dispose(); this.root.remove(); this.overlay.remove(); }

  private button(key: string, text: string, action: () => void, extra: Record<string, string> = {}): HTMLButtonElement {
    const b = h("button", { type: "button", ...extra, "data-action": key, onclick: action }, text); this.buttons.set(key, b); return b;
  }
  private build(): void {
    const { t, def, scene } = this; if (!scene) return;
    const other: Lang = this.lang === "da" ? "en" : "da", all = (x: Text[]) => x.map((p) => h("p", {}, this.say(p)));
    this.root.lang = this.lang; this.root.setAttribute("aria-label", this.say(def.title)); this.stage.setAttribute("aria-label", t.viewLabel); this.buttons.clear();
    const choose = this.list.length > 1 ? [h("select", { class: "rv-choose", "data-action": "choose", "aria-label": t.chooseMs, title: t.chooseMs, onchange: (e) => this.chooseManuscript((e.target as HTMLSelectElement).value) },
      ...this.list.map((m) => h("option", { value: m.id, selected: m === this.ms }, this.say(m.name))))] : [];
    this.bar.replaceChildren(
      h("div", { class: "mv-group" }, this.button("desk", t.toDesk, () => scene.goToDesk(), { class: "rv-main" }), this.button("open", t.openMs, () => this.openManuscript()), ...choose),
      h("div", { class: "mv-group" }, this.button("pictures", t.source1, () => this.showSource()), this.button("source", this.say(def.source.label), () => scene.jump(def.source)), this.button("start", t.start, () => scene.jump(def.start)), this.button("evidence", t.evidence, () => this.setEvidence(!this.evidence), { class: "mv-toggle" })),
      h("div", { class: "mv-group" }, this.button("all", t.all, () => this.dispatchEvent(new Event("leave"))), this.button("language", ROOM_TEXTS[other].language, () => this.setLanguage(other), { lang: other })));
    const kinds: Evidence[] = ["source", "guess", "added"];
    this.legend.replaceChildren(...kinds.map((k) => { const dot = h("span", { class: "rv-dot" }); dot.style.background = EVIDENCE_COLOUR[k]; return h("li", {}, dot, t[k]); }));
    this.panel.replaceChildren(
      h("h1", {}, this.say(def.title)), h("p", { class: "mv-shelfmark" }, this.say(def.place)), ...all(def.intro),
      ...(def.pictures.shown ? [h("h2", {}, t.sources), h("button", { type: "button", class: "rv-thumbs", "aria-label": t.source1, onclick: () => this.showSource() }, ...def.pictures.photos.map((p) => h("img", { src: p.src, alt: "" })))] : []), ...(def.pictures.shown ? all(def.sources) : []),
      h("h2", {}, t.things), h("p", {}, t.seeThing),
      h("ul", { class: "rv-things" }, ...[...scene.room.things.values()].map(({ thing }) => h("li", {}, this.button(`thing:${thing.id}`, this.say(thing.label), () => this.visit(thing.id)), ...(thing.evidence === "source" ? [] : [h("span", { class: "rv-mark" }, t[thing.evidence])])))),
      ...(def.pictures.shown ? [] : [h("h2", {}, t.sources), ...all(def.sources)]),
      h("p", { class: "mv-credit" }, t.copyright));
    this.refresh();
  }
  private refresh(): void {
    const { t, scene } = this; if (!scene || !this.buttons.size) return;
    const thing = this.chosen ? scene.room.things.get(this.chosen)?.thing : null, over = this.hovered ? scene.room.things.get(this.hovered)?.thing : null;
    const box = thing ? [h("strong", {}, this.say(thing.label)), h("span", { class: "rv-mark" }, t[thing.evidence]), ...(thing.note ? [h("span", { class: "rv-note" }, this.say(thing.note))] : [])] : [h("span", { class: "rv-note" }, this.say(this.def.place))], count = this.photos().length;
    const reading = thing && this.def.reading?.thing === thing.id ? this.def.reading : null;
    this.card.replaceChildren(...(reading ? [this.button("read", "", () => this.showReading())] : count ? [this.button("photos", "", () => this.showPhotos())] : box)); if (reading) this.buttons.get("read")!.append(...box, h("span", { class: "rv-photos" }, this.say(reading.button)));
    else if (count) this.buttons.get("photos")!.append(...box, h("span", { class: "rv-photos" }, t.photos(count)));
    this.tip.hidden = false; this.tip.textContent = over ? this.say(over.label) : this.atDesk ? (this.list.length > 1 ? t.atDeskChoose : t.atDesk) : t.hint;
    this.legend.hidden = !this.evidence;
    this.buttons.get("evidence")!.setAttribute("aria-pressed", String(this.evidence));
    for (const id of scene.room.things.keys()) { const b = this.buttons.get(`thing:${id}`)!; if (id === this.chosen) b.setAttribute("aria-current", "true"); else b.removeAttribute("aria-current"); }
  }
  private key = (e: KeyboardEvent) => {
    if (!this.scene || e.altKey || e.ctrlKey || e.metaKey) return;
    if (e.key === "Enter" && this.atDesk) { e.preventDefault(); this.openManuscript(); } else if (this.scene.key(e.key, true)) e.preventDefault();
  };
}
