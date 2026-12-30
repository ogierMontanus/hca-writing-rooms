import type { Lang } from "../model/manuscript";
import { h } from "../ui/dom";
import { nyhavn } from "./nyhavn";
import { rolighed } from "./rolighed";
import { RoomViewer } from "./room-viewer";
import { ROOM_TEXTS } from "./texts";
import "./rooms.css";

const KOMETEN = [
  ["kometen-skolemester", "Vor gamle Skolemester (forarbejde)", "Our old schoolmaster (preparatory work)"],
  ["kometen-kladde1", "1. kladde", "First draft"],
  ["kometen-kladde2", "2. kladde med overklæbning", "Second draft, with a pasted slip"],
  ["kometen-renskrift", "Renskrift", "Fair copy"],
] as const;
const ROOMS = [rolighed, nyhavn], app = document.getElementById("app")!;
let lang: Lang = new URLSearchParams(location.search).get("lang") === "en" ? "en" : "da";
let viewer: RoomViewer | null = null;

function remember(): void {
  const url = new URL(location.href); if (lang === "en") url.searchParams.set("lang", "en"); else url.searchParams.delete("lang");
  history.replaceState(null, "", url); document.documentElement.lang = lang;
}
/** The address decides what is shown: #rolighed, #nyhavn, or the entrance. */
function show(): void {
  const def = ROOMS.find((r) => r.id === location.hash.slice(1)), t = ROOM_TEXTS[lang];
  viewer?.dispose(); viewer = null; app.replaceChildren(); document.documentElement.lang = lang;
  document.title = def ? `${def.title[lang]} – ${t.title}` : t.title;
  if (def) {
    const v = viewer = new RoomViewer(app, def, lang); v.ready.catch(() => {});
    v.addEventListener("leave", () => { location.hash = ""; });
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
    h("section", { class: "home-ms" }, h("h2", {}, t.manuscript), h("p", { class: "quiet" }, t.manuscriptText), h("p", {}, h("a", { class: "go", href: `manuscript.html${lang === "en" ? "?lang=en" : ""}` }, t.manuscriptOpen))),
    h("section", { class: "home-kometen" }, h("h2", {}, t.kometen), h("p", { class: "quiet" }, t.kometenText),
      h("ul", {}, ...KOMETEN.map(([id, da, en]) => h("li", {}, h("a", { class: "go", href: `manuscript.html?ms=${id}${lang === "en" ? "&lang=en" : ""}` }, lang === "en" ? en : da))))),
    h("footer", {}, h("p", { class: "quiet" }, t.copyright)));
}
addEventListener("hashchange", show);
show();
