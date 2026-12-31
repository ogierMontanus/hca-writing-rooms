"""Write the manuscript.json files for the manuscripts of "Kometen" (1869).

    python tools/make_kometen.py --cache <scratch folder>

The facsimiles stay on the image server of the H.C. Andersen Centre; nothing is copied into the
repository. The script fetches previews, finds the paper in each picture and writes IIIF addresses
that cut out just that area (see README, "Image server").

Coordinates as in the other data files: millimetres on the recto of the leaf, origin top left at
the spine. Sizes are those of the manuscript description, except for the first draft, which the
description does not measure: there they are estimated from the photographs, with the envelope
(250 x 150 mm) as the scale. The outline of the pasted slip was marked by eye on photograph 0002.
Needs numpy, scipy and Pillow.
"""
import argparse, json, urllib.request
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage

IIIF = "https://img.andersen.sdu.dk/iiif/2"
OUT = Path(__file__).resolve().parent.parent / "public" / "manuscripts"
PREVIEW, WEB = 900, 1400          # widths in pixels


def T(da, en):
    return {"da": da, "en": en}


class Photo:
    """One facsimile and the area of the paper in it."""

    def __init__(self, record, number, cache):
        self.url = f"{IIIF}/{record}_{number:04d}.tif"
        name = cache / f"{record}_{number:04d}.jpg"
        if not name.exists():
            urllib.request.urlretrieve(f"{self.url}/full/{PREVIEW},/0/default.jpg", name)
        with urllib.request.urlopen(f"{self.url}/info.json") as r:
            info = json.load(r)
        grey = np.asarray(Image.open(name).convert("L"), float)
        self.scale = info["width"] / grey.shape[1]
        # The background is dark grey. Keep the largest light area; ink that reaches the edge is closed over.
        mask = ndimage.binary_opening(grey > 105, iterations=2)
        labels, n = ndimage.label(mask)
        mask = labels == 1 + int(np.argmax(ndimage.sum(mask, labels, range(1, n + 1))))
        mask = ndimage.binary_closing(np.pad(mask, 20), iterations=12)[20:-20, 20:-20]
        self.mask = ndimage.binary_fill_holes(mask)
        ys, xs = np.nonzero(self.mask)
        self.box = (xs.min(), ys.min(), xs.max() + 1, ys.max() + 1)

    def trim(self):
        """Box from the median edges, for a photograph where the pins that hold the paper reach the frame."""
        m = self.mask
        h, w = m.shape
        cols, rows = m[:, w // 10: -w // 10], m[h // 10: -h // 10]
        first = lambda a: int(np.median(np.argmax(a, axis=1)))
        self.box = (first(rows), first(cols.T), w - first(rows[:, ::-1]), h - first(cols.T[:, ::-1]))
        return self

    def crop(self, box=None):
        """IIIF address of the paper, or of a part of it given in preview pixels."""
        x0, y0, x1, y1 = (round(v * self.scale) for v in (box or self.box))
        return {"image": f"{self.url}/{x0},{y0},{x1 - x0},{y1 - y0}/{WEB},/0/default.jpg"}

    def outline(self, width, height, top=0.0, steps=24):
        """The edge of the paper in mm on a leaf of this size, clockwise from the top left."""
        x0, y0, x1, y1 = self.box
        m = self.mask[y0:y1, x0:x1]
        h, w = m.shape

        def edge(a, i):           # first paper pixel along column i, median of its neighbours
            lo, hi = max(0, i - 8), min(a.shape[1], i + 9)
            col = a[:, lo:hi]
            return float(np.median(np.argmax(col, axis=0)[col.any(axis=0)]))

        xs = np.linspace(0.02 * w, 0.98 * w, steps).astype(int)
        ys = np.linspace(0.02 * h, 0.98 * h, steps).astype(int)
        t = [(i, edge(m, i)) for i in xs]
        b = [(i, h - edge(m[::-1], i)) for i in xs]
        l = [(edge(m.T, j), j) for j in ys]
        r = [(w - edge(m.T[::-1], j), j) for j in ys]
        tl, tr = (l[0][0], t[0][1]), (r[0][0], t[-1][1])
        br, bl = (r[-1][0], b[-1][1]), (l[-1][0], b[0][1])
        ring = [tl, *t[1:-1], tr, *r[1:-1], br, *b[-2:0:-1], bl, *l[-2:0:-1]]
        return [[round(float(x) / w * width, 2), round(top + float(y) / h * height, 2)] for x, y in ring]


def rect(x0, y0, x1, y1):
    return [[x0, y0], [x1, y0], [x1, y1], [x0, y1]]


def leaf(ident, label, width, height, recto, verso, *, top=0.0, description=None, size=None, status="measured", missing=None):
    piece = {
        "id": ident, "kind": "leaf", "label": label,
        "outline": recto.outline(width, height, top), "box": [0, top, width, round(top + height, 2)],
        "front": recto.crop(), "back": verso.crop(),
        "status": {"outline": status, "position": "derived", "order": "derived"},
    }
    if description:
        piece["description"] = description
    if size:
        piece["documentedSize"] = size
    if missing:
        piece["missing"] = missing
    return piece


def size(w, h, source="Manuskriptbeskrivelsen til udgaven"):
    pair = lambda v: list(v) if isinstance(v, tuple) else [v, v]
    return {"width": pair(w), "height": pair(h), "source": source}


CREDIT = T("Faksimiler: billedserveren img.andersen.sdu.dk. Rettighederne til fotografierne er ikke undersøgt for denne model. Mål og opbygning efter manuskriptbeskrivelsen til udgaven (ikke udgivet).",
           "Facsimiles: the image server img.andersen.sdu.dk. The rights to the photographs have not been checked for this model. Sizes and structure follow the edition's manuscript description (unpublished).")


def manuscript(ident, title, name, summary, shelfmark, paragraphs, pieces, stages=(), notes=(), more=None, thickness=0.1):
    about = {"work": title, "paragraphs": list(paragraphs), "stages": list(stages), "notes": list(notes), "credit": CREDIT}
    if more:
        about["more"] = more
    data = {"format": 1, "id": ident, "title": title, "name": name, "summary": summary, "shelfmark": shelfmark, "units": "mm",
            "thickness": {"value": thickness, "status": "assumed"}, "about": about, "pieces": pieces}
    (OUT / ident).mkdir(parents=True, exist_ok=True)
    (OUT / ident / "manuscript.json").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(ident, len(pieces), "pieces")


def main():
    args = argparse.ArgumentParser()
    args.add_argument("--cache", required=True, type=Path)
    cache = args.parse_args().cache
    cache.mkdir(parents=True, exist_ok=True)
    photos = lambda record, n: {i: Photo(record, i, cache) for i in range(1, n + 1)}
    v10, k1 = photos("99123644064205763", 4), photos("99123883500105763", 4)
    k2, fair = photos("99123644262505763", 8), photos("99123644262405763", 4)

    # --- preparatory work ---------------------------------------------------------------------------------
    manuscript("kometen-skolemester", T("”Vor gamle Skolemester” (forarbejde til ”Kometen”)", "“Vor gamle Skolemester” (preparatory work for “Kometen”)"),
        T('”Vor gamle Skolemester” (til ”Kometen”)', '“Vor gamle Skolemester” (for “Kometen”)'), T('Forarbejde til ”Kometen” på to blade.', 'A preparatory work for “Kometen” on two leaves.'),
        "Det Kgl. Bibliotek, Collinske Samling 36, 4°, V:10",
        [T("Renskrift af et forarbejde, tidligst fra juli 1868. To løse blade i kvart. Sidste side er ubeskrevet.",
           "Fair copy of a preparatory work, from July 1868 at the earliest. Two loose quarto leaves. The last page is blank.")],
        [leaf("leaf1", T("Blad 1", "Leaf 1"), 215, 270, v10[1], v10[2], size=size(215, 270)),
         leaf("leaf2", T("Blad 2", "Leaf 2"), 213, 270, v10[3], v10[4], size=size((212, 214), 270))])

    # --- first draft ----------------------------------------------------------------------------------------
    lost = {"id": "lost", "kind": "leaf", "lost": True, "label": T("Tabt fortsættelse", "Lost continuation"),
            "description": T("Teksten slutter midt i en sætning på 2 verso. Resten må have stået på et løst blad eller et dobbeltblad, som ikke er bevaret. Her vist som ét halvt gennemsigtigt blad.",
                             "The text breaks off in the middle of a sentence on 2 verso. The rest must have been on a loose leaf or a bifolium that is not preserved. Shown here as one half-transparent leaf."),
            "outline": rect(0, 0, 211, 338), "box": [0, 0, 211, 338], "front": {"image": ""}, "back": {"image": ""},
            "status": {"outline": "assumed", "position": "derived", "order": "derived"}}
    manuscript("kometen-kladde1", T("”Kometen”, 1. kladde", "“Kometen”, first draft"),
        T('1. kladde til ”Kometen”', 'First draft of “Kometen”'), T('Dobbeltblad i folio. Den tabte fortsættelse er halvt gennemsigtig.', 'A folio bifolium. The lost continuation is half transparent.'),
        "Det Kgl. Bibliotek, Ny Kongelige Samling 2586 folio, II:2",
        [T("Andersen skrev eventyret i slutningen af januar 1869. Første kladde er et dobbeltblad i folio; den øverste halvdel af teksten på 1 recto er slettet.",
           "Andersen wrote the tale at the end of January 1869. The first draft is a folio bifolium; the upper half of the text on 1 recto is deleted."),
         T("Bladene er vist hver for sig. Fortsættelsen er tabt og står halvt gennemsigtig bagest.",
           "The two leaves are shown separately. The continuation is lost and stands half transparent at the back.")],
        [leaf("leaf1", T("Blad 1", "Leaf 1"), 211, 338, k1[1], k1[2], status="derived"),
         leaf("leaf2", T("Blad 2", "Leaf 2"), 211, 338, k1[3], k1[4], status="derived"),
         lost],
        notes=[T("Målene (ca. 211 × 338 mm) er beregnet ud fra fotografierne med kuverten som målestok.",
                 "The size (about 211 × 338 mm) is calculated from the photographs, with the envelope as the scale.")],
        more={"text": T("Manuskriptet har ligget i en gul kuvert.", "The manuscript was kept in a yellow envelope."),
              "url": f"{IIIF}/99123883500105763_0005.tif/full/1400,/0/default.jpg", "label": "Kuvertens forside (0005)"})

    # --- second draft, with the pasted slip ----------------------------------------------------------------
    under, over = k2[4], k2[2]                       # 1 verso without and with the slip
    W, H = 214, 270
    x0, y0, x1, y1 = over.box
    half = over.mask.shape[1] / 1800                 # the outline below was read off a 1800 px wide copy
    ring = [(22, 980), (600, 982), (1200, 987), (1770, 990), (1772, 1430), (1768, 1870), (1200, 1888), (600, 1900), (25, 1906), (22, 1440)]
    seen = [((px * half - x0) / (x1 - x0) * W, (py * half - y0) / (y1 - y0) * H) for px, py in ring]
    outline = [[round(float(W - x), 2), round(float(y), 2)] for x, y in seen]          # verso: mirrored on the recto
    xs, ys = [p[0] for p in outline], [p[1] for p in outline]
    front = [min(px for px, _ in ring) * half, min(py for _, py in ring) * half,
             max(px for px, _ in ring) * half, max(py for _, py in ring) * half]
    lap = {"id": "lap", "kind": "pasted", "label": T("Overklæbning på 1 verso", "Slip pasted on 1 verso"),
           "description": T("Sat fast med fem klatter lim, nu i en fals i højre side. Forsiden bærer en ændret renskrivning af den tekst, den dækker. Bagsiden har et tidligere tilløb med overskriften ”Kometen”.",
                            "Once fixed with five dabs of glue, now on a guard at the right. The front carries a revised fair copy of the text it covers. The back has an earlier opening headed “Kometen”."),
           "outline": outline, "box": [min(xs), min(ys), max(xs), max(ys)],
           "front": over.crop(front), "back": k2[3].trim().crop(),
           "attach": {"to": "leaf1", "side": "verso", "layer": 1, "hinge": "spine"},
           "documentedSize": size(212, (95, 102)),
           "status": {"outline": "measured", "position": "measured", "order": "derived"}}
    bottom = round(215 * (k2[7].box[3] - k2[7].box[1]) / (k2[7].box[2] - k2[7].box[0]), 1)
    cut = round(H - bottom, 1)
    manuscript("kometen-kladde2", T("”Kometen”, 2. kladde", "“Kometen”, second draft"),
        T('2. kladde til ”Kometen”', 'Second draft of “Kometen”'), T('Tre blade med en overklæbning, der kan løftes.', 'Three leaves with a pasted slip that can be lifted.'),
        "Det Kgl. Bibliotek, Collinske Samling 36, 4°, IV:117",
        [T("Tre løse blade i kvart fra slutningen af januar 1869 med en større overklæbning på 1 verso. Løft den for at se teksten under og lappens bagside.",
           "Three loose quarto leaves from the end of January 1869, with a large slip pasted on 1 verso. Lift it to see the text beneath and the back of the slip."),
         T("Af blad 3 er kun den nederste halvdel bevaret. Den tabte halvdel er vist halvt gennemsigtig. Al tekst på 2 verso er streget over.",
           "Only the lower half of leaf 3 is preserved. The lost half is shown half transparent. All the text on 2 verso is crossed out.")],
        [leaf("leaf1", T("Blad 1", "Leaf 1"), W, H, k2[1], under, size=size((213, 215), 270)),
         lap,
         leaf("leaf2", T("Blad 2", "Leaf 2"), W, H, k2[5], k2[6], size=size((213, 215), 270)),
         leaf("leaf3", T("Blad 3 (nederste halvdel)", "Leaf 3 (lower half)"), 215, bottom, k2[7], k2[8], top=cut,
              size=size(215, (135, 137)), missing=rect(0, 0, 215, cut))],
        stages=[
            {"title": T("Under overklæbningen", "Beneath the slip"), "place": T("Blad 1 verso", "Leaf 1 verso"),
             "text": T("Den første tekst på siden. Når lappen er løftet, ses også dens bagside med et forkastet tilløb.",
                       "The first text on the page. With the slip lifted, its back with a rejected opening is also visible."),
             "show": {"piece": "lap", "lifted": True}},
            {"title": T("Omskrevet på lappen", "Rewritten on the slip"), "place": T("Blad 1 verso", "Leaf 1 verso"),
             "text": T("Andersen klæber en ændret version hen over stedet og skriver videre.",
                       "Andersen pastes a revised version over the passage and writes on."),
             "show": {"piece": "lap", "lifted": False, "marked": True}},
        ])

    # --- fair copy -----------------------------------------------------------------------------------------
    manuscript("kometen-renskrift", T("”Kometen”, renskrift", "“Kometen”, fair copy"),
        T('Renskriften af ”Kometen”', 'Fair copy of “Kometen”'), T('To blade, brugt som trykmanuskript.', "Two leaves, used as printer's copy."),
        "Det Kgl. Bibliotek, Collinske Samling 36, 4°, IV:118",
        [T("To løse blade i kvart, brugt som trykmanuskript til tidsskriftet For Ide og Virkelighed og sendt afsted senest den 19. juni 1869. Blækket slår igennem det tynde papir.",
           "Two loose quarto leaves, used as printer's copy for the periodical For Ide og Virkelighed and sent off by 19 June 1869 at the latest. The ink shows through the thin paper.")],
        [leaf("leaf1", T("Blad 1", "Leaf 1"), 206, 265, fair[1], fair[2], size=size(206, 265)),
         leaf("leaf2", T("Blad 2", "Leaf 2"), 206, 265, fair[3], fair[4], size=size(206, 265))])


if __name__ == "__main__":
    main()
