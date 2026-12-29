import type { Lang } from "../model/manuscript";
import { h } from "../ui/dom";
import { ROOM_TEXTS } from "./texts";
import type { Photo } from "./types";

/** Shows pictures in a window over the room. Images are fetched when it opens, not before. */
export function showGallery(host: HTMLElement, title: string, photos: Photo[], lang: Lang, credit: string): HTMLDialogElement {
  const t = ROOM_TEXTS[lang];
  const figure = (p: Photo) => {
    const img = h("img", { src: p.src, alt: p.title[lang] }), missing = h("p", { class: "rv-missing", role: "alert", hidden: true }, t.photoError);
    img.addEventListener("error", () => { img.hidden = true; missing.hidden = false; });
    return h("figure", {}, img, missing, h("figcaption", {}, h("strong", {}, p.title[lang]), ...(p.no ? [` ${p.no}`] : []), ...(p.link ? [h("a", { href: p.link, target: "_blank", rel: "noopener" }, p.no ? t.objectPage : t.museumPage)] : [])));
  };
  const close = h("button", { type: "button", "data-action": "close-gallery", onclick: () => dialog.close() }, t.close);
  const dialog = h("dialog", { class: "rv-gallery", lang, "aria-label": title }, h("header", {}, h("h2", {}, title), close), h("div", { class: photos.length > 1 ? "rv-figures" : "rv-figures rv-single" }, ...photos.map(figure)), h("p", { class: "rv-credit" }, credit));
  dialog.addEventListener("close", () => dialog.remove());
  dialog.addEventListener("click", (e) => { if (e.target === dialog) dialog.close(); });     // the area around the window
  host.append(dialog); dialog.showModal();
  return dialog;
}
