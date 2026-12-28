# Manuscript viewer: "Iisjomfruen", leaf 1

A structural 3D model of leaf 1 of H.C. Andersen's draft of "Iisjomfruen" (Royal Danish Library, Collin 36, 4°, III, no. 82) with its two pasted sections. The reader can turn the leaf, find the sections and lift them. This is phase 1, structure only: no folds, relief or paper texture.

## Run

```
npm install
npm run dev          # opens a local server; add ?lang=en for English
npm run build        # static files in dist/
npm test             # rules, data file, sizes, geometry
npm run test:e2e     # after a build; uses the Microsoft Edge installed on the computer
```

Drag the paper to turn or lift it, or click a section. Drag the table to rotate; scroll or use the + and − buttons or keys to zoom. Other keys: ← → turn, ↑ ↓ lift and lower.

## Embed

```ts
import { createManuscriptViewer } from "./src/index";
const viewer = createManuscriptViewer(element, { manuscriptUrl: "manuscripts/iisjomfruen/manuscript.json", lang: "da", closable: true });
await viewer.ready;
viewer.addEventListener("close", () => { /* back to the room */ });
// viewer.open(), viewer.close(), viewer.setLanguage("en"), viewer.dispose()
```

## Sources

| What | From |
|---|---|
| Order, sides and hinges | `HCA-a4-2.pdf`, pages 1–6 |
| Sizes | msDesc in `manus-data` (`msDesc_iisjomfruen.xml`) |
| Positions and images | Photographs 99123644666905763_0001 to 0006 (Maja Atterstig, Royal Danish Library) |
| Explanation | `forside.docx`; piece descriptions from the msDesc |
| Blue edits | Readings marked `wit="beta"` in the edition, checked against the colour in photograph 0001 |

Check the library's terms before the images are published.

## Accuracy

Measured with `npx playwright test position`, then `python tools/check_position.py --photos <folder>`. Target: 2 mm.

| | Result |
|---|---|
| A on 1 recto, against photograph 0001 | 95 % of points within 0.1 mm |
| B on 1 verso, against photograph 0004 | Median 2.2 mm, 95 % within 4.0 mm: **misses the target**. With perspective taken out: within 0.1 mm |
| Red chalk lines on the leaf | 0.5 mm (A, top), 0.6 mm (A, bottom) and 0.3 mm (B, top) from the section's edge, median |
| Sizes against the msDesc | Within 2 mm, except the short end of the leaf (264.0, described 269) and of B (69.5, described 72) |

The photographs of the two sides do not agree with each other in perspective. The model follows the recto, so the verso is adjusted to it. That is the whole of B's deviation.

## Assumptions

- Paper thickness (0.1 mm) is a guess. The gap between layers is exaggerated so that they can be told apart.
- 3.5 mm of A are taken to be hidden under the guard, which brings its width into agreement with the msDesc.
- A and B turn with the leaf. In reality their guards are fixed to the cover.
- The way the paper bends while it moves is not measured.
- **Blue ink.** All blue edits on A are explained as later than the reading at Ingemann's in Sorø; B, written in blue throughout, belongs to the rewriting at Maxen. This was decided for this model. The published genesis history places the blue reworking at Maxen, without setting the edits on A apart.
- Four `beta` readings on A look black or brown in the photograph and are not highlighted: "Lad os nu engang", "opad", "hvor", and "lad os" before "stige".

## The data file

`public/manuscripts/<id>/manuscript.json` holds everything about the object. All lengths are millimetres on the recto of the leaf: origin top left at the spine, x to the right, y down, also for pieces on the verso. The types are in `src/model/manuscript.ts`; a faulty file is rejected with a list of all problems.

To add a piece, no code is needed. Add an entry to `pieces` with

- `outline` (closed polygon) and `box` (the area its two images cover),
- `front.image` and `back.image`, each as seen when looking at that side,
- `attach`: the leaf, `recto` or `verso`, and `layer` (1 lies on the leaf, 2 on top of 1),
- `label`, `description` and `status` (`measured`, `derived` or `assumed`).

Further leaves are entries with `kind: "leaf"`, in reading order. Only hinges at the spine are supported.

`tools/extract_pieces.py` made the outlines and images. It replaces only measured values in the data file, not the texts.

## Not included yet

The strip in photograph 0069. Its original position on 1 recto is not documented in the sources used here.
