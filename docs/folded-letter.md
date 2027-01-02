# A manuscript folded as a letter

The first fair copy of "Den sidste Perle" (Museum Odense, HCA/2024/10; `?ms=den-sidste-perle-renskrift1`) is one
double leaf that Andersen folded and sent to N.C.L. Abrahams at the end of October 1852. The viewer opens it folded
up; "Fold ud" unfolds it one view at a time, and each view tells part of how the manuscript came down to us,
backwards in time: the auctions of 2024 and 1986, the note by Arthur Abrahams, the letter folding, Andersen's letter.
Leaves can only be turned once it lies open. Until then the "Fold ud" button is framed in red, and the caption and the hint over the stage link to the next step. The data file is written by `tools/make_den_sidste_perle.py`.

## The data

`folding` in the data file (see `Folding` in `src/model/manuscript.ts`):

- `steps`, in the order of folding, on the closed manuscript seen from the front (1 recto up). A crease is the line
  `x = at` or `y = at` in mm on the leaf; the part `after` or `before` it turns 180° over the `front` or under the
  `back`. `{"turn": "round"}` turns the packet half round on the table, `{"turn": "over"}` turns it upside down.
- `views`: where the reader stops while unfolding. `at` is the number of steps still folded; there must be one at
  0 (open) and one at the number of steps (folded up, where the viewer starts).

Folding is only allowed for a manuscript without pasted slips. `src/scene/fold.ts` does the geometry: each crease
turns the paper rigidly about an axis just above or below the packet, so the layers stay in order. The grid of
each leaf is laid so that grid lines fall exactly on the creases.

## What is measured and what is guessed

| | Source |
|---|---|
| Leaf size 213 × 275 mm | Manuscript description (Finn Gredal Jensen, rev. 24.9.2025); there is no msDesc TEI yet |
| Folded "vandret på midten og to gange på langs" | Same description |
| Creases 60 and 137.5 mm from the spine, 138 mm from the top | Measured on the photographs of leaf 2 |
| Which panels go outside | Inferred: the two notes on 2 verso (Arthur Abrahams' note in the lower middle panel, "H. C. Andersen." in the lower outer panel) come on the outside, and the narrow panel at the spine (60 mm) lies innermost |
| Order of the folds (across first, then the two lengthwise) | Guess |
| The photographs | Cut at the paper's outer edge; the spine placed 213 mm from it, because each photograph shows a little of the facing page. Not corrected for skew |
