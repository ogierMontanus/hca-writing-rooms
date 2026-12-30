import { loadCatalogue, type CatalogueEntry } from "../model/catalogue";
import type { Lang } from "../model/manuscript";
import { h } from "../ui/dom";
import { nyhavn } from "./nyhavn";
import { rolighed } from "./rolighed";
import { RoomViewer } from "./room-viewer";
import { ROOM_TEXTS } from "./texts";
import "./rooms.css";

const ROOMS = [rolighed, nyhavn], app = document.getElementById("app")!;
let lang: Lang = new URLSearchParams(location.search).get("lang") === "en" ? "en" : "da";
let viewer: RoomViewer | null = null;

function remember(): void {
  const url = new URL(location.href); if (lang === "en") url.searchParams.set("lang", "en"); else url.searchParams.delete("lang");
  history.replaceState(null, "", url); document.documentElement.lang = lang;
}
/** The address decides what is shown: #rolighed, #nyhavn, or the entrance. `?ms=` names the manuscript on the desk. */
function show(): void {
  const def = ROOMS.find((r) => r.id === location.hash.slice(1)), t = ROOM_TEXTS[lang];
  viewer?.dispose(); viewer = null; app.replaceChildren(); document.documentElement.lang = lang;
  document.title = def ? `${def.title[lang]} – ${t.title}` : t.title;
  if (def) {
    const v = viewer = new RoomViewer(app, def, lang, new URLSearchParams(location.search).get("ms")); v.ready.catch(() => {});
    v.addEventListener("leave", () => { location.hash = ""; });
    v.addEventListener("manuscriptchange", () => { const url = new URL(location.href); url.searchParams.set("ms", v.manuscriptId!); history.replaceState(null, "", url); });
    v.addEventListener("languagechange", () => { lang = v.language; remember(); document.title = `${def.title[lang]} – ${ROOM_TEXTS[lang].title}`; });
  } else app.append(home());
  (window as any).room = viewer;           // for the tests and for trying things out in the console
}
function home(): HTMLElement {
  const t = ROOM_TEXTS[lang], other: Lang = lang === "da" ? "en" : "da";
  return h("div", { class: "home" },
    h("header", {}, h("h1", {}, t.title), h("button", { type: "button", lang: other, "data-action": "language", onclick: () => { lang = other; remember(); show(); app.querySelector("button")?.focus(); } }, ROOM_TEXTS[other].language)),
    h("p", { class: "lead" }, t.lead),
    h("ul", { class: "home-rooms" }, ...ROOMS.map((r) => h("li", {}, h("a", { href: `#${r.id}` }, h("img", { src: `rooms/${r.id}.jpg`, alt: "" }), h("h2", {}, r.title[lang]), h("p", { class: "quiet" }, r.place[lang]), h("p", { class: "go" }, t.enter))))),
    manuscripts(),
    h("footer", {}, h("p", { class: "quiet" }, t.copyright)));
}
/** Every manuscript in the list, each opened on its own. The list is filled in when it has been fetched. */
function manuscripts(): HTMLElement {
  const t = ROOM_TEXTS[lang], at = lang, list = h("ul", {}), text = h("p", { class: "quiet" }, t.manuscriptsText);
  const item = (m: CatalogueEntry) => h("li", {}, h("a", { href: `manuscript.html?${lang === "en" ? "lang=en&" : ""}ms=${m.id}` },
    h("h3", {}, m.name[lang]), ...(m.summary ? [h("p", {}, m.summary[lang])] : []), h("p", { class: "quiet" }, m.shelfmark), h("p", { class: "go" }, t.manuscriptOpen)));
  loadCatalogue().then((all) => { if (lang !== at) return; list.replaceChildren(...all.map(item)); if (all.length > 1) text.append(" ", t.manuscriptsChoose); },
    () => list.replaceChildren(h("li", { role: "alert" }, t.error)));
  return h("section", { class: "home-ms" }, h("h2", {}, t.manuscripts), text, list);
}
addEventListener("hashchange", show);
show();
