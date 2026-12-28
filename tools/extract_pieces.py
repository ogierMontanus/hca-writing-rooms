"""Derive outlines, positions (mm) and web images of the pieces of "Iisjomfruen", leaf 1.

Reads the library's photographs and the structural PDF; never writes to them.

    python tools/extract_pieces.py --photos <folder with 99123644666905763_0001.jpg ...> \
        --pdf <HCA-a4-2.pdf> --debug <scratch folder>

Coordinates: millimetres on leaf 1 recto. Origin = top left corner of the leaf seen from the
recto (spine side), x to the right, y down. Verso and reverse images are stored as seen when
looking at that side, so their x axis runs the other way (x_seen = LEAF_W - x).
"""
import argparse, json, re, subprocess, tempfile
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np
from PIL import Image
from scipy.ndimage import distance_transform_edt
from scipy.optimize import least_squares

Image.MAX_IMAGE_PIXELS = None
LEAF_W, LEAF_H = 215.0, 269.0     # msDesc, "bl. 1r Mål"
OUT = Path(__file__).resolve().parent.parent / "public" / "manuscripts" / "iisjomfruen"
PX = 10                           # output pixels per millimetre
HIDDEN_A = 3.5                    # mm of A under the guard, chosen to agree with the msDesc width
MARGIN = 14                       # mm around the leaf in working canvases
MIRROR = np.array([[-1, 0, LEAF_W], [0, 1, 0], [0, 0, 1.0]])


# Blue edits on A: reading in the edition (wit="beta") and where it stands, in mm from the top left of A-front.jpg.
# The boxes were set by eye; inside them the ink is separated by colour. They leave out the library's stamp.
BLUE = [
    ("lad os see os om i det", [(126, 11, 194.5, 22)]),
    ("lad os", [(131, 34.5, 152.5, 42.6)]),
    ("nu", [(168, 34.5, 176, 42.6)]),
    ("den", [(47, 53.5, 175, 61.7)]),
    ("deroppe", [(187.6, 53.5, 204, 61.7)]),
    ("Laviner, optaarnede", [(102.5, 66, 148.8, 72.8)]),
    ("stige op", [(31.5, 106, 37, 113.6), (37, 107.8, 55, 113.6), (71, 106.5, 77.2, 115)]),
    ("den", [(42.5, 118.5, 60.5, 126)]),
    ("fra", [(82.5, 121.5, 110.5, 125.4)]),
    ("endnu", [(186, 131.5, 208, 140.2)]),
    ("og", [(143, 155.5, 150.6, 161.8)]),
    ("fra oven det", [(173, 153.7, 205.5, 162.4)]),
]


def load(folder, n):
    im = Image.open(Path(folder) / f"99123644666905763_{n:04d}.jpg")
    w, h = im.size
    im.draft("RGB", (w // 4, h // 4))
    im = im.convert("RGB").resize((round(w / 4), round(h / 4)), Image.BOX)
    return np.asarray(im)[:, :, ::-1].copy()          # BGR, quarter size (about 10 px/mm)


def pdf_masks(pdf):
    """The editor's own cut-outs, embedded in the PDF in the frame of photos 0001 and 0004."""
    with tempfile.TemporaryDirectory() as d:
        for page in (1, 6):
            subprocess.run(["pdfimages", "-png", "-f", str(page), "-l", str(page), str(pdf), f"{d}/p{page}"],
                           check=True, stderr=subprocess.DEVNULL)
        pick = lambda page: np.array(Image.open(sorted(Path(d).glob(f"p{page}-*.png"))[0]).convert("L"))
        return pick(1), pick(6)


def biggest(mask):
    cs, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    return max(cs, key=cv2.contourArea)[:, 0, :].astype(float)


def paper(img):
    """Paper against the dark table. Opening removes the wooden pins that hold the leaf down."""
    g = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), (5, 5), 0)
    m = (g > 105).astype(np.uint8)
    m = cv2.copyMakeBorder(m, 80, 80, 80, 80, cv2.BORDER_CONSTANT, value=0)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((61, 61), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((61, 61), np.uint8))
    return m[80:-80, 80:-80]


def apply(T, p):
    q = np.c_[p, np.ones(len(p))] @ np.asarray(T).T
    return q[:, :2] / q[:, 2:3]


def similarity(p):
    s, a, tx, ty = p
    return np.array([[s * np.cos(a), -s * np.sin(a), tx], [s * np.sin(a), s * np.cos(a), ty], [0, 0, 1]])


def fit_line(p):
    vx, vy, x, y = cv2.fitLine(p.astype(np.float32), cv2.DIST_HUBER, 0, 0.01, 0.01).ravel()
    return np.array([x, y]), np.array([vx, vy])


def cross(l1, l2):
    (p, r), (q, s) = l1, l2
    t = np.linalg.solve(np.c_[r, -s], q - p)[0]
    return p + t * r


def sides(contour, h, w, pad=6):
    """Contour points on the top, bottom, left and right, away from the frame and the corners."""
    x, y = contour.T
    inside = (x > pad) & (y > pad) & (x < w - pad) & (y < h - pad)
    x0, x1, y0, y1 = x[inside].min(), x[inside].max(), y[inside].min(), y[inside].max()
    mx, my = (x1 - x0) * .08, (y1 - y0) * .08
    midx, midy = (x > x0 + mx) & (x < x1 - mx), (y > y0 + my) & (y < y1 - my)
    c = contour
    return dict(top=c[inside & midx & (y < (y0 + y1) / 2)], bottom=c[inside & midx & (y > (y0 + y1) / 2)],
                left=c[inside & midy & (x < (x0 + x1) / 2)], right=c[inside & midy & (x > (x0 + x1) / 2)])


def register(src, dst, src_ok, dst_ok):
    """Similarity from photo src to photo dst, from handwriting visible in both."""
    sift = cv2.SIFT_create(12000)
    g = lambda i: cv2.cvtColor(i, cv2.COLOR_BGR2GRAY)
    ks, ds = sift.detectAndCompute(g(src), src_ok.astype(np.uint8) * 255)
    kd, dd = sift.detectAndCompute(g(dst), dst_ok.astype(np.uint8) * 255)
    good = [m for m, n in cv2.BFMatcher().knnMatch(ds, dd, k=2) if m.distance < .75 * n.distance]
    a = np.float32([ks[m.queryIdx].pt for m in good]); b = np.float32([kd[m.trainIdx].pt for m in good])
    T, inl = cv2.estimateAffinePartial2D(a, b, method=cv2.RANSAC, ransacReprojThreshold=4)
    inl = inl.ravel().astype(bool); T = np.vstack([T, [0, 0, 1]])
    err = np.linalg.norm(apply(T, a[inl]) - b[inl], axis=1)
    return T, dict(matches=int(inl.sum()), of=len(good), rms_px=float(np.sqrt((err ** 2).mean())))


def corners(p):
    """Projective correction, given as shifts of the four leaf corners in mm: the leaf does not lie flat."""
    c = np.float32([[0, 0], [LEAF_W, 0], [LEAF_W, LEAF_H], [0, LEAF_H]])
    return cv2.getPerspectiveTransform(c, c + np.float32(p).reshape(4, 2))


def _solve(residual, x0, xs, full):
    # Shifts start at zero, so they need an absolute step: solve in units of 1 mm around an offset of 1.
    shift = 1.0 if full else 0.0
    r = least_squares(lambda q: residual(q - shift), np.asarray(x0) + shift, x_scale=xs, loss="soft_l1", f_scale=.5,
                      diff_step=.02 if full else 1e-4)
    r.x = r.x - shift
    return r


def fit_outline(src, dst, start, spine=None):
    """Similarity (or projective map) that lays the points src on the closed outline dst (both in mm).

    spine: points of the torn edge. Given for the leaf, they are held at x = 0 and the correction is kept small,
    because the three free edges alone would let the leaf slide and shrink towards the spine."""
    full = spine is not None
    model, x0, xs = (corners, [0.0] * 8, [1.0] * 8) if full else \
                    (similarity, [1, 0, 0, 0], [.01, .005, 1, 1])
    off, res = np.array([60.0, 60.0]), 8
    canvas = np.full((int((LEAF_H + 120) * res), int((LEAF_W + 120) * res)), 255, np.uint8)
    cv2.polylines(canvas, [np.int32((dst + off) * res)], True, 0, 1)
    dist = cv2.distanceTransform(canvas, cv2.DIST_L2, 5) / res

    def residual(p):
        q = (apply(model(p) @ start, src) + off) * res
        return cv2.remap(dist, np.float32(q[:, 0:1]), np.float32(q[:, 1:2]), cv2.INTER_LINEAR,
                         borderValue=50.0).ravel()

    def cost(p):
        d = residual(p)
        if not full: return d
        w = np.sqrt(len(d))
        return np.r_[d, .3 * w * apply(model(p) @ start, spine)[:, 0], .05 * w * np.asarray(p)]
    r = _solve(cost, x0, xs, full)
    d = residual(r.x)
    return model(r.x) @ start, dict(median_mm=float(np.median(d)), p95_mm=float(np.percentile(d, 95)),
                                    params=[round(float(v), 4) for v in r.x])


def fill_table(img, T, box):
    """Paper image of the box; where the outline runs past the photographed edge, repeat the nearest paper."""
    out = warp(img, T, box)
    ok = warp(cv2.erode(paper(img), np.ones((9, 9), np.uint8), borderValue=1) * 255, T, box) > 200
    iy, ix = distance_transform_edt(~ok, return_distances=False, return_indices=True)
    return out[iy, ix]


def warp(img, T, box):
    """Image of the mm rectangle box = (x0, y0, x1, y1), T being photo px -> mm."""
    x0, y0, x1, y1 = box
    M = np.array([[PX, 0, -x0 * PX], [0, PX, -y0 * PX], [0, 0, 1.0]]) @ T
    return cv2.warpPerspective(img, M, (round((x1 - x0) * PX), round((y1 - y0) * PX)), flags=cv2.INTER_AREA,
                               borderMode=cv2.BORDER_REPLICATE)


def simplify(p, eps=.12):
    q = cv2.approxPolyDP(np.float32(p)[:, None], eps, True)[:, 0]
    return [[round(float(a), 2), round(float(b), 2)] for a, b in q]


def blue_layer(img):
    """Transparent image of the blue ink on A, and the share of blue pixels found per entry."""
    lab = lambda i: cv2.cvtColor(i, cv2.COLOR_BGR2LAB).astype(np.float32)
    small = cv2.medianBlur(cv2.resize(img, None, fx=.25, fy=.25, interpolation=cv2.INTER_AREA), 51)
    d = cv2.GaussianBlur(lab(img), (0, 0), 1.2) - lab(cv2.resize(small, (img.shape[1], img.shape[0])))
    blue = (d[:, :, 2] < -7) & (d[:, :, 0] < -14)
    keep = np.zeros(blue.shape, bool); entries = []
    for text, boxes in BLUE:
        n = 0
        for b in boxes:
            x0, y0, x1, y1 = [round(v * PX) for v in b]
            keep[y0:y1, x0:x1] |= blue[y0:y1, x0:x1]; n += int(blue[y0:y1, x0:x1].sum())
        entries.append(dict(text=text, boxes=[list(b) for b in boxes], blue_mm2=round(n / PX ** 2, 1)))
    m = cv2.morphologyEx((keep * 255).astype(np.uint8), cv2.MORPH_CLOSE, np.ones((3, 3), np.uint8))
    halo = cv2.GaussianBlur(cv2.dilate(m, np.ones((13, 13), np.uint8)), (0, 0), 4)
    out = np.zeros((*m.shape, 4), np.uint8)
    out[:, :, :3] = (235, 190, 90); out[:, :, 3] = (halo * .55).astype(np.uint8)
    out[m > 0] = (215, 60, 0, 255)
    return out, entries


def bbox(p, pad=.6):
    return [float(np.floor((p[:, 0].min() - pad) * 10) / 10), float(np.floor((p[:, 1].min() - pad) * 10) / 10),
            float(np.ceil((p[:, 0].max() + pad) * 10) / 10), float(np.ceil((p[:, 1].max() + pad) * 10) / 10)]


def seen_from_behind(box):
    return [LEAF_W - box[2], box[1], LEAF_W - box[0], box[3]]


def spans(p, axis):
    """Extent of an outline along one axis, sampled across the other (10-90 %)."""
    res = 10
    q = p - p.min(0); m = np.zeros((int(q[:, 1].max() * res) + 2, int(q[:, 0].max() * res) + 2), np.uint8)
    cv2.fillPoly(m, [np.int32(q * res)], 1)
    s = m.sum(1 if axis == 0 else 0) / res
    lo, hi = int(len(s) * .1), int(len(s) * .9)
    return [round(float(s[lo:hi].min()), 1), round(float(s[lo:hi].max()), 1)]


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--photos", required=True); ap.add_argument("--pdf", required=True); ap.add_argument("--debug")
    a = ap.parse_args(); OUT.mkdir(parents=True, exist_ok=True)
    with ThreadPoolExecutor(6) as ex:
        ph = dict(zip(range(1, 7), ex.map(lambda n: load(a.photos, n), range(1, 7))))
    maskA, maskB = pdf_masks(a.pdf); report = {}

    # Leaf 1. The verso shows the whole leaf up to its torn spine edge; the recto shows it up to the guard.
    def leaf_frame(img, spine):
        """photo px -> mm as seen, from the three free edges and one scale for both axes."""
        h, w = img.shape[:2]; s = sides(biggest(paper(img)), h, w)
        outer = "right" if spine == "left" else "left"
        L = {k: fit_line(s[k]) for k in ("top", "bottom", outer)}
        c1, c2 = cross(L["top"], L[outer]), cross(L["bottom"], L[outer])
        k = LEAF_H / np.linalg.norm(c2 - c1)
        d = (c2 - c1) / np.linalg.norm(c2 - c1); ang = np.arctan2(d[0], d[1])
        R = similarity([k, ang, 0, 0]); ox = LEAF_W if spine == "left" else 0.0
        t = np.array([ox, 0]) - apply(R, c1[None])[0]; R[:2, 2] = t
        return R, s, k
    T3, s3, k3 = leaf_frame(ph[3], "left")
    T6, s6, k6 = leaf_frame(ph[6], "right")
    report["px_per_mm"] = dict(recto=1 / k3, verso=1 / k6)

    recto = np.vstack([apply(T3, s3[k]) for k in ("top", "right", "bottom")])
    full = apply(T3, biggest(paper(ph[3])))
    # Torn spine edge, read on photo 0006 where the leaf lies flat (upper half), quarter-size px
    torn = np.array([[1062.5, 20], [1063, 110], [1066, 350], [1067, 620]]) * 2.0
    # verso -> recto: mirrored, then laid on the recto's own edges
    vs = np.vstack([s6[k] for k in ("top", "left", "bottom")])
    T6r, report["verso_on_recto"] = fit_outline(vs, full, MIRROR @ T6, spine=torn)

    tm = apply(T6r, torn); p, v = fit_line(tm)
    spine = lambda y: float(p[0] + v[0] / v[1] * (y - p[1]))
    report["spine_x_mm"] = [round(spine(0), 2), round(spine(LEAF_H), 2)]
    keep = full[(full[:, 0] > 12)]
    top = keep[(keep[:, 1] < LEAF_H / 2)]; topL = top[np.argmin(top[:, 0])][1]
    bot = keep[(keep[:, 1] > LEAF_H / 2)]; botL = bot[np.argmin(bot[:, 0])][1]
    order = np.roll(full, -int(np.argmin(np.hypot(full[:, 0] - 12, full[:, 1] - topL))), axis=0)
    body = order[order[:, 0] > 12]
    if body[0][1] > LEAF_H / 2: body = body[::-1]
    leaf = np.vstack([[spine(topL), topL], body, [spine(botL), botL]])

    # A and B where they lie in photos 0001 and 0004
    def place(n, mask, ref, Tref):
        img = ph[n]; h, w = img.shape[:2]
        m = cv2.resize(mask, (w, h), interpolation=cv2.INTER_AREA) > 127
        grow = cv2.dilate(m.astype(np.uint8), np.ones((25, 25), np.uint8)) > 0
        T, info = register(img, ph[ref], (paper(img) > 0) & ~grow, paper(ph[ref]) > 0)
        return biggest(m), Tref @ T, info
    cA, TA, report["A_register"] = place(1, maskA, 3, T3)
    cB, TB, report["B_register"] = place(4, maskB, 6, T6r)
    A, B = apply(TA, cA), apply(TB, cB)
    # The guard covers A's spine edge on both sides. The msDesc (213-222 mm) is wider than what is visible.
    A[:, 0] -= HIDDEN_A * np.clip((12 - A[:, 0]) / 5, 0, 1)

    def reverse(n, front, spine_side):
        """Reverse photo -> mm on the recto, laid on the front outline by its free edges."""
        img = ph[n]; h, w = img.shape[:2]; s = sides(biggest(paper(img)), h, w)
        free = np.vstack([s[k] for k in ("top", "bottom", "left" if spine_side == "right" else "right")])
        x0, y0 = free.min(0); x1, y1 = free.max(0); fx0, fy0 = front.min(0); fx1, fy1 = front.max(0)
        k = (fy1 - fy0) / (y1 - y0)
        # Reverse of A: free edge left in the photo. Reverse of B: free edge right, seen from the recto side,
        # so it is not mirrored.
        if spine_side == "right":
            S = np.array([[-k, 0, fx1 + k * x0], [0, k, fy0 - k * y0], [0, 0, 1.0]])
        else:
            S = np.array([[k, 0, fx1 - k * x1], [0, k, fy0 - k * y0], [0, 0, 1.0]])
        return fit_outline(free, front, S)
    T2, report["A_reverse"] = reverse(2, A, "right")
    T5, report["B_reverse"] = reverse(5, B, "left")

    # Spine edge of A as visible on its reverse (photo 0002) and of B at its fold (photo 0005)
    for name, T, e in (("A", T2, [(1072.5, 30), (1071, 325), (1068.5, 675), (1063.5, 1025), (1060.5, 1215)]),
                       ("B", T5, [(14.5, 22), (14, 195), (14, 325), (15, 385)])):
        report[f"{name}_reverse_spine"] = np.round(apply(T, np.array(e, float) * 2), 1).tolist()
    report["A_front_spine"] = [[round(float(A[np.abs(A[:, 1] - y) < .3, 0].min()), 1), y] for y in (15, 80, 150, 220)]

    for name, o in (("leaf1", leaf), ("A", A), ("B", B)):
        report[f"{name}_size_mm"] = dict(width=spans(o, 0), height=spans(o, 1))

    pieces = {}
    jobs = dict(leaf1=(leaf, (3, T3), (6, T6r)), A=(A, (1, TA), (2, T2)), B=(B, (4, TB), (5, T5)))
    for name, (o, (nf, Tf), (nb, Tb)) in jobs.items():
        box = bbox(o); entry = dict(outline=simplify(o), box=box)
        onverso = name == "B"          # B carries its text on the side that faces the verso reader
        for key, n, T, behind in (("front", nf, Tf, onverso), ("back", nb, Tb, not onverso)):
            b = seen_from_behind(box) if behind else box
            img = fill_table(ph[n], MIRROR @ T if behind else T, b)
            f = f"{name}-{key}.jpg"; cv2.imwrite(str(OUT / f), img, [cv2.IMWRITE_JPEG_QUALITY, 84])
            entry[key] = dict(image=f, photo=n)
        pieces[name] = entry
    layer, entries = blue_layer(cv2.imread(str(OUT / "A-front.jpg")))
    cv2.imwrite(str(OUT / "A-front-blue.png"), layer, [cv2.IMWRITE_PNG_COMPRESSION, 9])
    report["blue_mm2"] = [[e["text"], e.pop("blue_mm2")] for e in entries]

    # Only the measured keys are replaced; texts and assumptions in manuscript.json are edited by hand.
    target = OUT / "manuscript.json"
    doc = json.loads(target.read_text(encoding="utf-8"))
    for piece in doc["pieces"]:
        if piece["id"] in pieces:
            piece.update({k: v for k, v in pieces[piece["id"]].items() if k in ("outline", "box")})
            for side in ("front", "back"):
                piece.setdefault(side, {}).update(pieces[piece["id"]][side])
        for h in piece.get("highlights", []):
            if h["id"] == "blue-edits":
                h.update(image="A-front-blue.png", entries=entries)
    text = json.dumps(doc, indent=1, ensure_ascii=False, default=float)
    text = re.sub(r"\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m[1]) + "]", text)
    target.write_text(text + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(report, indent=1, default=float))
    if a.debug:
        for name, base, T in (("d_recto_inplace", 1, TA), ("d_recto_bare", 3, T3), ("d_verso_inplace", 4, TB), ("d_verso_bare", 6, T6r)):
            box = [-MARGIN, -MARGIN, LEAF_W + MARGIN, LEAF_H + MARGIN]; im = warp(ph[base], T, box)
            for o, c in ((leaf, (0, 200, 0)), (A, (0, 0, 255)), (B, (255, 0, 0))):
                cv2.polylines(im, [np.int32((o + MARGIN) * PX)], True, c, 4)
            cv2.imwrite(f"{a.debug}/{name}.jpg", cv2.resize(im, None, fx=.4, fy=.4, interpolation=cv2.INTER_AREA))


if __name__ == "__main__":
    main()
