import { readdirSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { reading, schedule, type Timeline } from "../src/timelapse/schedule";

const load = (id: string): Timeline => JSON.parse(readFileSync(`public/timelapse/${id}/timeline.json`, "utf-8"));
const png = (id: string) => {
  const b = readFileSync(`public/timelapse/${id}/ink.png`);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
};

describe.each(readdirSync("public/timelapse"))("timelapse %s", (id) => {
  const t = load(id);
  const { steps, total } = schedule(t);
  const stepOf = (segment: number, correction = false) => steps.findIndex((s) => s.segment === segment && !!s.correction === correction);

  it("the ink picture covers the region", () => {
    expect(png(id)).toEqual(t.region.slice(2));
  });

  it("draws every word and figure once, and every correction once", () => {
    const flow = t.segments.flatMap((s, i) => (s.kind === "word" || s.kind === "figure" ? [i] : []));
    expect(steps.filter((s) => !s.correction).map((s) => s.segment).sort((a, b) => a - b)).toEqual(flow);
    expect(steps.filter((s) => s.correction).map((s) => s.correction!.id).sort()).toEqual(t.events.map((e) => e.id).sort());
    steps.forEach((s, i) => i && expect(s.start).toBeGreaterThanOrEqual(steps[i - 1]!.start + steps[i - 1]!.duration));
    expect(total).toBeGreaterThan(steps.at(-1)!.start);
  });

  it("instant=\"true\" comes right after its word, the rest after the end of the sentence", () => {
    for (const e of t.events) {
      const at = stepOf(e.target), done = steps.findIndex((s) => s.correction?.id === e.id);
      if (e.instant === "true") {
        expect(steps.slice(at + 1, done).every((s) => s.correction)).toBe(true);
        continue;
      }
      const end = t.segments.findIndex((s, i) => i >= e.target && s.sentenceEnd);
      expect(done).toBeGreaterThan(stepOf(end));
    }
  });

  it("the reading text ends as the reading text of the TEI", () => {
    const words = reading(t, steps, total);
    const text = words.map((w, i) => {
      const s = w.struck ? w.text.slice(0, w.struck[0]) + w.text.slice(w.struck[1]) : w.text;
      return s + (i < words.length - 1 && !w.join ? " " : "");
    }).join("").replace(/\s+/g, " ").trim();
    if (id === "keiserens-nye-klaeder") {
      expect(text).toContain("Slæb han har! og Kjolen, hvor den sidder velsignet!” – Ingen vilde lade");
      expect(text).toContain("Ingen af Keiserens Klæder havde gjort saadan Lykke.");
      expect(text).toContain("i Procession eller træder op i Folkeforsamling!” sagde Keiseren; og hele Byen");
      expect(text).toMatch(/^Saa gik Keiseren i Procession under en deilig Thronhimmel/);
    }
  });

  it("a higher speed is shorter", () => {
    expect(schedule(t, 100).total).toBeLessThan(total);
  });
});
