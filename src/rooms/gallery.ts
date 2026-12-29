import type { Lang } from "../model/manuscript";
import { h } from "../ui/dom";
import { ROOM_TEXTS } from "./texts";
import type { Photo, Reading } from "./types";

function open(host: HTMLElement, dialog: HTMLDialogElement): HTMLDialogElement {
  dialog.addEventListener("close", () => dialog.remove());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });     // the area around the window
  host.append(dialog); dialog.showModal();
  return dialog;
}
const header = (title: string, lang: Lang, dialog: () => HTMLDialogElement) =>
  h("header", {}, h("h2", {}, title), h("button", { type: "button", "data-action": "close-gallery", onclick: () => dialog().close() }, ROOM_TEXTS[lang].close));

/** Shows a text in the same kind of window. */
export function showReading(host: HTMLElement, r: Reading, lang: Lang): HTMLDialogElement {
  const dialog: HTMLDialogElement = h("dialog", { class: "rv-gallery rv-poem", lang, "aria-label": r.title }, header(r.title, lang, () => dialog),
    h("div", { lang: r.lang }, ...r.stanzas.map((s) => h("p", {}, ...s.flatMap((line, i) => (i ? [h("br"), line] : [line]))))), h("p", { class: "rv-credit" }, r.source[lang]));
  return open(host, dialog);
}

/** Shows pictures in a window over the room. Images are fetched when it opens, not before. */
export function showGallery(host: HTMLElement, title: string, photos: Photo[], lang: Lang, credit: string): HTMLDialogElement {
  const t = ROOM_TEXTS[lang];
  const figure = (p: Photo) => {
    const img = h("img", { src: p.src, alt: p.title[lang] }), missing = h("p", { class: "rv-missing", role: "alert", hidden: true }, t.photoError);
    img.addEventListener("error", () => { img.hidden = true; missing.hidden = false; });
    return h("figure", {}, img, missing, h("figcaption", {}, h("strong", {}, p.title[lang]), ...(p.no ? [` ${p.no}`] : []), ...(p.link ? [h("a", { href: p.link, target: "_blank", rel: "noopener" }, p.no ? t.objectPage : t.museumPage)] : [])));
  };
  const dialog: HTMLDialogElement = h("dialog", { class: "rv-gallery", lang, "aria-label": title }, header(title, lang, () => dialog), h("div", { class: photos.length > 1 ? "rv-figures" : "rv-figures rv-single" }, ...photos.map(figure)), h("p", { class: "rv-credit" }, credit));
  return open(host, dialog);
}
