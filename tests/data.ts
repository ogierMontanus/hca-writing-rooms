import { readFileSync } from "node:fs";
export const raw = (): any => JSON.parse(readFileSync("public/manuscripts/iisjomfruen/manuscript.json", "utf-8"));

/** A made-up fourth piece on top of A; reuses the images of B. */
export function withFourthPiece(): any {
  const m = raw(), b = m.pieces.find((p: any) => p.id === "B");
  const flip = ([x, y]: [number, number]) => [215 - x, y - 120];
  m.pieces.push({ ...b, id: "C", label: { da: "Prøvestykke", en: "Test piece" }, description: undefined, outline: b.outline.map(flip),
    box: [0.7, 67.6, 217.3, 155.8], attach: { to: "leaf1", side: "recto", layer: 2, hinge: "spine" } });
  return m;
}
