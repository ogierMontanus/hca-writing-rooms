# Placing pasted slips on their leaf with `pb/@select`

Tried on the TEI files in `manus-data` (December 2026). **It works** for slips that were photographed lying on their leaf: `@select` gives the slip's rectangle, and the rectangle only needs a small correction, measured from the photographs, to sit on the canvas of the leaf.

## What `@select` holds

```xml
<pb ed="ms" n="1 recto, overklæbning, forsiden" facs="….tif" select="0,958,8935,4080"/>
```

`x,y,width,height` in pixels of the image named by `@facs`, origin top left. It is the same form as the region in a IIIF image address, so `…/{facs}/{select}/full/0/default.jpg` on `img.andersen.sdu.dk` returns the snippet.

It is used for two things:

| Use | Meaning of the rectangle | Handled here |
|---|---|---|
| Pasted slip (`@n` contains "overklæbning" or "lap") | Where the slip lies in a photograph of the leaf | Yes |
| One page of a two-page photograph | Which part of the photograph is the page | As the canvas of that leaf |

## Method

1. **Read the TEI.** Page breaks with `@n` of the form "1 verso" are leaves. Page breaks with `@select` and a slip word in `@n` are snippets. Commented-out page breaks are ignored.
2. **Canvas.** Each leaf gets a canvas of the size of its photograph, or of its own `@select` when the photograph shows two pages.
3. **Start position.** `x,y` of the slip's `@select` is already close to its place on the leaf, because both photographs were taken with nearly the same framing.
4. **Correct the framing.** Square patches are taken from the slip photograph *outside* the rectangle, that is, from the leaf visible around the slip. Each is searched for in the leaf photograph (normalised cross-correlation on copies up to 2000 px wide, both shrunk to the same pixels per original pixel, since one photograph may be a crop of a single page). A shift, rotation and scale are fitted to the matches, discarding those that disagree (RANSAC).
5. **Which leaf.** Every leaf photograph of the manuscript is tried, and the one with the most agreeing patches is chosen. A match is accepted only if at least 8 patches, and at least half of those found, agree. This does not rely on `@n`.
6. **Place.** The four corners of the rectangle are moved with the fitted transform. Their bounding box, in pixels of the leaf canvas, is the placement.
7. **Write.** An IIIF Presentation 3 manifest paints each snippet on its leaf: `target: canvas#xywh=x,y,w,h`. Where a slip reaches past the edge of the leaf photograph, the manifest trims snippet and target to the canvas. A preview image shows the leaf without and with the slip.

## Run

```
python tools/place_snippets.py <TEI file> ... --cache <scratch folder> --out <folder>
```

Needs numpy and Pillow and access to `img.andersen.sdu.dk`. The six files above take a few minutes. Images, previews and manifests are not stored in this repository.

## Results

17 slips placed. Placement and correction are in pixels of the leaf canvas; on these scans 1 mm is roughly 39 pixels (estimated from leaves about 214 mm wide). A negative number means that the slip reaches past the edge of the leaf photograph. "Matching patches" is agreeing / found.

| Manuscript | Leaf | Photograph | `@select` | Placement on the canvas | Correction x,y (px) | Matching patches | Spread (px) |
|---|---|---|---|---|---|---|---|
| “Kometen” IV:117 | 1 verso | `0002` | `0,4489,8528,4276` | `-7,4462,8533,4283` | -4,-24 | 104/104 | 2.9 |
| III:84 | 1 recto | `0001` | `0,0,8541,5594` | `-119,-16,8547,5599` | -116,-14 | 101/103 | 2.6 |
| III:84 | 1 verso | `0004` | `0,5521,8640,2463` | `18,5509,8640,2464` | 18,-12 | 173/173 | 2.1 |
| III:84 | 2 recto | `0007` | `13,6646,8522,5850` | `-45,6683,8534,5862` | -52,43 | 139/140 | 4.9 |
| III:84 | 2 verso | `0010` | `0,0,8711,3707` | `-60,-183,8717,3727` | -57,-173 | 109/112 | 3.4 |
| III:84 | 2 verso | `0012` | `0,7010,8722,2987` | `-85,6941,8728,3011` | -82,-57 | 161/167 | 3.5 |
| III:84 | 3 recto | `0015` | `0,3819,8519,1660` | `24,3835,8526,1674` | 28,23 | 182/182 | 5.9 |
| III:84 | 4 recto | `0019` | `0,4516,8585,5593` | `-21,4512,8583,5594` | -22,-4 | 107/107 | 5.1 |
| III:84 | 5 recto | `0023` | `0,5406,8599,2245` | `45,5434,8595,2249` | 43,30 | 177/177 | 5.1 |
| III:81 | 1 recto | `0001` | `0,958,8935,4080` | `-6,943,8959,4128` | 6,9 | 131/131 | 2.6 |
| III:81 | 3 recto | `0007` | `0,1452,9032,3955` | `-22,1423,9038,3969` | -19,-22 | 135/135 | 3.7 |
| III:81 | 4 recto | `0011` | `0,4670,8942,2177` | `-27,4653,8945,2179` | -26,-16 | 132/132 | 3.7 |
| IV:24 | 1 verso | `0002` | `0,4994,8507,5726` | `24,5010,8508,5727` | 24,16 | 97/97 | 1.9 |
| IV:24 | 3 verso | `0008` | `0,2691,8462,4048` | `-25,2640,8486,4103` | -13,-24 | 114/114 | 2.8 |
| IV:24 | Not placed | `0011` | `0,0,8469,10753` | | | | |
| IV:24 | Back of slip | `0012` | `0,10518,8353,2347` | | | | |
| IV:24 | Not placed | `0011` | `0,10541,8469,2335` | | | | |
| IV:24 | Back of slip | `0012` | `0,10518,8353,2347` | | | | |
| IV:24 | 4 recto | `0013` | `0,7537,8386,1161` | `-109,7525,8388,1168` | -108,-8 | 200/203 | 5.1 |
| IV:24 | 4 verso | `0016` | `0,9546,8507,1219` | `-36,9526,8509,1232` | -35,-14 | 222/222 | 2.6 |
| Psyche, Knuthenborg | 5 verso | `cut` | `0,2387,3834,991` | `40,2396,3835,993` | 40,10 | 35/35 | 1.9 |
| III:79 | Back of slip | `0002` | `0,10030,8355,1902` | | | | |

### What came out besides the positions

- **The correction is small but needed:** at most 172 px (about 4 mm). The spread after correction is 6 px (about 0.15 mm) or less.
- **The choice of leaf is clear-cut:** in the final run no other leaf passes the acceptance rule for any slip.
- **Sampling does not matter much:** two runs with a different spacing of the patches (90 and 140 px) put all 16 slips they shared on the same leaf, within 2 px.
- **"Kometen": the slip is on 1 verso.** Its `@n` says "1 recto, overklæbende lap, forside", but the leaf around it is 1 verso. Please check the TEI.
- **"Kometen": `@select` fits the slip better than the outline marked by eye** in `tools/make_kometen.py` (another branch), which lies several millimetres too low.

## Limits

- **A slip that fills the photograph cannot be placed.** Nothing of the leaf shows around it. This is the case for both slips on the tall photograph `…0011` in IV-24.
- **Backs of slips are not placed.** They are not seen on the leaf.
- **A slip reused from another manuscript** (III-79, from III-80) is not placed.
- **Rectangle, not outline.** `@select` is an upright rectangle. A slip with a slanting or torn edge brings a strip of the leaf under it along. An exact outline needs a polygon (`<zone points="…">` in a TEI `<facsimile>`).
- **The accuracy figure is the spread of the matches**, not a measurement against the paper. It shows how well the two photographs agree on the flat parts of the leaf.
- **Folds and several layers.** A slip is painted flat. Layers are painted in document order, which need not be the order in which they were glued.

## Not tried

The Iisjomfruen model in this repository cannot use the method as it stands: the page breaks in its TEI have no `@select`.
