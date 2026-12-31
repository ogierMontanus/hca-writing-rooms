/** The manuscripts on the entrance (title and number per work) and the two overviews, by work (#vaerker) and by collection (#samlinger). */
import { manuscriptUrl } from "../model/catalogue";
import type { Lang } from "../model/manuscript";
import { KINDS, loadOverview, type Collection, type Overview, type OverviewEntry, type Work } from "../model/overview";
import { h } from "../ui/dom";
import { ROOM_TEXTS } from "./texts";

/** A collection with more than this many manuscripts gets a filter menu. */
export const FILTER_FROM = 6;
const MAX_STACK = 6;
/** More works than this in a collection's filter menu: a drop-down instead of buttons. */
const MAX_CHIPS = 8;

const msLink = (lang: Lang, id: string) => `manuscript.html?${lang === "en" ? "lang=en&" : ""}ms=${id}`;
const external = (href: string, text: string, lang: Lang, cls = "go") =>
  h("a", { href, target: "_blank", rel: "noopener", class: cls, title: ROOM_TEXTS[lang].newTab }, text, h("span", { class: "ov-out", "aria-hidden": "true" }, " ↗"));

/** A smaller picture from the image server, or the file next to the manuscript. */
function thumbUrl(id: string, image: string): string {
  const url = new URL(image, new URL(manuscriptUrl(id), document.baseURI)).href;
  return url.replace(/(\/iiif\/2\/[^/]+\/[^/]+\/)[^/]+(\/[^/]+\/[^/]+)$/, "$1260,$2");
}
/** The first leaf with its slips laid on it, in proportion; or an empty sheet for a manuscript without a model. */
function sheet(e: OverviewEntry, lang: Lang): HTMLElement {
  const [leaf] = e.sheets ?? [];
  if (!leaf) return h("div", { class: "ov-sheet ov-empty", "aria-hidden": "true" }, h("span", {}, ROOM_TEXTS[lang].noModel));
  const [x0, y0, x1, y1] = leaf.box, w = x1 - x0, ht = y1 - y0;
  const el = h("div", { class: "ov-sheet", "aria-hidden": "true", style: `aspect-ratio: ${w.toFixed(1)} / ${ht.toFixed(1)}` });
  for (const s of e.sheets!) {
    const [a, b, c, d] = s.box;
    el.append(h("img", { src: thumbUrl(e.id, s.image), alt: "", loading: "lazy", decoding: "async",
      style: `left:${((a - x0) / w * 100).toFixed(2)}%;top:${((b - y0) / ht * 100).toFixed(2)}%;width:${((c - a) / w * 100).toFixed(2)}%;height:${((d - b) / ht * 100).toFixed(2)}%` }));
  }
  return el;
}
/** One manuscript as a card: a picture, its name and shelfmark; without a model, why not and where to see it. */
function card(e: OverviewEntry, o: Overview, lang: Lang, show: { work?: boolean; collection?: boolean }): HTMLElement {
  const t = ROOM_TEXTS[lang], work = o.works.find((w) => w.id === e.work), col = o.collections.find((c) => c.id === e.collection);
  const facts = [t.kinds[e.kind] ?? e.kind, ...(show.work && work ? [`”${work.title[lang]}”`] : []), ...(show.collection && col ? [col.name[lang]] : [])].join(" · ");
  const body = [h("p", { class: "ov-kind" }, facts), h("h3", {}, e.name[lang]), h("p", { class: "quiet" }, e.shelfmark)];
  if (e.withoutModel) return h("li", { class: "ov-ms ov-without", "data-ms": e.id, "data-work": e.work, "data-kind": e.kind },
    sheet(e, lang), h("div", {}, ...body, h("p", { class: "ov-rights" }, e.withoutModel.rights[lang]), h("p", {}, external(e.withoutModel.ehdm, t.seeEhdm, lang))));
  return h("li", { class: "ov-ms", "data-ms": e.id, "data-work": e.work, "data-kind": e.kind },
    h("a", { href: msLink(lang, e.id) }, sheet(e, lang), h("div", {}, ...body, h("p", { class: "go" }, t.manuscriptOpen))));
}
/** A small pile of paper, one sheet per manuscript (at most six), so that the number can be seen at a glance. */
function pile(n: number): HTMLElement {
  return h("span", { class: "ov-pile", "aria-hidden": "true", style: `--n:${Math.min(n, MAX_STACK)}` }, ...Array.from({ length: Math.min(n, MAX_STACK) }, (_, i) => h("span", { style: `--i:${i}` })));
}

/** Entrance: each work with its title and number of manuscripts, nothing more. */
export function homeManuscripts(lang: Lang): HTMLElement {
  const t = ROOM_TEXTS[lang], at = lang, list = h("ul", { class: "ov-works" });
  loadOverview().then((o) => {
    if (lang !== at) return;
    list.replaceChildren(...o.works.map((w) => {
      const n = o.manuscripts.filter((m) => m.work === w.id).length;
      return h("li", {}, h("a", { href: `#vaerker/${w.id}`, "data-work": w.id }, pile(n), h("span", {}, h("strong", {}, w.title[lang]), h("span", { class: "quiet" }, t.count(n)))));
    }));
  }, () => list.replaceChildren(h("li", { role: "alert" }, t.overviewError)));
  return h("section", { class: "home-ms" }, h("h2", {}, t.manuscripts), h("p", { class: "quiet" }, t.manuscriptsText),
    h("p", { class: "ov-ways" }, h("a", { href: "#vaerker" }, t.byWork), h("a", { href: "#samlinger" }, t.byCollection)), list);
}

function page(lang: Lang, title: string, lead: string, here: "vaerker" | "samlinger", content: HTMLElement, onLanguage: () => void): HTMLElement {
  const t = ROOM_TEXTS[lang], other: Lang = lang === "da" ? "en" : "da";
  return h("div", { class: "home ov-page" },
    h("header", {}, h("nav", { class: "ov-nav" }, h("a", { href: "#" }, `← ${t.home}`), h("a", { href: "#vaerker", ...(here === "vaerker" ? { "aria-current": "page" } : {}) }, t.byWork),
      h("a", { href: "#samlinger", ...(here === "samlinger" ? { "aria-current": "page" } : {}) }, t.byCollection)),
      h("button", { type: "button", lang: other, "data-action": "language", onclick: onLanguage }, ROOM_TEXTS[other].language)),
    h("h1", {}, title), h("p", { class: "lead" }, lead), content,
    h("footer", {}, h("p", { class: "quiet" }, t.copyright)));
}
/** Waits for the overview, then fills `box` and brings the section named in the address into view. */
function fill(box: HTMLElement, lang: Lang, focus: string | undefined, make: (o: Overview) => HTMLElement[]): void {
  loadOverview().then((o) => {
    box.replaceChildren(...make(o));
    const target = focus && box.querySelector<HTMLElement>(`[data-section="${CSS.escape(focus)}"]`);
    if (target) { target.scrollIntoView({ block: "start" }); target.querySelector<HTMLElement>("h2")?.focus({ preventScroll: true }); }
  }, () => box.replaceChildren(h("p", { role: "alert" }, ROOM_TEXTS[lang].overviewError)));
}

/** #vaerker: each work, the number of its manuscripts, and the manuscripts themselves. */
export function worksPage(lang: Lang, focus: string | undefined, onLanguage: () => void): HTMLElement {
  const t = ROOM_TEXTS[lang], box = h("div", { class: "ov-sections" });
  fill(box, lang, focus, (o) => o.works.map((w: Work) => {
    const mss = o.manuscripts.filter((m) => m.work === w.id);
    return h("section", { class: "ov-section", id: `vaerk-${w.id}`, "data-section": w.id },
      h("div", { class: "ov-head" }, pile(mss.length), h("div", {}, h("h2", { tabindex: "-1" }, w.title[lang]), h("p", { class: "quiet" }, t.count(mss.length),
        ...(w.ehdm ? [" · ", external(w.ehdm, t.inEhdm, lang, "")] : [])))),
      h("ul", { class: "ov-list" }, ...mss.map((m) => card(m, o, lang, { collection: true }))));
  }));
  return page(lang, t.worksTitle, t.worksLead, "vaerker", box, onLanguage);
}

/** #samlinger: each collection with its manuscripts. A large collection gets a filter menu by work and kind, and a search field. */
export function collectionsPage(lang: Lang, focus: string | undefined, onLanguage: () => void): HTMLElement {
  const t = ROOM_TEXTS[lang], box = h("div", { class: "ov-sections" });
  fill(box, lang, focus, (o) => o.collections.map((c: Collection) => {
    const mss = o.manuscripts.filter((m) => m.collection === c.id), list = h("ul", { class: "ov-list" }, ...mss.map((m) => card(m, o, lang, { work: true })));
    const works = new Set(mss.map((m) => m.work));
    return h("section", { class: "ov-section", id: `samling-${c.id}`, "data-section": c.id },
      h("div", { class: "ov-head" }, pile(mss.length), h("div", {}, h("h2", { tabindex: "-1" }, c.name[lang]),
        h("p", { class: "quiet" }, [c.institution[lang], t.count(mss.length), works.size === 1 ? "" : `${works.size} ${lang === "da" ? "værker" : "works"}`].filter(Boolean).join(" · ")))),
      ...(mss.length >= FILTER_FROM ? [filters(mss, o, lang, list)] : []), list);
  }));
  return page(lang, t.collectionsTitle, t.collectionsLead, "samlinger", box, onLanguage);
}

/** Buttons for work and kind, with the number for each, and a search field. They hide cards; the cards stay as they are. */
function filters(mss: OverviewEntry[], o: Overview, lang: Lang, list: HTMLElement): HTMLElement {
  const t = ROOM_TEXTS[lang], state = { work: "", kind: "", q: "" }, status = h("p", { class: "quiet ov-status", role: "status" }), empty = h("p", { class: "ov-none", hidden: true }, t.none, " ", h("button", { type: "button", onclick: () => reset() }, t.reset));
  const group = (label: string, key: "work" | "kind", all: string, options: [string, string, number][]) => {
    const buttons = [["", all, mss.length] as [string, string, number], ...options].map(([value, text, n]) => h("button", { type: "button", class: "ov-chip", "data-filter": key, "data-value": value, "aria-pressed": value === "" ? "true" : "false",
      onclick: () => { state[key] = value; buttons.forEach((b) => b.setAttribute("aria-pressed", String(b.dataset.value === value))); apply(); } }, text, h("span", { class: "ov-n" }, String(n))));
    return h("div", { class: "ov-group", role: "group", "aria-label": label }, ...buttons);
  };
  const workOptions = o.works.filter((w) => mss.some((m) => m.work === w.id)).map((w) => [w.id, w.title[lang], mss.filter((m) => m.work === w.id).length] as [string, string, number]);
  const kindOptions = KINDS.filter((k) => mss.some((m) => m.kind === k)).map((k) => [k, t.kinds[k] ?? k, mss.filter((m) => m.kind === k).length] as [string, string, number]);
  // Many works: one drop-down rather than a wall of buttons.
  const workSelect = h("select", { "aria-label": t.allWorks, "data-filter": "work", class: "ov-select", onchange: () => { state.work = workSelect.value; apply(); } },
    h("option", { value: "" }, `${t.allWorks} (${mss.length})`), ...workOptions.map(([v, text, n]) => h("option", { value: v }, `${text} (${n})`)));
  const search = h("input", { type: "search", placeholder: t.search, "aria-label": t.search, "data-filter": "q", oninput: () => { state.q = search.value.trim().toLowerCase(); apply(); } });
  const text = (m: OverviewEntry) => `${m.name.da} ${m.name.en} ${m.shelfmark} ${o.works.find((w) => w.id === m.work)?.title[lang] ?? ""}`.toLowerCase();
  function apply(): void {
    let shown = 0;
    for (const li of list.querySelectorAll<HTMLElement>(":scope > li")) {
      const m = mss.find((x) => x.id === li.dataset.ms)!;
      const ok = (!state.work || m.work === state.work) && (!state.kind || m.kind === state.kind) && (!state.q || text(m).includes(state.q));
      li.hidden = !ok; if (ok) shown++;
    }
    status.textContent = t.shown(shown, mss.length); empty.hidden = shown > 0;
  }
  function reset(): void { state.work = state.kind = state.q = ""; search.value = ""; workSelect.value = ""; menu.querySelectorAll("[data-filter][aria-pressed]").forEach((b) => b.setAttribute("aria-pressed", String((b as HTMLElement).dataset.value === ""))); apply(); }
  const menu = h("div", { class: "ov-filters" }, h("p", { class: "ov-label" }, t.filter),
    ...(workOptions.length > MAX_CHIPS ? [workSelect] : workOptions.length > 1 ? [group(t.allWorks, "work", t.allWorks, workOptions)] : []),
    ...(kindOptions.length > 1 ? [group(t.allKinds, "kind", t.allKinds, kindOptions)] : []), search, status, empty);
  apply();
  return menu;
}
