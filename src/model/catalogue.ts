/** The list of manuscripts. It is made from the data files when the site is built; see README, "More manuscripts". */
import type { Box, Manuscript, Text } from "./manuscript";

/** One sheet as it lies on a desk: an image of the manuscript's folder and the area it covers, in mm on the leaf. */
export interface DeskSheet { image: string; box: Box }
export interface CatalogueEntry {
  id: string;
  /** Under that name in lists, e.g. "The draft of “Iisjomfruen”". */
  name: Text;
  title: Text;
  summary?: Text;
  shelfmark: string;
  /** What lies on the desk in a room: the first leaf and, on top of it, what is pasted on its recto today. */
  desk: { label: Text; sheets: DeskSheet[] };
}

export const CATALOGUE_FILE = "manuscripts/index.json";
export const manuscriptUrl = (id: string) => `manuscripts/${id}/manuscript.json`;
const lower = (s: string) => s.charAt(0).toLowerCase() + s.slice(1);

/** What the list needs to know of a manuscript. */
export function catalogueEntry(m: Manuscript): CatalogueEntry {
  const leaf = m.pieces.find((p) => p.kind === "leaf")!, name = m.name ?? m.title;
  const on = m.pieces.filter((p) => p.attach?.to === leaf.id && p.attach.side === "recto" && !p.today).sort((a, b) => a.attach!.layer - b.attach!.layer);
  return {
    id: m.id, name, title: m.title, ...(m.summary ? { summary: m.summary } : {}), shelfmark: m.shelfmark,
    desk: { label: { da: `${name.da}, ${lower(leaf.label.da)}`, en: `${name.en}, ${lower(leaf.label.en)}` }, sheets: [leaf, ...on].map((p) => ({ image: p.front.image, box: p.box })) },
  };
}

/** The list in a fixed order: by id. */
export function makeCatalogue(manuscripts: Manuscript[]): CatalogueEntry[] {
  return manuscripts.map(catalogueEntry).sort((a, b) => a.id.localeCompare(b.id));
}

let pending: Promise<CatalogueEntry[]> | null = null;
/** Fetches the list once per page. */
export function loadCatalogue(): Promise<CatalogueEntry[]> {
  return pending ??= fetch(new URL(CATALOGUE_FILE, document.baseURI)).then(async (res) => {
    if (!res.ok) throw new Error(`${CATALOGUE_FILE}: ${res.status} ${res.statusText}`);
    const list = await res.json();
    if (!Array.isArray(list) || !list.length || !list.every((e) => typeof e?.id === "string" && e?.desk?.sheets?.length)) throw new Error(`${CATALOGUE_FILE}: not a list of manuscripts`);
    return list as CatalogueEntry[];
  }).catch((e) => { pending = null; throw e; });
}
