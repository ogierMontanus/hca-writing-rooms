import { createManuscriptViewer } from "./index";

const query = new URLSearchParams(location.search);
const viewer = createManuscriptViewer(document.getElementById("app")!, {
  manuscriptUrl: `manuscripts/${(query.get("ms") ?? "iisjomfruen").replace(/[^\w-]/g, "")}/manuscript.json`,
  lang: query.get("lang") === "en" ? "en" : "da",
});
const sync = () => { document.documentElement.lang = viewer.language; };
viewer.addEventListener("languagechange", () => {
  const url = new URL(location.href);
  url.searchParams.set("lang", viewer.language);
  history.replaceState(null, "", url);
  sync();
});
sync();
viewer.ready.catch(() => {});            // the viewer shows the message itself
(window as any).viewer = viewer;         // for the tests and for trying things out in the console
