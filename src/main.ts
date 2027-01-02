import { createManuscriptViewer } from "./index";
import { loadCatalogue, manuscriptUrl } from "./model/catalogue";
import { loadOverview } from "./model/overview";
import { ROOM_TEXTS } from "./rooms/texts";
import { h } from "./ui/dom";
import "./manuscript-page.css";

/** `?ms=` names the manuscript; without it, the first in the list is shown. */
const query = new URLSearchParams(location.search), asked = query.get("ms")?.replace(/[^\w-]/g, "");
const id = asked || (await loadCatalogue().then((all) => all[0]!.id, () => ""));   // with no list, the viewer says that the manuscript could not be loaded
// Above the viewer: the way back to the entrance and, for a work with several manuscripts, to that work in the overview.
const home = h("a", { "data-nav": "home" }), group = h("a", { "data-nav": "work", hidden: true }), nav = h("nav", { class: "ms-nav" }, home, group);
const box = h("div", { class: "ms-view" });
document.getElementById("app")!.append(nav, box);
const viewer = createManuscriptViewer(box, {
  manuscriptUrl: manuscriptUrl(id),
  lang: query.get("lang") === "en" ? "en" : "da",
});
const links = () => {
  const lang = viewer.language, t = ROOM_TEXTS[lang], entrance = lang === "en" ? "./?lang=en" : "./";
  nav.lang = lang;
  nav.setAttribute("aria-label", t.navLabel);
  home.href = entrance;
  home.textContent = `← ${t.allOverview}`;
  loadOverview().then((o) => {
    const work = o.manuscripts.find((e) => e.id === id)?.work, n = o.manuscripts.filter((e) => e.work === work).length;
    const w = o.works.find((x) => x.id === work);
    if (!w || n < 2 || viewer.language !== lang) return;
    group.href = `${entrance}#vaerker/${w.id}`;
    group.textContent = `← ${t.workGroup(w.title[lang], n)}`;
    group.hidden = false;
  }, () => {});                          // without the overview, the link to the entrance is still there
};
const sync = () => {
  document.documentElement.lang = viewer.language;
  links();
  loadCatalogue().then((all) => {
    const m = all.find((e) => e.id === id);
    if (m) document.title = viewer.language === "en" ? `${m.desk.label.en} in 3D` : `${m.desk.label.da} i 3D`;
  }, () => {});
};
viewer.addEventListener("languagechange", () => {
  const url = new URL(location.href);
  url.searchParams.set("lang", viewer.language);
  history.replaceState(null, "", url);
  sync();
});
sync();
// `&view=4d` opens the 4D view at once; the viewer shows the message itself if loading fails.
viewer.ready.then(() => { if (query.get("view") === "4d") viewer.writing?.open(); }, () => {});
(window as any).viewer = viewer;         // for the tests and for trying things out in the console
