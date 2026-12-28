import { ManuscriptViewer, type ViewerOptions } from "./ui/viewer";

export type { ManuscriptViewer, ViewerOptions };

/** Puts a manuscript viewer into a container. The container decides the size. */
export function createManuscriptViewer(container: HTMLElement, options: ViewerOptions): ManuscriptViewer {
  return new ManuscriptViewer(container, options);
}
