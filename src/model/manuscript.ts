/** The manuscript as data. All lengths are millimetres; see README, "The data file". */

export type Lang = "da" | "en";
export type Text = Record<Lang, string>;
export type Point = [number, number];
export type Box = [number, number, number, number];
export type Certainty = "measured" | "derived" | "assumed";

/** `page`: the same side in the edition on beta.auh.sdu.dk/opm, written by tools/link_opm.py. */
export interface Side { image: string; photo?: number; page?: string }
export interface HighlightEntry { text: string; boxes: Box[] }
export interface Highlight { id: string; label: Text; side: "front" | "back"; image: string; entries: HighlightEntry[] }

export interface Piece {
  id: string;
  /** "loose": a sheet that lies beside the manuscript on the table and is not turned, e.g. a slip or a letter. */
  kind: "leaf" | "pasted" | "loose";
  label: Text;
  description?: Text;
  /** Closed outline on the recto side of the leaf: origin at its top left corner, y pointing down. */
  outline: Point[];
  /** Area covered by the images, in the same coordinates. */
  box: Box;
  /** Area covered by the back image and back highlights, if it is not `box`; for a picture that had to be turned. */
  backBox?: Box;
  front: Side;
  back: Side;
  attach?: { to: string; side: "recto" | "verso"; layer: number; hinge: "spine" };
  documentedSize?: { width: Point; height: Point; source: string };
  status: { outline: Certainty; position: Certainty; order: Certainty };
  highlights?: Highlight[];
  /** For a piece that is no longer where the model shows it: its place today, with a picture. */
  today?: { place: Text; text: Text; image: string; photo?: number };
  /** A leaf that is not preserved: drawn half transparent, without images. */
  lost?: boolean;
  /** The lost part of a preserved leaf, drawn half transparent; moves with the leaf. */
  missing?: Point[];
}

/**
 * One fold of a letter, on the closed manuscript seen from the front (the recto of the first leaf). The crease is the
 * line x = at or y = at in mm on the leaf (x from the spine, y down); the part beyond it (`after`) or before it turns
 * over the front or under the back. `turn` turns the packet half round on the table instead.
 */
export type FoldStep = { turn?: undefined; axis: "x" | "y"; at: number; moves: "after" | "before"; towards: "front" | "back" }
  | { turn: "round" | "over" };
/** A resting point while the reader unfolds the letter: `at` is the number of steps still folded. */
export interface FoldView { at: number; title: Text; text: Text }
/**
 * How the manuscript was folded when it was sent, in order. The viewer opens it folded up (all steps done); each click
 * unfolds it to the next view, and at 0 it lies open. `turn: "round"` turns the packet half round on the table,
 * `"over"` turns it over.
 */
export interface Folding { steps: FoldStep[]; views: FoldView[]; text: Text; status: Certainty }

/** One stage of the 4D view: what the camera shows and what is told about it. `piece` may be the leaf that is written. */
export interface WritingStage {
  title: Text;
  text: Text;
  piece: string;
  /** The passage of `writing.piece` is written again. */
  write?: boolean;
  /** `writing.mark` is outlined on the leaf, and the camera shows the leaf and `piece` together. */
  mark?: boolean;
  /** A button that moves the camera to another piece, e.g. a slip. */
  also?: { piece: string; label: Text };
}
/**
 * The 4D view: a passage of one leaf written again in the order the TEI reconstructs (timeline.json and ink.png, made
 * by tools/make_timelapse.py), followed by the stages that came after it. `crop` is the part of the full photograph
 * that the front of `piece` shows, [x, y, width, height] in pixels; `mark` is [x0, y0, x1, y1] on the same photograph.
 */
export interface Writing { piece: string; timeline: string; crop: Box; mark?: Box; title: Text; invite: Text; stages: WritingStage[] }

/** What the model shows when the reader chooses a stage. */
export interface View { piece: string; lifted: boolean; marked?: boolean; highlight?: string }
export interface Stage { title: Text; place: Text; text: Text; show?: View }
/** Explanation for the reader. Optional, and without influence on the model. */
export interface About {
  work: Text;
  paragraphs: Text[];
  stages: Stage[];
  notes: Text[];
  more?: { text: Text; url: string; label: string };
  credit?: Text;
}

export interface Manuscript {
  format: 1;
  id: string;
  title: Text;
  /** Name in lists and on the desk, e.g. "Kladden til ”Iisjomfruen”". The title if left out. */
  name?: Text;
  /** One line for the list on the entrance page. */
  summary?: Text;
  shelfmark: string;
  /** Address of the manuscript description of the work, where it is published (tools/link_msdesc.py). */
  msDesc?: string;
  units: "mm";
  thickness: { value: number; status: Certainty };
  about?: About;
  folding?: Folding;
  writing?: Writing;
  pieces: Piece[];
}

const isPair = (v: unknown): v is Point =>
  Array.isArray(v) && v.length === 2 && v.every((n) => typeof n === "number" && Number.isFinite(n));
const isBox = (v: unknown): v is Box =>
  Array.isArray(v) && v.length === 4 && v.every((n) => typeof n === "number" && Number.isFinite(n)) && v[0] < v[2] && v[1] < v[3];
const isText = (v: any): v is Text => typeof v?.da === "string" && typeof v?.en === "string";
const CERTAINTY = ["measured", "derived", "assumed"];

/** Returns the manuscript, or throws one error that lists everything wrong with the file. */
export function parseManuscript(raw: unknown): Manuscript {
  const m = raw as any;
  const problems: string[] = [];
  const need = (ok: boolean, message: string) => { if (!ok) problems.push(message); };

  need(m?.format === 1, "format must be 1");
  need(m?.units === "mm", 'units must be "mm"');
  need(typeof m?.id === "string" && /^[\w-]+$/.test(m.id), "id must be letters, digits, - or _");
  need(isText(m?.title), "title needs da and en");
  need(m?.name === undefined || isText(m.name), "name needs da and en");
  need(m?.summary === undefined || isText(m.summary), "summary needs da and en");
  need(typeof m?.shelfmark === "string", "shelfmark is missing");
  need(m?.msDesc === undefined || /^https:\/\/\S+$/.test(m.msDesc), "msDesc must be an https address");
  need(m?.thickness?.value > 0, "thickness.value must be positive");
  const pieces: any[] = Array.isArray(m?.pieces) ? m.pieces : [];
  need(pieces.some((p) => p?.kind === "leaf"), "at least one piece must be a leaf");

  const ids = new Set<string>();
  for (const [i, p] of pieces.entries()) {
    const at = `piece ${p?.id ?? i}`;
    need(typeof p?.id === "string" && !ids.has(p.id), `${at}: id is missing or used twice`);
    ids.add(p?.id);
    need(["leaf", "pasted", "loose"].includes(p?.kind), `${at}: kind must be leaf, pasted or loose`);
    need(isText(p?.label), `${at}: label needs da and en`);
    need(Array.isArray(p?.outline) && p.outline.length >= 4 && p.outline.every(isPair), `${at}: outline needs four or more points`);
    need(isBox(p?.box), `${at}: box must be [x0, y0, x1, y1]`);
    need(p?.backBox === undefined || isBox(p.backBox), `${at}: backBox must be [x0, y0, x1, y1]`);
    if (p?.lost !== true) for (const side of ["front", "back"]) need(typeof p?.[side]?.image === "string", `${at}: ${side}.image is missing`);
    for (const side of ["front", "back"])
      need(p?.[side]?.page === undefined || /^https:\/\/\S+$/.test(p[side].page), `${at}: ${side}.page must be an https address`);
    need(p?.missing === undefined || (p.kind === "leaf" && Array.isArray(p.missing) && p.missing.length >= 4 && p.missing.every(isPair)), `${at}: missing needs four or more points, on a leaf`);
    for (const key of ["outline", "position", "order"])
      need(CERTAINTY.includes(p?.status?.[key]), `${at}: status.${key} must be ${CERTAINTY.join(", ")}`);
    if (p?.kind === "pasted") {
      const to = pieces.find((q) => q?.id === p.attach?.to);
      need(to?.kind === "leaf", `${at}: attach.to must name a leaf`);
      need(["recto", "verso"].includes(p.attach?.side), `${at}: attach.side must be recto or verso`);
      need(Number.isInteger(p.attach?.layer) && p.attach.layer >= 1, `${at}: attach.layer must be 1 or more`);
      need(p.attach?.hinge === "spine", `${at}: only hinge "spine" is supported`);
    }
    need(p?.description === undefined || isText(p.description), `${at}: description needs da and en`);
    need(p?.today === undefined || (isText(p.today?.place) && isText(p.today?.text) && typeof p.today?.image === "string"), `${at}: today needs place, text and image`);
    for (const h of p?.highlights ?? [])
      need(typeof h?.image === "string" && Array.isArray(h?.entries) && isText(h?.label), `${at}: highlight ${h?.id} needs label, image and entries`);
  }
  const folding = m?.folding;
  if (folding !== undefined) {
    need(Array.isArray(folding?.steps) && folding.steps.length > 0, "folding: steps must be a list");
    need(isText(folding?.text) && CERTAINTY.includes(folding?.status), "folding needs text in da and en and a status");
    need(pieces.every((p) => p?.kind === "leaf"), "folding: only for manuscripts without pasted pieces");
    for (const [i, s] of (folding?.steps ?? []).entries())
      need(s?.turn === "round" || s?.turn === "over" || (["x", "y"].includes(s?.axis) && Number.isFinite(s?.at) && ["after", "before"].includes(s?.moves) && ["front", "back"].includes(s?.towards)),
        `folding: step ${i + 1} needs axis x or y, at, moves after or before, and towards front or back (or turn: round or over)`);
    const n = folding?.steps?.length ?? 0, views: any[] = Array.isArray(folding?.views) ? folding.views : [];
    need(views.some((v) => v?.at === n) && views.some((v) => v?.at === 0), "folding: views must include at 0 (open) and at the number of steps (folded)");
    for (const v of views) need(Number.isInteger(v?.at) && v.at >= 0 && v.at <= n && isText(v?.title) && isText(v?.text), `folding: view at ${v?.at} needs at, title and text`);
  }
  const w = m?.writing;
  if (w !== undefined) {
    const has = (id: unknown) => pieces.some((p) => p?.id === id);
    need(pieces.find((p) => p?.id === w?.piece)?.kind === "leaf", "writing: piece must name a leaf");
    need(typeof w?.timeline === "string", "writing: timeline is missing");
    need(Array.isArray(w?.crop) && w.crop.length === 4 && w.crop.every(Number.isFinite), "writing: crop must be [x, y, width, height]");
    need(w?.mark === undefined || isBox(w.mark), "writing: mark must be [x0, y0, x1, y1]");
    need(isText(w?.title) && isText(w?.invite), "writing: title and invite need da and en");
    need(Array.isArray(w?.stages) && w.stages.length > 0, "writing: stages must be a list");
    for (const [i, s] of (Array.isArray(w?.stages) ? w.stages : []).entries()) {
      need(isText(s?.title) && isText(s?.text) && has(s?.piece), `writing: stage ${i + 1} needs title, text and a known piece`);
      need(!s?.also || (has(s.also.piece) && isText(s.also.label)), `writing: stage ${i + 1}: also needs a known piece and a label`);
    }
  }
  const about = m?.about;
  if (about !== undefined) {
    const texts = [about?.work, ...(about?.paragraphs ?? [null]), ...(about?.notes ?? [null])];
    need(texts.every(isText), "about: work, paragraphs and notes need da and en");
    for (const [i, s] of (Array.isArray(about?.stages) ? about.stages : [null]).entries()) {
      need(isText(s?.title) && isText(s?.place) && isText(s?.text), `about: stage ${i + 1} needs title, place and text in da and en`);
      const shown = s?.show && pieces.find((p) => p?.id === s.show.piece);
      need(!s?.show || !!shown, `about: stage ${i + 1} shows an unknown piece`);
      need(!s?.show?.highlight || pieces.some((p) => p?.highlights?.some((h: any) => h?.id === s.show.highlight)),
        `about: stage ${i + 1} shows an unknown highlight`);
    }
  }
  if (problems.length) throw new Error(`Invalid manuscript file:\n- ${problems.join("\n- ")}`);
  return m as Manuscript;
}

export async function loadManuscript(url: string): Promise<Manuscript> {
  const res = await fetch(url);
  if (!res.ok) throw new Error(`${url}: ${res.status} ${res.statusText}`);
  return parseManuscript(await res.json());
}
