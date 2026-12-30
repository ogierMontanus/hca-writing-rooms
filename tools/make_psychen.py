"""Write the manuscript.json of the draft of "Psychen" (Collin 36, 4°, III:84).

    python tools/make_psychen.py <manus-data>/data/works/psychen/Collin-36-4o-III-84.xml --cache <scratch folder>

Where each slip lies comes from pb/@select (tools/place_snippets.py, docs/pb-select-placement.md).
The rectangle is a few millimetres wider than the slip, so the outline is taken from the photograph
of the slip's back, which shows it alone on a dark ground: mirrored, levelled, and fitted to the edges
of the slip inside the rectangle. The back's picture is asked for turned by the same angle, and gets a
rectangle of its own (backBox), since turning makes it larger. Leaf size from the manuscript description. The facsimiles stay on the
image server. Needs numpy and Pillow.
"""
import argparse, json
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageOps

import place_snippets as ps

OUT = Path(__file__).resolve().parent.parent / "public" / "manuscripts" / "psychen-kladde"
LEAF_W, LEAF_H = 215.0, 268.0          # manuscript description: 215 x 268 mm
WEB = 1200                             # width of the pictures the viewer fetches
NARROW = 31                            # preview pixels, about 3.5 mm: the widest thing that is not a sheet
STEPS = 28                             # points along each long edge
# Two slips that lie over the neighbouring sheet, which the outline search cuts off: where their right
# ends are (top corner, bottom corner; preview pixels, read off the photograph by eye).
REACH = {"99123644666605763_0020.tif": [(1979, 1975), (1953, 1972)]}


def T(da, en):
    return {"da": da, "en": en}


def papers(photo, count=1):
    """The sheets in a photograph on a dark ground: one mask each, the topmost first.

    Two sheets that touch at one end come out as one: with count=2 they are then cut apart along the
    gap between them, carried on in a straight line to the sides.
    """
    found = sheets(photo, NARROW)
    if count == 2 and len(found) == 1:
        found = split(found[0])
    return found


def split(mask):
    gaps = []                                      # (column, middle of the widest dark run inside the paper)
    for x in range(mask.shape[1]):
        ys = np.nonzero(mask[:, x])[0]
        if len(ys) > 1:
            i = int(np.argmax(np.diff(ys)))
            if ys[i + 1] - ys[i] > 3:
                gaps.append((x, (ys[i] + ys[i + 1]) / 2))
    if len(gaps) < mask.shape[1] / 4:
        raise SystemExit("Two sheets expected, but there is no gap between them")
    x, mid = np.array(gaps).T
    columns = np.arange(mask.shape[1])
    line = np.interp(columns, x, mid)
    for beyond, nearest in ((columns > x[-1], slice(-300, None)), (columns < x[0], slice(None, 300))):
        line[beyond] = np.polyval(np.polyfit(x[nearest], mid[nearest], 1), columns[beyond])
    rows = np.arange(mask.shape[0])[:, None]
    return [mask & (rows < line - 2), mask & (rows > line + 2)]


def sheets(photo, narrow, smallest=0.04):
    grey = photo.image.convert("L").filter(ImageFilter.MedianFilter(5))
    light = grey.point(lambda v: 255 if v > 112 else 0)
    light = light.filter(ImageFilter.MaxFilter(15)).filter(ImageFilter.MinFilter(15))    # ink that reaches the edge
    # Anything narrower than this is gone: pins, and the necks between sheets that touch. Done on a
    # quarter-size copy, which is far quicker; the edges themselves come from the full-size mask.
    small = light.resize((light.width // 4, light.height // 4), Image.Resampling.NEAREST)
    size = narrow // 4 | 1
    r = size // 2
    framed = ImageOps.expand(small, r, 0).filter(ImageFilter.MinFilter(size)).filter(ImageFilter.MaxFilter(size))
    kept = ImageOps.crop(framed, r).resize(light.size, Image.Resampling.NEAREST)
    light = Image.fromarray(np.minimum(np.asarray(light), np.asarray(kept))).copy()
    a = np.array(light)
    # At one side of the frame there is a strip of another sheet, running from top to bottom: cut it off.
    strip = np.nonzero(((a[:8] > 0).mean(axis=0) > 0.5) & ((a[-8:] > 0).mean(axis=0) > 0.5))[0]
    width = a.shape[1]
    if (strip < 90).any():
        a[:, : strip[strip < 90].max() + 6] = 0
    if (strip > width - 90).any():
        a[:, strip[strip > width - 90].min() - 5:] = 0
    light = Image.fromarray(a).copy()
    found, rest = [], light.copy()
    while True:
        a = np.asarray(rest)
        ys, xs = np.nonzero(a == 255)
        if not len(ys) or len(ys) < smallest * a.size:
            break
        ImageDraw.floodfill(rest, (int(xs[0]), int(ys[0])), 128)
        part = np.asarray(rest) == 128
        rest = rest.point(lambda v: 0 if v == 128 else v)
        if part.sum() >= smallest * part.size:            # fill the holes that ink leaves
            holes = Image.fromarray(np.pad(np.where(part, 255, 0).astype(np.uint8), 1)).copy()    # writable
            ImageDraw.floodfill(holes, (0, 0), 128)
            found.append(np.asarray(holes)[1:-1, 1:-1] != 128)
    return sorted(found, key=lambda m: np.nonzero(m)[0].mean())


def edges(mask, reach=None):
    """Outline of a sheet: its corners, with STEPS points along the top (left to right) and the bottom.

    reach: the x of the top and bottom right corners, if the sheet goes on beyond the mask.
    """
    ys, xs = np.nonzero(mask)
    tl, tr, br, bl = (complex(xs[i], ys[i]) for i in (np.argmin(xs + ys), np.argmax(xs - ys), np.argmax(xs + ys), np.argmin(xs - ys)))

    def along(start, end, lowest):
        points = []
        for x in np.linspace(start.real, end.real, STEPS + 2)[1:-1].astype(int):
            near = mask[:, max(0, x - 6):x + 7]
            near = near[:, near.any(axis=0)]
            y = len(near) - 1 - np.median(np.argmax(near[::-1], axis=0)) if lowest else np.median(np.argmax(near, axis=0))
            points.append(complex(x, y))
        return points

    top, bottom = along(tl, tr, False), along(bl, br, True)
    if reach:
        tr, br = (complex(x, c.imag + (x - c.real) * np.polyfit(np.real(e), np.imag(e), 1)[0])
                  for x, c, e in zip(reach, (tr, br), (top, bottom)))
    return np.array([tl, *top, tr, br, *bottom[::-1], bl])


def tilt(shape):
    """The angle of the long edges of an outline from edges(), in radians."""
    return np.mean([np.arctan(np.polyfit(e.real, e.imag, 1)[0]) for e in (shape[1:STEPS + 1], shape[STEPS + 3:-1])])


def fit(shape, photo, select):
    """Shift, turn and scale the outline so that it follows edges in the slip photograph.

    Returns the placed outline, its score, the turn in degrees, the scale, and the mapping itself.

    The red channel hides the red chalk drawn around the slips. The median over the points of an edge
    rewards a line that runs the whole way, and ignores single pen strokes.
    """
    red = np.asarray(photo.image.getchannel("R").filter(ImageFilter.GaussianBlur(1.0)), float)
    gy, gx = np.gradient(red)
    x, y, w, h = (v * photo.scale for v in select)
    centre = (shape.real.max() + shape.real.min()) / 2 + 1j * (shape.imag.max() + shape.imag.min()) / 2
    closed = np.append(shape, shape[0])
    pts = np.concatenate([closed[i] + (closed[i + 1] - closed[i]) * np.linspace(0, 1, 9)[:-1] for i in range(len(shape))])
    d = np.roll(pts, -1) - np.roll(pts, 1)
    flat = np.abs(d.real) >= np.abs(d.imag)                # points on the top and bottom edges
    top = flat & (pts.imag < centre.imag)
    bottom = flat & ~top
    side = [~flat & (pts.real < centre.real), ~flat & (pts.real >= centre.real)]
    H, W = red.shape

    def score(q):
        xi, yi = np.round(q.real).astype(int), np.round(q.imag).astype(int)
        inside = (xi >= 1) & (xi < W - 1) & (yi >= 1) & (yi < H - 1)
        xi, yi = np.clip(xi, 0, W - 1), np.clip(yi, 0, H - 1)
        g = np.where(flat, np.abs(gy[yi, xi]), np.abs(gx[yi, xi])) * inside
        g = np.minimum(g, 14)                              # the dark ground must not outweigh the rest
        return sum(k * (np.median(g[s]) + 0.3 * g[s].mean()) for s, k in [(top, 1), (bottom, 1), (side[0], .25), (side[1], .25)] if s.any())

    def moved(dx, dy, turn, size):
        return (pts - centre) * size * np.exp(1j * np.radians(turn)) + complex(x + w / 2 + dx, y + h / 2 + dy)

    slack_x = abs(w - (shape.real.max() - shape.real.min())) / 2 + 25
    slack_y = abs(h - (shape.imag.max() - shape.imag.min())) / 2 + 25
    best = max(((score(moved(dx, dy, t, 1.0)), dx, dy, t)
                for t in np.arange(-3, 3.1, 0.5) for dx in np.arange(-slack_x, slack_x, 4) for dy in np.arange(-slack_y, slack_y, 3)))
    _, dx, dy, t = best
    value, dx, dy, t, size = max((score(moved(dx + a, dy + b, t + c, s)), dx + a, dy + b, t + c, s)
                                 for a in range(-4, 5) for b in range(-3, 4) for c in (-.25, -.1, 0, .1, .25) for s in (.99, 1, 1.01))
    place = lambda p: (p - centre) * size * np.exp(1j * np.radians(t)) + complex(x + w / 2 + dx, y + h / 2 + dy)
    return place(shape), value, t, size, place


def address(photo, box, turn=0):
    """IIIF address of a part of a photograph, the box in preview pixels, turned clockwise by turn degrees."""
    x0, y0, x1, y1 = (v / photo.scale for v in box)
    x0, y0 = max(0, round(x0)), max(0, round(y0))
    x1, y1 = min(photo.width, round(x1)), min(photo.height, round(y1))
    return f"{photo.url}/{x0},{y0},{x1 - x0},{y1 - y0}/{min(WEB, x1 - x0)},/{turn:g}/default.jpg"


def bounds(z):
    return float(z.real.min()), float(z.imag.min()), float(z.real.max()), float(z.imag.max())


def xy(z, mirrored):
    return [[round(float(LEAF_W - p.real if mirrored else p.real), 2), round(float(p.imag), 2)] for p in z]


class Leaf:
    """A photograph of one side of a leaf: where the paper is, and millimetres <-> preview pixels."""

    def __init__(self, photo):
        self.photo = photo
        mask = max(papers(photo), key=np.sum)
        rows, cols = np.nonzero(mask.any(axis=1))[0], np.nonzero(mask.any(axis=0))[0]
        band = mask[rows[0] + len(rows) // 8: rows[0] + len(rows) * 5 // 8]
        left = float(np.median(np.argmax(band, axis=1)))
        right = float(band.shape[1] - np.median(np.argmax(band[:, ::-1], axis=1)))
        top = float(np.median(np.argmax(mask[:, cols[len(cols) // 8]:cols[len(cols) * 7 // 8]], axis=0)))
        self.pxmm = (right - left) / LEAF_W
        self.origin = complex(left, top)
        self.box = (left, top, right, top + LEAF_H * self.pxmm)
        self.mask = mask

    def mm(self, z):
        return (z - self.origin) / self.pxmm

    def outline(self):
        """The paper's own edge, cut off at the leaf's length (other paper may stick out below)."""
        x0, y0, x1, y1 = (int(round(v)) for v in self.box)
        cut = np.zeros_like(self.mask)
        cut[y0:y1, x0:x1] = self.mask[y0:y1, x0:x1]
        return self.mm(edges(cut))


def main():
    args = argparse.ArgumentParser()
    args.add_argument("tei", type=Path)
    args.add_argument("--cache", required=True, type=Path)
    args.add_argument("--check", type=Path, help="write a picture of each fitted outline here")
    args = args.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)

    leaves, slips = ps.read_tei(args.tei)
    backs = {}                                     # front photograph -> photograph of the back
    order = [pb.get("facs") for pb in ET.parse(args.tei).iter("{http://www.tei-c.org/ns/1.0}pb") if "bagsid" in pb.get("n", "")]
    for slip in slips:                             # the back is the next photograph after the front
        stem, number = slip["facs"].rsplit("_", 1)
        wanted = f"{stem}_{int(number[:4]) + 1:04d}.tif"
        if wanted not in order:
            raise SystemExit(f"No back for {slip['n']}: {wanted} is not in the TEI")
        backs[slip["facs"]] = wanted

    pages = {name: Leaf(ps.Photo(facs, args.cache)) for facs, ps_ in leaves.items() for name, _ in ps_}
    pieces, on_leaf = [], {}
    for k, slip in enumerate(slips, 1):
        photo, hit = ps.place(slip, leaves, args.cache)
        if not hit:
            raise SystemExit(f"Not placed: {slip['n']}")
        number, side = hit["leaf"].split(" ")
        leaf, mirrored = pages[hit["leaf"]], side == "verso"
        back = ps.Photo(backs[slip["facs"]], args.cache).at(photo.scale)
        found_sheets = papers(back, 2 if "to lapper" in slip["n"] else 1)
        parts = []
        for j, sheet in enumerate(found_sheets):
            reach = REACH[back.facs][j] if back.facs in REACH else None
            shape = edges(sheet, reach)
            mirror = back.image.width - shape.real + 1j * shape.imag
            angle = tilt(mirror)
            centre = (mirror.real.max() + mirror.real.min()) / 2 + 1j * (mirror.imag.max() + mirror.imag.min()) / 2
            level = lambda q, a=angle, c=centre: (q - c) * np.exp(-1j * a) + c
            # two slips on one leaf photographed together: each gets its share of the rectangle, top to bottom
            select = slip["select"]
            if len(found_sheets) > 1:
                heights = [np.ptp(edges(s).imag) for s in found_sheets]
                start = sum(heights[:j]) / sum(heights)
                select = [select[0], select[1] + start * select[3], select[2], select[3] * heights[j] / sum(heights)]
            found, value, turn, size, place = fit(level(mirror), photo, select)

            # The rectangle of the back photograph that shows the slip, turned to lie as it does on the leaf.
            # Turning makes the picture larger, so it has a rectangle of its own (backBox).
            ys, xs = np.nonzero(sheet)
            x0, y0, x1, y1 = xs.min(), ys.min(), max(xs.max() + 1, *(reach or (0, 0))), ys.max() + 1
            turned = round((np.degrees(angle) - turn) % 360, 1) % 360
            c, sn = abs(np.cos(np.radians(turned))), abs(np.sin(np.radians(turned)))
            half = complex((x1 - x0) * c + (y1 - y0) * sn, (x1 - x0) * sn + (y1 - y0) * c) * size / 2
            middle = place(level(back.image.width - (x0 + x1) / 2 + 1j * (y0 + y1) / 2))
            corners = np.array([middle - half, middle + half])
            parts.append((found, value, corners, address(back, (x0, y0, x1, y1), turned), turned))
        for j, (found, value, corners, back_image, turned) in enumerate(parts):
            in_leaf = leaf.mm(hit["m"] * found + hit["t"])
            boxes = []
            for z in (in_leaf, leaf.mm(hit["m"] * corners + hit["t"])):
                x0, y0, x1, y1 = bounds(z)
                if mirrored:
                    x0, x1 = LEAF_W - x1, LEAF_W - x0
                boxes.append([round(float(v), 2) for v in (x0, y0, x1, y1)])
            x0, y0, x1, y1 = boxes[0]
            on_leaf[hit["leaf"]] = on_leaf.get(hit["leaf"], 0) + 1
            pieces.append({"leaf": number, "side": side, "n": on_leaf[hit["leaf"]], "select": slip["select"],
                           "outline": xy(in_leaf, mirrored), "box": boxes[0], "backBox": boxes[1],
                           "front": address(photo, bounds(found)), "back": back_image})
            print(f"{hit['leaf']:8} {slip['facs'][-8:-4]}{'ab'[j] if len(parts) > 1 else ' '} "
                  f"{np.ptp(in_leaf.real):6.1f} x {np.ptp(in_leaf.imag):5.1f} mm  "
                  f"x {x0:6.1f}..{x1:6.1f}  y {y0:6.1f}..{y1:6.1f}  edge {value:.1f}  back turned {turned:g}")
            if args.check:
                args.check.mkdir(parents=True, exist_ok=True)
                sx, sy, sw, sh = (v * photo.scale for v in slip["select"])
                im = photo.image.copy()
                ImageDraw.Draw(im).line([(p.real, p.imag) for p in np.append(found, found[0])], fill=(0, 90, 255), width=3)
                im.crop((0, int(max(0, sy - 40)), im.width, int(min(im.height, sy + sh + 40)))).save(args.check / f"{k}{'ab'[j]}.jpg", quality=90)

    numbers = sorted({name.split(" ")[0] for name in pages}, key=int)
    data_pieces = []
    for number in numbers:
        recto, verso = pages[f"{number} recto"], pages[f"{number} verso"]
        data_pieces.append({
            "id": f"leaf{number}", "kind": "leaf", "label": T(f"Blad {number}", f"Leaf {number}"),
            "documentedSize": {"width": [LEAF_W, LEAF_W], "height": [LEAF_H, 270], "source": "Manuskriptbeskrivelsen til udgaven"},
            "status": {"outline": "derived", "position": "derived", "order": "derived"},
            "outline": xy(recto.outline(), False), "box": [0, 0, LEAF_W, LEAF_H],
            "front": {"image": address(recto.photo, recto.box)}, "back": {"image": address(verso.photo, verso.box)}})
        for side, da, en in [("recto", "recto", "recto"), ("verso", "verso", "verso")]:
            mine = sorted((p for p in pieces if p["leaf"] == number and p["side"] == side), key=lambda p: p["box"][1])
            for i, p in enumerate(mine, 1):
                first = f"{i}. " if len(mine) > 1 else ""
                first_en = ["", "1st ", "2nd "][i if len(mine) > 1 else 0]
                label = T(f"{first}{'overklæbning' if first else 'Overklæbning'} på {number} {da}",
                          f"{first_en}{'slip' if first_en else 'Slip'} pasted on {number} {en}")
                data_pieces.append({
                    "id": f"slip-{number}{side[0]}{i if len(mine) > 1 else ''}", "kind": "pasted", "label": label,
                    "attach": {"to": f"leaf{number}", "side": side, "layer": 1, "hinge": "spine"},
                    "status": {"outline": "measured", "position": "measured", "order": "derived"},
                    "outline": p["outline"], "box": p["box"], "backBox": p["backBox"], "front": {"image": p["front"]}, "back": {"image": p["back"]}})

    title = T("Kladden til ”Psychen”", "The draft of “Psychen” (The Psyche)")
    data = {
        "format": 1, "id": "psychen-kladde", "title": T("”Psychen”", "“Psychen” (The Psyche)"), "name": title,
        "summary": T("Seks blade med ni overklæbninger.", "Six leaves with nine pasted slips."),
        "shelfmark": "Det Kgl. Bibliotek, Collinske Samling 36, 4°, III:84", "units": "mm",
        "thickness": {"value": 0.1, "status": "assumed"},
        "about": {
            "work": T("H.C. Andersen: ”Psychen”", "H.C. Andersen: “Psychen” (The Psyche)"),
            "paragraphs": [
                T("Kladden blev skrevet i Rom i maj 1861. Eventyret udkom den 25. november samme år. Manuskriptet er seks løse blade i kvart med ni overklæbninger.",
                  "The draft was written in Rome in May 1861. The tale was published on 25 November the same year. The manuscript is six loose quarto leaves with nine pasted slips."),
                T("Vend bladene, og løft en overklæbning for at se teksten under den og lappens bagside. Overskriften ”Stjernen fortalte det” på blad 1 er erstattet af ”Psychen”.",
                  "Turn the leaves, and lift a slip to see the text beneath it and its back. The heading “The star told it” on leaf 1 is replaced by “Psychen”.")],
            "stages": [
                {"title": T("Under overklæbningen", "Beneath the slip"), "place": T("Blad 1 recto", "Leaf 1 recto"),
                 "text": T("Sidens første tekst med overskriften ”Stjernen fortalte det”.", "The first text of the page, headed “Stjernen fortalte det”."),
                 "show": {"piece": "slip-1r", "lifted": True}},
                {"title": T("Skrevet om på lappen", "Rewritten on the slip"), "place": T("Blad 1 recto", "Leaf 1 recto"),
                 "text": T("Andersen klæber en ny udgave af stedet hen over den gamle.", "Andersen pastes a new version of the passage over the old one."),
                 "show": {"piece": "slip-1r", "lifted": False, "marked": True}}],
            "notes": [
                T("Overklæbningerne var oprindelig fæstnet med lim eller rød lak og sidder nu på smalle false. I modellen drejer de om ryggen sammen med bladet.",
                  "The slips were first fixed with glue or red wax and now hang on narrow guards. In the model they turn at the spine with the leaf."),
                T("Lappernes plads er beregnet ud fra transskriptionens udsnit af fotografierne (pb/@select), deres omrids ud fra fotografierne af bagsiderne.",
                  "The places of the slips are calculated from the transcription's cut-outs of the photographs (pb/@select), their outlines from the photographs of the backs.")],
            "credit": T("Faksimiler: Det Kgl. Bibliotek. Billederne hentes fra billedserveren img.andersen.sdu.dk.",
                        "Facsimiles: Royal Danish Library. The images are fetched from the image server img.andersen.sdu.dk.")},
        "pieces": data_pieces}
    OUT.mkdir(parents=True, exist_ok=True)
    (OUT / "manuscript.json").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(len(data_pieces), "pieces ->", OUT / "manuscript.json")


if __name__ == "__main__":
    main()
