import { createManuscriptViewer } from "./index";
import { loadCatalogue, manuscriptUrl } from "./model/catalogue";

/** `?ms=` names the manuscript; without it, the first in the list is shown. */
const query = new URLSearchParams(location.search), asked = query.get("ms")?.replace(/[^\w-]/g, "");
const id = asked || (await loadCatalogue().then((all) => all[0]!.id, () => ""));   // with no list, the viewer says that the manuscript could not be loaded
const viewer = createManuscriptViewer(document.getElementById("app")!, {
  manuscriptUrl: manuscriptUrl(id),
  lang: query.get("lang") === "en" ? "en" : "da",
});
const sync = () => {
  document.documentElement.lang = viewer.language;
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
viewer.ready.catch(() => {});            // the viewer shows the message itself
(window as any).viewer = viewer;         // for the tests and for trying things out in the console
