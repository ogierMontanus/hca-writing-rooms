import type { Lang } from "../model/manuscript";
import { h } from "../ui/dom";
import { nyhavn } from "./nyhavn";
import { collectionsPage, homeManuscripts, worksPage } from "./overview";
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
/** The address decides what is shown: #rolighed, #nyhavn, the overviews #vaerker and #samlinger (with `/<id>` for one
 * work or collection), or the entrance. `?ms=` names the manuscript on the desk. */
function show(): void {
  const [route, focus] = decodeURIComponent(location.hash.slice(1)).split("/") as [string, string | undefined];
  const def = ROOMS.find((r) => r.id === route), t = ROOM_TEXTS[lang];
  viewer?.dispose(); viewer = null; app.replaceChildren(); document.documentElement.lang = lang;
  document.title = def ? `${def.title[lang]} – ${t.title}` : route === "vaerker" ? `${t.worksTitle} – ${t.title}` : route === "samlinger" ? `${t.collectionsTitle} – ${t.title}` : t.title;
  const relang = () => { lang = lang === "da" ? "en" : "da"; remember(); show(); app.querySelector<HTMLElement>('[data-action="language"]')?.focus(); };
  if (route === "vaerker") { app.append(worksPage(lang, focus, relang)); if (!focus) scrollTo(0, 0); }
  else if (route === "samlinger") { app.append(collectionsPage(lang, focus, relang)); if (!focus) scrollTo(0, 0); }
  else if (def) {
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
    homeManuscripts(lang),
    h("footer", {}, h("p", { class: "quiet" }, t.copyright)));
}
addEventListener("hashchange", show);
show();
