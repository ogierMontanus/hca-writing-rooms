/** The manuscripts by work and by collection, for the entrance and its two overviews. Made when the site is built from
 * the list of manuscripts and the register in src/data/register.json; see README, "Overviews by work and by collection". */
import type { CatalogueEntry, DeskSheet } from "./catalogue";
import type { Text } from "./manuscript";

export type Kind = "forarbejde" | "kladde" | "renskrift" | "trykmanuskript" | "andet";
export const KINDS: Kind[] = ["forarbejde", "kladde", "renskrift", "trykmanuskript", "andet"];

export interface Work { id: string; title: Text; ehdm?: string }
export interface Collection { id: string; name: Text; institution: Text; match: string }
/** A manuscript that is not modelled: why not, and where it can be seen instead. */
export interface WithoutModel { rights: Text; ehdm: string }
export interface RegisterEntry { id: string; work?: string; kind?: Kind; collection?: string; name?: Text; shelfmark?: string; withoutModel?: WithoutModel }
export interface Register { works: Work[]; collections: Collection[]; manuscripts: RegisterEntry[] }

export interface OverviewEntry {
  id: string;
  name: Text;
  shelfmark: string;
  work: string;
  collection: string;
  kind: Kind;
  /** The leaf and its slips for a small picture; only for a manuscript with a model. */
  sheets?: DeskSheet[];
  withoutModel?: WithoutModel;
}
export interface Overview { works: Work[]; collections: Collection[]; manuscripts: OverviewEntry[] }

export const OVERVIEW_FILE = "manuscripts/overview.json";

/** The kind of manuscript, read from its name when the register does not say. */
export function kindOf(name: string): Kind {
  const s = name.toLowerCase();
  if (/forarbejde|udkast|brudstykke/.test(s)) return "forarbejde";
  if (/kladde|koncept/.test(s)) return "kladde";
  if (/trykmanuskript/.test(s)) return "trykmanuskript";
  if (/renskrift/.test(s)) return "renskrift";
  return "andet";
}

const slug = (s: string) => s.toLowerCase().replace(/æ/g, "ae").replace(/ø/g, "oe").replace(/å/g, "aa").normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "");

/**
 * Puts every manuscript under a work and a collection. The register decides where it says so; otherwise the work is the
 * longest work id that the manuscript's id starts with, and the collection the first whose `match` fits the shelfmark.
 * What cannot be placed is still listed, under a work or collection made from what is known, and named in `problems`.
 */
export function makeOverview(catalogue: CatalogueEntry[], register: Register, problems: string[] = []): Overview {
  const works = [...register.works], collections = [...register.collections];
  const byId = new Map(register.manuscripts.map((r) => [r.id, r]));
  const workFor = (id: string, title: Text, said?: string): string => {
    if (said) { if (!works.some((w) => w.id === said)) problems.push(`${id}: unknown work "${said}"`); else return said; }
    const found = works.filter((w) => id === w.id || id.startsWith(`${w.id}-`)).sort((a, b) => b.id.length - a.id.length)[0];
    if (found) return found.id;
    problems.push(`${id}: no work in the register`);
    const made = slug(title.da) || id; if (!works.some((w) => w.id === made)) works.push({ id: made, title }); return made;
  };
  const collectionFor = (id: string, shelfmark: string, said?: string): string => {
    if (said && collections.some((c) => c.id === said)) return said;
    if (said) problems.push(`${id}: unknown collection "${said}"`);
    const found = collections.find((c) => new RegExp(c.match).test(shelfmark));
    if (found) return found.id;
    problems.push(`${id}: no collection matches "${shelfmark}"`);
    if (!collections.some((c) => c.id === "andre")) collections.push({ id: "andre", name: { da: "Andre samlinger", en: "Other collections" }, institution: { da: "", en: "" }, match: "$^" });
    return "andre";
  };

  const modelled: OverviewEntry[] = catalogue.map((m) => {
    const r = byId.get(m.id);
    return { id: m.id, name: m.name, shelfmark: m.shelfmark, work: workFor(m.id, m.title, r?.work), collection: collectionFor(m.id, m.shelfmark, r?.collection),
      kind: r?.kind ?? kindOf(m.name.da), sheets: m.desk.sheets };
  });
  const without: OverviewEntry[] = register.manuscripts.filter((r) => r.withoutModel).map((r) => {
    if (catalogue.some((m) => m.id === r.id)) problems.push(`${r.id}: has a model and is also listed without one`);
    if (!r.name || !r.shelfmark) problems.push(`${r.id}: a manuscript without a model needs name and shelfmark`);
    const name = r.name ?? { da: r.id, en: r.id }, shelfmark = r.shelfmark ?? "";
    return { id: r.id, name, shelfmark, work: workFor(r.id, name, r.work), collection: collectionFor(r.id, shelfmark, r.collection), kind: r.kind ?? kindOf(name.da), withoutModel: r.withoutModel! };
  });
  for (const r of register.manuscripts) if (!r.withoutModel && !catalogue.some((m) => m.id === r.id)) problems.push(`${r.id}: in the register, but there is no such manuscript`);

  const all = [...modelled, ...without.filter((w) => !catalogue.some((m) => m.id === w.id))];
  const order = (e: OverviewEntry) => KINDS.indexOf(e.kind);
  all.sort((a, b) => a.work.localeCompare(b.work, "da") || order(a) - order(b) || a.name.da.localeCompare(b.name.da, "da", { numeric: true }) || a.id.localeCompare(b.id));
  const used = (id: string, key: "work" | "collection") => all.some((e) => e[key] === id);
  return {
    works: works.filter((w) => used(w.id, "work")).sort((a, b) => a.title.da.localeCompare(b.title.da, "da")),
    collections: collections.filter((c) => used(c.id, "collection")),
    manuscripts: all,
  };
}

let pending: Promise<Overview> | null = null;
/** Fetches the overview once per page. */
export function loadOverview(): Promise<Overview> {
  return pending ??= fetch(new URL(OVERVIEW_FILE, document.baseURI)).then(async (res) => {
    if (!res.ok) throw new Error(`${OVERVIEW_FILE}: ${res.status} ${res.statusText}`);
    const o = await res.json();
    if (!Array.isArray(o?.works) || !Array.isArray(o?.collections) || !Array.isArray(o?.manuscripts)) throw new Error(`${OVERVIEW_FILE}: not an overview`);
    return o as Overview;
  }).catch((e) => { pending = null; throw e; });
}
