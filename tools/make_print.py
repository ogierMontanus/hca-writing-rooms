"""A4 sheets to print, cut out and glue: a paper model of a manuscript with pasted slips.

    python tools/make_print.py <manuscript id> ... --cache <scratch folder> --out <folder> [--dpi 150]

Reads public/manuscripts/<id>/manuscript.json and the images it names (fetched from the image server).
Print on both sides, flipping on the long edge, at 100 % ("actual size"). Every leaf gets one sheet:
the recto on the front, the verso on the back, placed so that the two meet. The slips follow on sheets
of their own, front and back likewise. On the leaf, a dashed line shows where each slip goes, and a
hatched strip along the edge at the spine shows where to put the glue, so that the slip can still be
lifted, as in the 3D model. One scale for the whole manuscript: 1:1 where the largest leaf fits on A4
with a margin, otherwise smaller, as stated on the first page. Needs reportlab and Pillow.
"""
import argparse, io, json, time, urllib.request
from pathlib import Path

from PIL import Image
from reportlab.lib.pagesizes import A4
from reportlab.lib.units import mm
from reportlab.lib.utils import ImageReader
from reportlab.pdfgen import canvas

ROOT = Path(__file__).resolve().parent.parent
PW, PH = A4                                   # points
MARGIN = 8 * mm
GLUE = 4.0                                    # mm: the strip at the spine where a slip is glued


def fetch(url, cache, width):
    """The image at url, asked for at the given width in pixels (never more than the server has)."""
    url = url.rsplit("/", 3)
    region_size = url[0]
    head, region = region_size.rsplit("/", 1)
    rotation, quality = url[2], url[3]
    name = cache / (head.rsplit("/", 1)[-1] + "_" + region.replace(",", "-") + f"_{width}_{rotation}.jpg")
    if not name.exists():
        w = int(region.split(",")[2]) if region.count(",") == 3 else width
        ask = f"{head}/{region}/{min(width, w)},/{rotation}/{quality}"
        for k in range(6):
            try:
                name.write_bytes(urllib.request.urlopen(ask, timeout=120).read())
                break
            except Exception:
                time.sleep(3 * (k + 1))
        else:
            raise RuntimeError(f"could not fetch {ask}")
    return Image.open(name).convert("RGB")


class Sheet:
    """Places in mm on an A4 page, origin top left, at the manuscript's scale."""

    def __init__(self, c, scale):
        self.c, self.s = c, scale

    def pt(self, x, y):
        return MARGIN + x * self.s * mm, PH - MARGIN - y * self.s * mm

    def path(self, points, dx, dy, mirror_w=None):
        p = self.c.beginPath()
        for i, (x, y) in enumerate(points):
            if mirror_w is not None:
                x = mirror_w - x
            X, Y = self.pt(dx + x, dy + y)
            (p.moveTo if i == 0 else p.lineTo)(X, Y)
        p.close()
        return p

    def image(self, img, box, dx, dy, clip=None, mirror_w=None):
        """Draw img over box (x0, y0, x1, y1 in mm), shifted by dx, dy; clipped to the outline clip."""
        x0, y0, x1, y1 = box
        if mirror_w is not None:
            x0, x1 = mirror_w - x1, mirror_w - x0
        c = self.c
        c.saveState()
        if clip:
            c.clipPath(self.path(clip, dx, dy, mirror_w), stroke=0, fill=0)
        X, Y = self.pt(dx + x0, dy + y1)
        buf = io.BytesIO()
        img.save(buf, "JPEG", quality=82)
        c.drawImage(ImageReader(io.BytesIO(buf.getvalue())), X, Y, (x1 - x0) * self.s * mm, (y1 - y0) * self.s * mm)
        c.restoreState()

    def outline(self, points, dx, dy, mirror_w=None, dash=None, width=0.4, colour=(0, 0, 0)):
        c = self.c
        c.saveState()
        c.setStrokeColorRGB(*colour)
        c.setLineWidth(width)
        if dash:
            c.setDash(*dash)
        c.drawPath(self.path(points, dx, dy, mirror_w), stroke=1, fill=0)
        c.restoreState()

    def text(self, x, y, s, size=7, colour=(0.3, 0.3, 0.3)):
        self.c.setFillColorRGB(*colour)
        self.c.setFont("Helvetica", size)
        X, Y = self.pt(x, y)
        self.c.drawString(X, Y, s)


def px(width_mm, scale, dpi):
    return max(200, int(width_mm * scale / 25.4 * dpi))


def glue_strip(sheet, piece, leaf_w, dx, dy, seen_from_verso):
    """Hatched strip along the spine side of a slip's place: left on a recto, right on a verso as seen."""
    xs = [p[0] for p in piece["outline"]]
    ys = [p[1] for p in piece["outline"]]
    x0, x1 = min(xs), max(xs)
    if seen_from_verso:                                   # spine is x = 0 on the recto, the right edge seen from the verso
        a, b = leaf_w - x0 - GLUE, leaf_w - x0
    else:
        a, b = x0, x0 + GLUE
    c = sheet.c
    c.saveState()
    c.setStrokeColorRGB(0.75, 0.2, 0.2)
    c.setLineWidth(0.3)
    y = min(ys)
    while y < max(ys):
        X0, Y0 = sheet.pt(dx + a, dy + y)
        X1, Y1 = sheet.pt(dx + b, dy + min(y + GLUE, max(ys)))
        c.line(X0, Y0, X1, Y1)
        y += 2
    c.restoreState()


def build(ms, cache, out, dpi):
    leaves = [p for p in ms["pieces"] if p["kind"] == "leaf" and not p.get("lost")]
    slips = [p for p in ms["pieces"] if p["kind"] == "pasted"]
    big_w = max(p["box"][2] - p["box"][0] for p in leaves + slips)
    big_h = max(p["box"][3] - p["box"][1] for p in leaves + slips)
    avail_w, avail_h = (PW - 2 * MARGIN) / mm, (PH - 2 * MARGIN) / mm - 10
    scale = min(1.0, avail_w / big_w, avail_h / big_h)
    path = out / f"{ms['id']}_A4.pdf"
    c = canvas.Canvas(str(path), pagesize=A4)
    c.setTitle(f"{ms['name']['da']} – papirmodel til print")
    sheet = Sheet(c, scale)
    da = ms["name"]["da"]

    # --- the first page: what this is and how to make it -------------------------------------------------
    lines = [da, ms["shelfmark"], "",
             "Papirmodel til print, klip og lim. Svarer til 3D-modellen på hca-writing-rooms.",
             "",
             "Sådan:",
             "1. Udskriv på begge sider af papiret, vend på den lange kant, i 100 % (”faktisk størrelse”).",
             "2. Hvert blad har sit eget ark: recto på forsiden, verso på bagsiden.",
             "3. Lapperne står på de sidste ark, også med forside og bagside. Klip dem ud langs kanten.",
             "4. Den stiplede linje på bladet viser, hvor lappen skal sidde. Sæt kun lim på den skraverede",
             "   strimmel ved ryggen; så kan lappen løftes, ligesom i 3D-modellen.",
             "",
             f"Målestok: {'1:1' if scale > 0.999 else f'{scale:.2f} (bladene er for store til A4 i fuld størrelse)'}.",
             f"Største blad: {big_w:.0f} × {big_h:.0f} mm.",
             "",
             "Billederne er Det Kgl. Biblioteks fotografier fra billedserveren img.andersen.sdu.dk.",
             "Lappernes omrids og placering er fundet maskinelt (se tools/make_pasted.py).",
             "Opsætningen er lavet til denne model og er ikke gennemset af en redaktør."]
    y = 10
    for i, s in enumerate(lines):
        sheet.text(0, y, s, size=13 if i == 0 else 9, colour=(0, 0, 0) if i < 2 else (0.25, 0.25, 0.25))
        y += 8 if i == 0 else 5
    c.showPage()
    c.showPage()                                          # back of the first page stays blank

    # --- leaves -------------------------------------------------------------------------------------------
    for leaf in leaves:
        W = leaf["box"][2] - leaf["box"][0]
        mine = [s for s in slips if s["attach"]["to"] == leaf["id"]]
        dy = 6
        front = fetch(leaf["front"]["image"], cache, px(W, scale, dpi))
        sheet.image(front, leaf["box"], 0, dy, leaf["outline"])
        sheet.outline(leaf["outline"], 0, dy, width=0.3)
        for s in mine:
            if s["attach"]["side"] == "recto":
                sheet.outline(s["outline"], 0, dy, dash=(2, 1.5), colour=(0.7, 0.1, 0.1), width=0.6)
                glue_strip(sheet, s, W, 0, dy, False)
        sheet.text(0, 3, f"{da} – {leaf['label']['da']}, recto", size=7)
        c.showPage()
        # back: the verso, seen from the verso, so that it meets the recto when the sheet is turned on the long edge
        off = avail_w / scale - W                          # the leaf's left edge on the back page
        back = fetch(leaf["back"]["image"], cache, px(W, scale, dpi))
        sheet.image(back, leaf["box"], off, dy, [[W - x, y] for x, y in leaf["outline"]])
        sheet.outline([[W - x, y] for x, y in leaf["outline"]], off, dy, width=0.3)
        for s in mine:
            if s["attach"]["side"] == "verso":
                sheet.outline([[W - x, y] for x, y in s["outline"]], off, dy, dash=(2, 1.5), colour=(0.7, 0.1, 0.1), width=0.6)
                glue_strip(sheet, s, W, off, dy, True)
        sheet.text(off, 3, f"{leaf['label']['da']}, verso", size=7)
        c.showPage()

    # --- slips, packed in rows ----------------------------------------------------------------------------
    full_w = avail_w / scale
    placed, x, y, row = [], 0.0, 6.0, 0.0
    pages = [[]]
    for s in slips:
        bx = s["box"]
        w, h = bx[2] - bx[0], bx[3] - bx[1]
        if x + w > full_w + 0.01:
            x, y, row = 0.0, y + row + 9, 0.0
        if y + h > (avail_h + 10) / scale:
            pages.append([])
            x, y, row = 0.0, 6.0, 0.0
        pages[-1].append((s, x, y))
        x += w + 6
        row = max(row, h)
    for group in pages:
        if not group:
            continue
        for s, x, y in group:                              # fronts, as seen on the page they belong to
            bx = s["box"]
            verso = s["attach"]["side"] == "verso"
            seen = [[bx[2] - (p[0] - bx[0]) if verso else p[0], p[1]] for p in s["outline"]]   # back to the side's own view
            shift_x, shift_y = x - bx[0], y - bx[1]
            img = fetch(s["front"]["image"], cache, px(bx[2] - bx[0], scale, dpi))
            sheet.image(img, bx, shift_x, shift_y, seen)
            sheet.outline(seen, shift_x, shift_y, width=0.4)
            sheet.text(x, y - 1.5, f"{s['label']['da']} – forside", size=6)
        c.showPage()
        for s, x, y in group:                              # backs, mirrored onto the same places
            bx = s.get("backBox") or s["box"]
            fb = s["box"]
            verso = s["attach"]["side"] == "verso"
            seen = [[fb[2] - (p[0] - fb[0]) if verso else p[0], p[1]] for p in s["outline"]]
            mirrored = [[fb[0] + fb[2] - p[0], p[1]] for p in seen]                 # seen from behind
            w = fb[2] - fb[0]
            X = full_w - x - w                                                    # long-edge flip
            shift_x, shift_y = X - fb[0], y - fb[1]
            img = fetch(s["back"]["image"], cache, px(bx[2] - bx[0], scale, dpi))
            sheet.image(img, bx, shift_x, shift_y, mirrored)
            sheet.outline(mirrored, shift_x, shift_y, width=0.4)
            sheet.text(X, y - 1.5, f"{s['label']['da']} – bagside", size=6)
        c.showPage()
    c.save()
    return path, scale, len(leaves), len(slips)


def main():
    args = argparse.ArgumentParser()
    args.add_argument("ids", nargs="+")
    args.add_argument("--cache", required=True, type=Path)
    args.add_argument("--out", required=True, type=Path)
    args.add_argument("--dpi", type=int, default=150)
    a = args.parse_args()
    a.cache.mkdir(parents=True, exist_ok=True)
    a.out.mkdir(parents=True, exist_ok=True)
    for ident in a.ids:
        ms = json.loads((ROOT / "public" / "manuscripts" / ident / "manuscript.json").read_text(encoding="utf-8"))
        path, scale, nl, ns = build(ms, a.cache, a.out, a.dpi)
        print(f"{ident}: {nl} leaves, {ns} slips, scale {scale:.2f} -> {path} ({path.stat().st_size // 1024} KB)")


if __name__ == "__main__":
    main()
