/** When each word and each correction of a timelapse is drawn. No DOM here, so the order can be tested. */

export type Instant = "true" | "false" | "unknown";

export interface Segment {
  kind: "word" | "figure" | "strike" | "add" | "retrace";
  text: string;
  /** Pen path in pixels of the facsimile. */
  length: number;
  line?: number;
  token?: number;
  /** No space between this word and the next (e | r | er = eller). */
  join?: boolean;
  /** The first word of a paragraph. */
  paragraph?: boolean;
  /** The last word of a sentence. */
  sentenceEnd?: boolean;
  /** For a figure: the word it follows. */
  after?: number;
  event?: string;
  box?: [number, number, number, number];
}

export interface Correction {
  id: string;
  kind: "strike" | "add" | "retrace";
  /** The value of @instant in the TEI: was the change made before the sentence was finished? */
  instant: Instant;
  /** The word the change belongs to. */
  target: number;
  /** The ink of the change: its own segment, or for a retrace without a box the word itself. */
  segment: number;
  label: string;
  tei: string;
  /** The word's text after the change. */
  result?: string;
  /** For a strike: the letters it deletes, [from, to); the whole word without it. */
  struck?: [number, number];
}

export interface Timeline {
  id: string;
  title: string;
  source: string;
  tei: string;
  facs: string;
  iiif: string;
  imageSize: [number, number];
  /** x, y, width, height of the passage in the full image. */
  region: [number, number, number, number];
  segments: Segment[];
  events: Correction[];
}

export interface Step {
  segment: number;
  /** ms from the start */
  start: number;
  duration: number;
  /** Set for a correction. */
  correction?: Correction;
}

/** Pauses at speed 50, in ms. A higher speed shortens them in proportion. */
export const PAUSE = { word: 160, line: 520, sentence: 750, correction: 480, figure: 900 };
/** Pen speed at speed 50, in pixels of the facsimile per ms. */
export const PEN = 0.6;
const SHORTEST = 220;

/**
 * The order follows the TEI. instant="true" says that a change was made before the sentence was finished:
 * since the new reading goes on in the same line, the change is drawn where it stands, before the pen goes on.
 * instant="false" and "unknown" changes, and readings marked senere, are drawn once their sentence is
 * finished, in the order of the text.
 */
export function schedule(t: Timeline, speed = 50): { steps: Step[]; total: number } {
  const k = 50 / Math.max(speed, 1);
  const pen = PEN / k;
  const steps: Step[] = [];
  let clock = 0;
  const add = (segment: number, pause: number, correction?: Correction) => {
    clock += pause * k;
    const duration = Math.max(t.segments[segment]!.length / pen, SHORTEST * k);
    steps.push({ segment, start: clock, duration, ...(correction ? { correction } : {}) });
    clock += duration;
  };
  const flow: number[] = [];
  t.segments.forEach((s, i) => {
    if (s.kind === "word") flow.push(i);
  });
  t.segments.forEach((s, i) => {
    if (s.kind !== "figure" || s.after === undefined) return;
    const at = flow.indexOf(s.after);
    flow.splice(at < 0 ? flow.length : at + 1, 0, i);
  });
  const byTarget = new Map<number, Correction[]>();
  for (const e of t.events) byTarget.set(e.target, [...(byTarget.get(e.target) ?? []), e]);

  let pending: Correction[] = [];
  let prev: Segment | undefined;
  let endOfSentence = false;
  for (const i of flow) {
    const s = t.segments[i]!;
    const pause = !prev ? 0 : s.kind === "figure" ? PAUSE.figure : endOfSentence ? PAUSE.sentence
      : s.line !== prev.line ? PAUSE.line : PAUSE.word;
    add(i, pause);
    for (const e of byTarget.get(i) ?? []) {
      if (e.instant === "true") add(e.segment, PAUSE.correction / 2, e);
      else pending.push(e);
    }
    endOfSentence = !!s.sentenceEnd;
    if (endOfSentence) {
      for (const e of pending) add(e.segment, PAUSE.correction, e);
      pending = [];
    }
    prev = s;
  }
  for (const e of pending) add(e.segment, PAUSE.correction, e);
  return { steps, total: clock + 600 * k };
}

/** The reading text at a given time: what is written so far, with the changes made so far. */
export interface Word {
  segment: number;
  text: string;
  /** letters struck through, [from, to) */
  struck?: [number, number];
  /** letters added afterwards, [from, to) */
  added?: [number, number];
  retraced?: boolean;
  join: boolean;
  paragraph: boolean;
  /** being written now */
  now: boolean;
  /** the kind of the last change, for its colour */
  change?: Instant;
}

export function reading(t: Timeline, steps: Step[], time: number): Word[] {
  const words = new Map<number, Word>();
  const order: number[] = [];
  for (const st of steps) {
    if (st.start > time) break;
    const now = time < st.start + st.duration;
    const c = st.correction;
    if (!c) {
      const s = t.segments[st.segment]!;
      words.set(st.segment, { segment: st.segment, text: s.text, join: !!s.join, paragraph: !!s.paragraph, now });
      order.push(st.segment);
      continue;
    }
    const w = words.get(c.target);
    if (!w) continue;
    w.change = c.instant;
    w.now = now;
    if (c.kind === "strike") w.struck = c.struck ?? [0, w.text.length];
    else if (c.kind === "retrace") {
      w.text = c.result ?? w.text;
      w.retraced = true;
    } else if (c.result) {
      const old = w.text.replace(/[,.;:!]$/, "");
      const base = c.result.startsWith(w.text) ? w.text : c.result.startsWith(old) ? old : "";
      w.text = c.result;
      w.added = [base.length, c.result.length];
    }
  }
  return order.map((i) => words.get(i)!);
}
