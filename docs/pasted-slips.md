# Manuscripts with pasted slips, made from the photographs

`tools/make_pasted.py` makes a 3D model (`public/manuscripts/<id>/manuscript.json`) for each manuscript in
`tools/pasted_manuscripts.json`. It reads the TEI in the `manus-data` repository and the photographs on
`img.andersen.sdu.dk`. `tools/make_print.py` makes A4 PDFs of the same models for printing and assembling.

```
python3 tools/make_pasted.py <path to manus-data> --cache /tmp/cache --check /tmp/check [--only <id>]
python3 tools/make_print.py <id> ... --cache /tmp/pcache --out <folder> [--dpi 150]
```

Made 31 December 2026 without an editor's review. Every model says so in its credit line.

## What the tool does

1. **Pages and slips from the TEI.** Every `pb` is a side (`3 recto`), a slip (`overklæbning`, `lap`,
   `seddel`) or the back of a slip (`bagside`). Paginated manuscripts (`"paginated": true`) turn page *p*
   into leaf (*p*+1)/2. `milestone unit="layer"` with `facs` counts as a `pb`.
2. **Which photograph is which.** The corpus convention is: the leaf's `pb` photograph shows the text
   beneath (slip lifted), and the slip's `forside` photograph shows the slip in place. ABC-Bogen and
   Hjertesorg are the other way round; this was checked by eye and set with `on` in the config.
3. **Registration.** The two photographs of one side are laid on each other with SIFT features. Because
   handwriting repeats, a feature is only compared with features near where it is expected (same place in
   the frame, or relative to a corner or the centre of the paper). Only a near shift is accepted (scale
   0.9–1.1, turn below 5°). A dense optical flow (at most 2 mm) corrects the rest.
4. **The slip's outline** is where the two photographs differ in colour, inside the paper they share,
   after their exposure has been matched. It is closed, smoothed and grown back over the paper's edge
   where the slip overhangs.
5. **Size.** The leaf's width from the manuscript description sets the scale. Without one, 39 px/mm in the
   original photographs is used; that is what the photographs of Psychen, Kometen and Den store Søslange
   measure.
6. **The back** of a slip comes from its `bagside` photograph, mirrored and turned 0° or 180°, whichever
   fits the outline. With no photograph of the back, a piece of blank paper from the leaf is used, and the
   slip's description says so.

The check pictures (`--check`) show the outline on both photographs and the back; every model was looked
at in them.

## Settings by hand (`tools/pasted_manuscripts.json`)

| Key | Means |
|---|---|
| `size`, `leaves` | Leaf size in mm, from the manuscript description (not yet published) |
| `on` | The page's photograph shows the slip in place (convention reversed) |
| `loose` | The slip was photographed on its own; `at` its top left corner on the leaf in mm (`bottom`, `middle` allowed for y), `width` its documented width |
| `corner` | Too little of the page is in view to register; the photographs are laid on each other by the paper's top left corner. Position status `derived` |
| `clip` | Cut the found outline to the documented height, from its top or bottom |
| `place` | Rectangle(s) `[x, y, w, h]` in mm, from the description or read off the red chalk outlines |
| `select` | The page's paper on its photograph, in original pixels (a slip lifted over the page's edge) |
| `split`, `count` | Slips that touch, to be cut apart |
| `over` | The slip lies on top of slips it overlaps |
| `drop` | Left out, with the reason |
| `blankVerso`, `blankBack` | Not photographed but empty after the description: shown as blank paper |
| `facs` | A `facs` that is not on the image server, replaced by the whole photograph |
| `facsMap` | The TEI's photographs replaced by the same photographs under other names on the image server (Iisjomfruen, kladde) |
| `against` | Several slips lifted one at a time: the slip is found by comparing with the photograph taken after it was lifted |
| `skip` | Page breaks left out (duplicates in the TEI) |

## Results

| `?ms=` | Shelfmark | Leaves | Slips | By hand |
|---|---|---|---|---|
| `abc-bogen-renskrift` | KB, Collin 36, 4°, II:39 | 1 | 1 | on |
| `anne-lisbeth-renskrift` | KB, Collin 36, 4°, II:52 | 7 | 5 | split |
| `den-lille-havfrue-kladde` | H.C. Andersens Hus, HCA XVIII 58 A | 17 | 2 | |
| `den-lille-idas-blomster-kladde` | KB, Collin 36, 4°, I:4 | 4 | 1 | clip |
| `den-store-soeslange-kladde` | KB, Collin 36, 4°, IV:122 | 5 | 6 | corner, loose, drop, over |
| `det-nye-aarhundredes-musa-kladde-c` | KB, Collin 36, 4°, III:80 | 3 | 4 | place, clip, over |
| `det-nye-aarhundredes-musa-renskrift` | KB, Collin 36, 4°, III:81 | 3 | 2 | |
| `et-godt-humeur-kladde` | KB, Collin 36, 4°, I:26 | 2 | 2 | corner |
| `hjertesorg-renskrift` | KB, Abrahams 3, nr. 3 (number not checked) | 1 | 1 | on |
| `iisjomfruen-kladde` | KB, Collin 36, 4°, III:82 | 19 | 26 | facsMap, against, place, clip, corner, skip |
| `hvad-gamle-johanne-fortalte-renskrift` | KB, Collin 36, 4°, IV:124 | 10 | 2 | corner |
| `hyrdinden-og-skorsteensfeieren-trykmanuskript` | KB, Abrahams 3, nr. 1 | 2 | 1 | loose |
| `iisjomfruen-renskrift` | H.C. Andersens Hus, HCA XVIII 79 A | 24 | 2 | loose |
| `lille-claus-og-store-claus-kladde` | KB, Collin 36, 4°, I:2 | 4 | 1 | |
| `paradisets-have-kladde` | H.C. Andersens Hus, HCA XVIII 59 A | 8 | 2 | loose, select, drop, facs |
| `pigen-som-traadte-paa-broedet-kladde` | KB, Collin 36, 4°, II:47 | 3 | 2 | corner |
| `skarnbassen-trykmanuskript` | KB, Collin 36, 4°, III:71 | 5 | 1 | |
| `tante-tandpine-renskrift` | KB, Collin 36, 4°, IV:128 | 6 | 4 | place, clip, blankVerso |
| `valdemar-daae-kladde` | KB, Collin 36, 4°, II:45 | 6 | 5 | place, clip, select, blankBack |
| `veirmoellen-renskrift` | KB, Collin 37, 4° | 2 | 2 | |

### Choices and guesses, per manuscript

- **Den lille Havfrue:** the slip on page 2 (1 verso) was photographed on its own and is left out. The slip on
  page 4 measures 257 mm, wider than the leaf (249 mm, itself an estimate in the description).
- **Den store Søslange:** slip "4a" on 4 recto is left out; the description does not say where it sat.
  The 1st slip on 3 verso is placed at (2, 134) mm after the description.
- **Det nye Aarhundredes Musa, kladde C:** the two slips on 1 recto are placed after the description
  (213 × 138 mm from 24 mm; 210 × 160 mm reaching the foot of the page). Where the second starts is a guess
  (115 mm), since the description's "45 mm further down" does not add up; it lies on top of the first.
  The slip on 3 recto reaches 40 mm above the leaf according to the description; the photographs do not show
  that part, so the model has only the part on the leaf (92 mm of 126 mm).
- **Det nye Aarhundredes Musa, renskrift:** leaf 4 has no photograph of its verso and is left out.
- **Iisjomfruen, kladde (whole manuscript):** the TEI points to photographs (`Collin_ms-2_036_lll_082_*`)
  that are on the image server only 105–1250 px wide. The same photographs in full size are
  `99123644666905763_0001`–`0098`. 61 were matched by image features; the rest, above all leaves 1–4,
  by the order of the series (slip in place, its back, the page beneath) and by eye. The three slips on
  2 recto were lifted one at a time and are found by comparing each photograph with the next. Many
  slips were set or cut to the sizes and places in the manuscript description (`place`, `clip`, status
  `derived`); the slips on 2 recto, 3 recto, 5 verso and 8 recto are placed from the description, not
  measured. Inserted extensions (*indklæbninger*) are not modelled as pieces of their own: where the TEI
  has no plain page break for a side, the photograph of the side with its extension is the leaf's picture.
  Erik Dal's notes, "[10] recto" and duplicated page breaks are left out.
- **Paradisets Have:** the cut-outs in the TEI are on the image server, as are the uncut originals with
  a scale bar. Both slips were photographed on their own and are laid after the description (upper half
  of 1r and 3r, 206 × 126 and 208 × 123 mm). Leaf 2 is left out: its photographs (`76A4265_cut`,
  `76A4266_cut`) are not on the image server under any name tried. The TEI gives 6 recto and 7 recto the
  same photograph; 7 recto is here the other half of that spread (`76A4275_cut_02`), a guess.
- **Iisjomfruen, renskrift:** leaf 22 recto has no photograph and is left out; the slip on 25 recto was
  photographed on its own and laid at the top of the leaf, scaled to the documented width of 215 mm.
- **Tante Tandpine:** heights cut to the description (4 recto 36 and 18 mm, 4 verso 72 mm). The slip on
  6 recto (202 × 22 mm) and the 2nd on 4 recto were placed by eye after the red chalk outlines. 6 verso is
  empty and not photographed: blank paper.
- **Valdemar Daae:** both slips on 1 recto are in one photograph. The strip at the top (202 × 40 mm) and the
  large slip (216 × 112 mm, from 139 mm) were placed by eye; the strip's back is blank paper. On the
  photograph of 1 recto the strip is folded up over the top edge, so the page's paper was set by hand.
- **Hyrdinden og Skorsteensfeieren:** the slip on 2 verso was photographed on its own and laid at the foot
  of the page.

### Left out

| Manuscript | Why |
|---|---|
| Psychen, renskrift (Knuthenborg) | Manuscripts from Knuthenborg and American collections get no 3D model (decision of 31 December 2026) |
| Keiserens nye Klæder | No pasted slips, only a loose enclosed one |
| Det nye Aarhundredes Musa, kladde B (III:79) | Holds only the back of a slip from III:80 |

The leaf 1 model of the Iisjomfruen draft (`iisjomfruen`), Psychen kladde and Kometen were made earlier and
are not touched; `iisjomfruen-kladde` is the whole draft.

## Print PDFs

One PDF per model, A4, duplex (flip on the long edge). Page 1 explains the assembly. Each leaf gets a
sheet with recto on the front and verso on the back, the slips' places dashed in red and a glue strip at the
spine. The slips follow on extra sheets, fronts first, then backs placed so that they meet after duplex
printing. One scale per manuscript: 100 %, or less if a leaf does not fit within 8 mm margins (then the scale
is printed on page 1). The layout is my own choice: the A4 PDF of Iisjomfruen that it was meant to follow
was not available.
