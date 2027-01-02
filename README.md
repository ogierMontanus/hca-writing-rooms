# H.C. Andersen's writing rooms

A web page with two rooms in 3D. The visitor walks around, finds the desk and opens a manuscript from it: leaf 1 of the draft of "Iisjomfruen" (Royal Danish Library, Collin 36, 4°, III, no. 82), with three pasted sections that can be lifted. Danish and English. Live: <https://ogiermontanus.github.io/hca-writing-rooms/>

| Address | Shows |
|---|---|
| `index.html` | Entrance with both rooms |
| `index.html#rolighed` | The balcony room at Rolighed |
| `index.html#nyhavn` | The Nyhavn room at the museum in Odense |
| `manuscript.html?ms=iisjomfruen` | A manuscript alone; without `ms`, the first in the list |
| `manuscript.html?ms=kometen-kladde2` | A manuscript of "Kometen", see below |
| `manuscript.html?ms=den-sidste-perle-renskrift1` | The first fair copy of "Den sidste Perle", folded as the letter Andersen sent; unfold it step by step, see `docs/folded-letter.md` |
| `manuscript.html?ms=keiserens-nye-klaeder-trykmanuskript` | "Keiserens nye Klæder" with the letter to Edvard Collin and the loose slip; `&view=4d` opens the 4D view, see below |
| `timelapse.html` | Experiment: the end of "Keiserens nye Klæder" written again, stroke by stroke, see below |

Above a manuscript, links lead back to the entrance and, for a work with several manuscripts, to that work's manuscripts (`index.html#vaerker/<work>`).

Add `?lang=en` before the `#` for English. In the rooms, `?ms=<id>` names the manuscript on the desk.

## Run

```
npm install
npm run dev          # opens a local server
npm run build        # static files in dist/
npm test             # rules, data file, sizes, geometry, walking
npm run test:e2e     # after a build; uses the Microsoft Edge installed on the computer
```

**In a room:** click the floor to walk, drag to look around, click a thing to read about it. Arrow keys walk and turn, A and D step sideways. Enter opens the manuscript at the desk, Esc closes it.
**Manuscript:** drag the paper to turn or lift it, or click a section. Drag the table to rotate; scroll or use the + and − buttons or keys to zoom. Other keys: ← → turn, ↑ ↓ lift and lower.

# The rooms

Everything in the rooms is drawn in code; pictures on the walls are only suggested. "Show certainty" colours each thing as *shown in the source*, *conjecture* or *added*. The mark is about whether a thing was there, not about its exact size or colour.

| | Rolighed | Nyhavn room |
|---|---|---|
| Source | Woodcut in *Illustreret Tidende* no. 829, 15 August 1875, p. 442 (HCA/1969/204) | The museum's photographs of the room, and its object pages |
| Scale | Desk set to 75 cm high (assumed) | Desk HCA/XIII-10, 86 × 131 × 67 cm |
| Room, calculated | 3.42 × 6.1 m, 2.92 m high | 4.15 × 6 m, 3.1 m high |
| Conjecture | The depth of the room, the rear wall and door, everything hidden in the woodcut | Sizes of all furniture except the desk; the view from the windows is simplified |
| Colour | Grey like the woodcut; only what was added has colour | After the photographs |
| Added | Manuscript; inkwell and pen HCA/XIII-25, 10 cm high, dish 22 cm | Manuscript |

- **Depth at Rolighed.** One drawing does not show how far away the rear of the picture is. The model assumes a horizontal angle of view of 48°. Another angle would make the room shorter or longer.
- **Chair at Rolighed.** The woodcut shows no rails in the back of the desk chair; they are added.
- **"Iisjomfruen"** was written in neither room. A note at the desk says so.
- **Turtle shell at Rolighed.** The object hanging under the shelf is read as a turtle shell. This was decided for this model.

## Photographs of the objects

In the Nyhavn room, clicking a thing, or resting the pointer on it, fills the box below the model. Clicking the box opens the museum's photographs with links to its object pages. "See the source" does the same for the pictures the room was built from.

The museum's photographs are **not** in this repository. The visitor's browser fetches them from Museum Odense's servers, and only when the box is opened. Numbers and addresses are in `src/rooms/nyhavn-photos.ts`; if the museum moves its files, the page shows a message and the link. No licence was found on the museum's pages: ask Museum Odense before relying on this.

The two woodcuts in `public/rooms/rolighed-1875-*.jpg` are from 1875 and out of copyright.

At Rolighed, clicking the view over the Sound shows Andersen's poem "Rolighed" (1872; public domain), in the wording of *Illustreret Tidende* no. 829, p. 440, with one misprint corrected. The same issue prints the woodcut (p. 442) but no description of the room. That the rooms were on the first floor with a balcony comes from Nicolaj Bøgh, "H.C. Andersens sidste Dage" (nos. 830–831), Niels Oxenvad's introduction on andersen.sdu.dk, and Elith Reumert, *H.C. Andersen og det Melchior'ske Hjem* (1925), which reproduces the woodcut as "Andersen i sit Altanværelse". The sheet hanging over the round table is in the woodcut; making it *Illustreret Tidende* is an addition.

The room's text also quotes Andersen's letter to Countess Mimi Holstein, Rolighed, 28 June 1874, about sitting on his balcony and watching the ships (printed in *Anderseniana* 1938, p. 290; taken from an OCR copy, not yet checked against the print).

Each room is one file, `src/rooms/rolighed.ts` or `src/rooms/nyhavn.ts`, in metres, with the sources in its notes. To add a room, write a `RoomDef` (`src/rooms/types.ts`), list it in `src/rooms/main.ts` and put a preview image in `public/rooms/<id>.jpg`. `manuscript` in the `RoomDef` says where a manuscript lies on the desk, and `manuscript.notes` can say, for each manuscript, how it relates to the room. Without a note, the desk says that the manuscript was put there for the model.

# The manuscript

A structural model: no folds, relief or paper texture yet.

## Slips placed from the TEI

`tools/place_snippets.py` puts pasted slips on the IIIF canvas of their leaf, using `pb/@select`. Method and results: [docs/pb-select-placement.md](docs/pb-select-placement.md).

## "Psychen" (1861)

`manuscript.html?ms=psychen-kladde`: the draft, Royal Danish Library, Collin 36, 4°, III:84. Six leaves with nine pasted slips, made by `tools/make_psychen.py`:

- **Place of each slip:** `pb/@select`, as above.
- **Outline:** from the photograph of the slip's back, mirrored, levelled and fitted to the slip's edges inside that rectangle. The image server is asked for the back turned by the same angle.
- **One hand measurement:** on 4 recto the backs of the two slips overlap a neighbouring sheet in the photograph; where their right ends are was read off the photograph by eye (`REACH` in the script).
- **Leaf size:** 215 × 268 mm, from the edition's manuscript description (unpublished).
- **Pictures:** fetched by the visitor's browser from `img.andersen.sdu.dk`; they are not stored in this repository.
- **Simplified:** the slips turn at the spine with their leaf. In reality each hangs on a small guard at the left or right side. Folds, such as the one on the slip that reaches below leaf 2, are not modelled.

## "Kometen" (1869)

Four models, made by `tools/make_kometen.py` from the facsimiles on the image server. Sizes and structure follow the edition's manuscript description, which is not yet published. No transcription is included.

| `?ms=` | Manuscript | Photographs |
|---|---|---|
| `kometen-skolemester` | "Vor gamle Skolemester", preparatory work. Royal Danish Library, Collin 36, 4°, V:10 | `99123644064205763_0001`–`0004` |
| `kometen-kladde1` | First draft, bifolium shown as two leaves; the lost continuation half transparent. NKS 2586 fol., II:2 | `99123883500105763_0001`–`0004` (envelope `0005`, `0006`) |
| `kometen-kladde2` | Second draft with the slip on 1 verso, which can be lifted; the lost half of leaf 3 half transparent. Collin 36, 4°, IV:117 | `99123644262505763_0001`–`0008` |
| `kometen-renskrift` | Fair copy. Collin 36, 4°, IV:118 | `99123644262405763_0001`–`0004` |

A piece with `"lost": true` is a leaf that is not preserved; `missing` on a leaf is the lost part of it. Both are drawn half transparent.

The sizes of the first draft are estimated from the photographs (the envelope as scale), and the outline of the slip was marked by eye. The gathering of the first draft (one bifolium) is not modelled.

## Manuscripts with pasted slips

Twenty more manuscripts with pasted slips (`?ms=abc-bogen-renskrift`, `tante-tandpine-renskrift`, …), made by `tools/make_pasted.py` from the TEI in `manus-data` and the photographs on the image server; A4 print PDFs by `tools/make_print.py`. Not yet reviewed by an editor. Method, settings, guesses and what was left out: [docs/pasted-slips.md](docs/pasted-slips.md).

## Writing timelapse (experiment)

`timelapse.html` shows the original ending of "Keiserens nye Klæder" (printer's copy, Odense Bys Museer HCA/XVIII-58-B, 4 recto, from "Saa gik Keiseren i Procession" to the signature) being written. Modelled on <http://omnitech.dk/handwriting/?speed=50&opacity=.2>, but nothing is typed in a font: the page fetches the facsimile, covers the ink with the colour of the paper, and gives the ink back pixel by pixel. The same address options: `?speed=` (50 is normal), `&opacity=` (how strongly the ink not yet written shows, 0–1, default .2); also `&colour=1` to keep the colours of the corrections.

- **Order of words and corrections**: the TEI in `manus-data` (`trykmanuskript_OBM-HCA-XVIII-58-B.xml`), line by line. `instant` says whether a change was made before the sentence was finished. `instant="true"`: drawn where it stands, before the pen goes on, since the new reading continues in the same line (blue). `instant="false"`, readings marked *senere*: drawn when the sentence is finished (red). `instant="unknown"`: also when the sentence is finished (violet). The colours fade to ink.
- **Order inside a word is computed, not observed**: the ink is thinned to a skeleton and walked from the left, keeping direction at branches; dots and ticks last. Where the strokes of two lines touch, and where a strike-through lies over the letters, the ink is divided approximately.
- **Data**: `tools/timelapse/keiserens-nye-klaeder.json` says where the lines, words and corrections are (read off the facsimile by eye, with the TEI next to each correction). `python tools/make_timelapse.py tools/timelapse/keiserens-nye-klaeder.json --cache <folder>` writes `public/timelapse/keiserens-nye-klaeder/ink.png` (segment and pen position per pixel) and `timeline.json`. Needs numpy, scipy, scikit-image and Pillow.
- **Not done**: the added ending on the loose slip (5 recto, "Men han har jo ikke noget paa!"), the rest of the manuscript, English.

## "Keiserens nye Klæder" and the 4D view

`manuscript.html?ms=keiserens-nye-klaeder-trykmanuskript`: the wrapper and four leaves of the printer's copy (Museum Odense, HCA/XVIII-58, stolen in 1992; earlier photographs), with the letter to Edvard Collin of 25 March 1837 and the loose slip beside them. Written by `tools/make_keiserens.py`; then run `link_opm.py` and `link_msdesc.py`. The size of the leaves is an estimate from the manuscript description; the sizes and places of the letter and slip are assumed. Not reviewed by an editor.

**4D view** ("4D-visning", or `&view=4d`): the writing timelapse below is laid on leaf 4 recto of the model; the next stage shows the letter and outlines in red the passage it asks to have deleted. The explanations follow the genesis history. It is all data: a piece with `"kind": "loose"` lies beside the manuscript and is not turned, and `writing` (type `Writing` in `src/model/manuscript.ts`) names the leaf, the timeline folder, the crop of the photograph and the stages.

## Image server

The facsimiles come from the image server of the H.C. Andersen Centre, `img.andersen.sdu.dk`, which follows the [IIIF Image API 2](https://iiif.io/api/image/2.1/). They are fetched by the visitor's browser and are not stored in this repository. The server allows requests from other sites.

Example: <https://img.andersen.sdu.dk/iiif/2/99123798549505763_0051.tif/full/1200,/0/default.jpg>

```
https://img.andersen.sdu.dk/iiif/2/{identifier}/{region}/{size}/{rotation}/{quality}.{format}
```

| Part | In the example | Other values |
|---|---|---|
| identifier | `99123798549505763_0051.tif` | record number, `_`, image number with four digits |
| region | `full` | `x,y,width,height` in pixels of the original; `square`; `pct:x,y,w,h` |
| size | `1200,` (1200 px wide) | `,800` (800 px high); `full`; `pct:50`; `!w,h` |
| rotation | `0` | `90`, `180`, `270`; `!0` mirrors |
| quality.format | `default.jpg` | `gray`, `bitonal`; `png`, `tif` |

Size and scan data of one image: `.../{identifier}/info.json`. The resolution stated there (400 dpi) does not agree with the measured size of the leaves; do not use it as a scale.

## Embed

```ts
import { createManuscriptViewer } from "./src/index";
const viewer = createManuscriptViewer(element, { manuscriptUrl: "manuscripts/iisjomfruen/manuscript.json", lang: "da", closable: true });
await viewer.ready;
viewer.addEventListener("close", () => { /* back to the room */ });
// viewer.open(), viewer.close(), viewer.setLanguage("en"), viewer.dispose()
```

## Pages in the edition

Under "Leaves and parts" the viewer links each side of each leaf and pasted section to the same page in the edition at <https://beta.auh.sdu.dk/opm/>; the links open in a new tab. The address is `page` on `front` and `back` in the data file, written by `tools/link_opm.py`, which matches the sides by the image on the image server. "Iisjomfruen" uses photographs kept here, so its sides are matched by the edition's name for the page; the strip is on leaf 13 recto there. The script finds the editions itself from the list of works, and a photograph the edition shows cut out (`_cut`) counts as the same image. Run it again after `make_kometen.py`, `make_psychen.py` or `make_pasted.py`. Without a link (31 December 2026): the lost leaf of the first draft of "Kometen"; "Hjertesorg", "Lille Claus og store Claus" and "Veirmøllen", which are not in the edition; and the slips on 2 verso in "Et godt Humeur" and in the printer's copy of "Hyrdinden og Skorsteensfeieren", whose photographs the edition leaves out. `tests/manuscripts.test.ts` lists them.

## Manuscript descriptions

Under the shelfmark the viewer links to the manuscript description of the work, in a new tab, but only where manus-data says the description is published: the work's `data/articles/<work>/index.xml` lists `msDesc_<work>.xml` and the file is there. The address is `msDesc` in the data file, written by `tools/link_msdesc.py` from a checkout of manus-data (`python tools/link_msdesc.py ../manus-data`). The descriptions are on the edition's beta site for now, `https://beta.auh.sdu.dk/opm/<work>/msDesc/001.html`; when the live address is known, change `MSDESC` in the script and run it again, as also after `make_kometen.py`, `make_psychen.py` or `make_pasted.py`. With a description (31 December 2026): "Anne Lisbeth", "Den lille Havfrue", "Den store Søslange", "Hyrdinden og Skorsteensfeieren", "Iisjomfruen" (both manuscripts), "Psychen" and "Skarnbassen". `tests/manuscripts.test.ts` lists them.

## Sources

| What | From |
|---|---|
| Order, sides and hinges | `HCA-a4-2.pdf`, pages 1–6 |
| Sizes | msDesc in `manus-data` (`msDesc_iisjomfruen.xml`) |
| Positions and images | Photographs 99123644666905763_0001 to 0006, and 0068 and 0069 for the strip (Maja Atterstig, Royal Danish Library) |
| Explanation | `forside.docx`; piece descriptions from the msDesc |
| Blue edits | Readings marked `wit="beta"` in the edition, checked against the colour in photograph 0001 |

`HCA-a4-2.pdf` and `forside.docx` are kept in `input/`, which is not in the repository.

## Rights

© 2026 Holger Berg. Copyright and licences for individual images are stated separately:

| Images | Rights |
|---|---|
| `public/manuscripts/iisjomfruen/` (Royal Danish Library) | CC0. Photo: Maja Atterstig |
| `public/rooms/rolighed-1875-*.jpg` | Out of copyright (1875) |
| Facsimiles of "Psychen" (not in this repository) | Royal Danish Library, on `img.andersen.sdu.dk`; no licence stated here |
| Facsimiles of "Kometen" (not in this repository) | On `img.andersen.sdu.dk`; rights not checked |
| Facsimiles of the manuscripts with pasted slips (not in this repository) | Royal Danish Library and H.C. Andersens Hus, on `img.andersen.sdu.dk`; rights not checked |
| Facsimile of "Keiserens nye Klæder" (not in this repository); `public/timelapse/keiserens-nye-klaeder/ink.png` is derived from it | © Odense Bys Museer (rights holder of the photograph), on `img.andersen.sdu.dk`; stated on the page under the facsimile |
| Photographs in the Nyhavn room (not in this repository) | Museum Odense; no licence found |

## Accuracy

Measured with `npx playwright test position`, then `python tools/check_position.py --photos <folder>`. Target: 2 mm.

| | Result |
|---|---|
| A on 1 recto, against photograph 0001 | 95 % of points within 0.1 mm |
| B on 1 verso, against photograph 0004 | Median 2.2 mm, 95 % within 4.0 mm: **misses the target**. With perspective taken out: within 0.1 mm |
| Red chalk lines on the leaf | 0.5 mm (A, top), 0.6 mm (A, bottom) and 0.3 mm (B, top) from the section's edge, median |
| Sizes against the msDesc | Within 2 mm, except the short end of the leaf (264.0, described 269) and of B (69.5, described 72) |

The photographs of the two sides do not agree with each other in perspective. The model follows the recto, so the verso is adjusted to it. That is the whole of B's deviation.

## The strip

The first section pasted over 1 recto is no longer there. Andersen turned it over and used the other side on leaf 14 recto. The model puts it back under section A; the viewer says where it is today, with a photograph of leaf 14.

| | |
|---|---|
| Front on leaf 1 | Photograph 0069: title "Iisjomfruen", "Det er et herligt Land Schweitz" |
| Back on leaf 1 | Photograph 0068, cut out: "I Vintertid da Klippevæggene" |
| Direction of writing | The same on both sides. The msDesc notes no difference (as it does for a section on 2 recto), and the mended hole, a tear and the cut edge match when one photograph is mirrored, not turned by 180° |
| Match of the two sides | Seven points, within 0.35 mm |
| Place on leaf 1 | **Assumed**: as high as section A still covers it. The sources do not give it. The strip ends "som var[e]", and the third line of the leaf begins "vare bange for", so it may have replaced the first two lines |
| Order | Derived from the text (genesis history): after the leaf itself, before section A |
| Hidden part | 6.9 mm at the guard are not visible in photograph 0069 and are filled in with paper colour |

"Leaf 14" is the number written on the leaf; the msDesc counts it as 13. The genesis history has "14 recto" in its table but "14 verso" in the running text. The photograph shows the recto.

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
- `backBox` (optional): the area the back image covers, where it differs from `box`,
- `front.image` and `back.image`, each as seen when looking at that side,
- `attach`: the leaf, `recto` or `verso`, and `layer` (1 lies on the leaf, 2 on top of 1),
- `label`, `description` and `status` (`measured`, `derived` or `assumed`),
- `today` (optional) for a piece that is elsewhere now: `place`, `text` and `image`.

Further leaves are entries with `kind: "leaf"`, in reading order. Only hinges at the spine are supported.

## More manuscripts

Every folder in `public/manuscripts/` with a `manuscript.json` is a manuscript. No code is needed: put the data file and its images in `public/manuscripts/<id>/`, with the folder's name as `id` in the file. When the site is built, the files are checked and listed in `manuscripts/index.json`, which the pages read. While `npm run dev` is running, the list follows the folder. A faulty file stops the build.

Then the manuscript

- is counted under its work on the entrance page and listed in the two overviews (below), opening as `manuscript.html?ms=<id>`,
- can be chosen at the desk in every room, once there is more than one,
- lies on the desk as its first leaf, with what is pasted on that leaf's recto today (pieces with `today` are left out).

Two optional fields in the data file are for the lists: `name`, e.g. "Kladden til ”Iisjomfruen”" (otherwise the `title`), and `summary`, one line for the entrance page. The list is ordered by `id`.

## Overviews by work and by collection

The entrance shows each work with its title and the number of its manuscripts, nothing more. Two pages list the manuscripts themselves, each with a small picture of its first leaf and the slips on it:

| Address | Shows |
|---|---|
| `index.html#vaerker` | Each work, the number of its manuscripts, and the manuscripts; `#vaerker/<work>` goes to one work |
| `index.html#samlinger` | Each collection (Collinske, Abrahamske, H.C. Andersens Hus …) with its manuscripts; `#samlinger/<collection>` goes to one |

A collection with more than five manuscripts gets a filter menu: work (buttons, or a drop-down when there are more than eight works) and kind (preparatory work, draft, fair copy, printer's copy), each with its number, and a search field for title and shelfmark.

Work and collection come from `src/data/register.json`, which is built into `manuscripts/overview.json`:

- `works`: id, title in da and en, and `ehdm`, the work's dossier at beta.auh.sdu.dk/opm, where there is one. The ids are the folder names in manus-data.
- `collections`: id, name, institution, and `match`, a regular expression on the shelfmark. A manuscript belongs to the first collection that matches, so differently spelled shelfmarks still land together.
- `manuscripts` (optional per manuscript): `work`, `kind` and `collection` where they cannot be read from the id, the name or the shelfmark. Otherwise the work is the longest work id the manuscript's id begins with, and the kind is read from the name.

**Manuscripts without a model.** Manuscripts from American collections and from Knuthenborg are not modelled, because the rights to them and to reproductions of them lie with the institution or owner. They are listed in `manuscripts` with `name`, `shelfmark`, `collection` and `withoutModel`: a text on the rights and a link to the manuscript in EHDM. The overviews show them as an empty sheet with that text and link, and they count under their work. Today this is one manuscript, the fair copy of "Psychen" at Knuthenborg.

A manuscript that cannot be placed is still listed (under "Andre samlinger" if no collection matches), the build names it, and `npm test` fails until the register is filled in.

`tools/extract_pieces.py` made the outlines and images. `tools/extract_strip.py` did the same for the strip. They replace only measured values in the data file, not the texts.
