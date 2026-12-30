import { createManuscriptViewer } from "./index";

const query = new URLSearchParams(location.search);
const id = (query.get("ms") ?? "iisjomfruen").replace(/[^\w-]/g, "");
const viewer = createManuscriptViewer(document.getElementById("app")!, {
  manuscriptUrl: `manuscripts/${id}/manuscript.json`,
  lang: query.get("lang") === "en" ? "en" : "da",
});
const sync = () => {
  document.documentElement.lang = viewer.language;
  if (id !== "iisjomfruen") { if (viewer.heading) document.title = `${viewer.heading} – 3D`; return; }
  document.title = viewer.language === "en" ? "Iisjomfruen – leaf 1 of the draft in 3D" : "Iisjomfruen – kladdens blad 1 i 3D";
};
viewer.addEventListener("languagechange", () => {
  const url = new URL(location.href);
  url.searchParams.set("lang", viewer.language);
  history.replaceState(null, "", url);
  sync();
});
sync();
viewer.ready.then(sync, () => {});            // the viewer shows the message itself
(window as any).viewer = viewer;         // for the tests and for trying things out in the console
