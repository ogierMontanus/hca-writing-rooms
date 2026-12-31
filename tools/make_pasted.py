"""Write manuscript.json files for manuscripts with pasted slips, straight from their TEI files.

    python tools/make_pasted.py <manus-data folder> --cache <scratch folder> [--only <id> ...] [--check <folder>]

The manuscripts and what the script cannot read from the TEI (title, sizes, corrections) are listed
in tools/pasted_manuscripts.json. Method, choices and results: docs/pasted-slips.md.

For every slip the TEI names two photographs of the same page: one with the slip lying in place, one
with it lifted (the text beneath). The two are matched (SIFT features, a similarity transform fitted
with RANSAC) and subtracted; what differs is the slip. Its outline is the edge of that area. Which of
the two photographs shows the slip on top is told by the colour of the paper, compared with the
photograph of the slip's back. Leaves are found as the light paper on the dark ground. The facsimiles
stay on img.andersen.sdu.dk: the data file holds IIIF addresses that cut out each leaf and slip.
Needs numpy, Pillow and opencv-python-headless.
"""
import argparse, json, re, sys, time, urllib.error, urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

import cv2
import numpy as np

IIIF = "https://img.andersen.sdu.dk/iiif/2"
ROOT = Path(__file__).resolve().parent.parent
OUT = ROOT / "public" / "manuscripts"
CONFIG = Path(__file__).resolve().parent / "pasted_manuscripts.json"
TEI = "{http://www.tei-c.org/ns/1.0}"
SCALE = 0.16                 # working copies: this share of the original pixels (about 6 px per mm)
WEB = 1400                   # width of the pictures the viewer fetches
PX_PER_MM = 39.0             # originals of the Royal Library's scans, where no size is documented (see docs)
SLIP = re.compile(r"overkl|\blap\b|lapper|seddel|sedler", re.I)
BACK = re.compile(r"bagsid", re.I)
SIDE = re.compile(r"^\s*(\d+[a-z]?)\.?\s*(recto|verso|r|v)\b", re.I)


def T(da, en):
    return {"da": da, "en": en}


def fetch(url, path):
    for k in range(6):
        try:
            data = urllib.request.urlopen(url, timeout=120).read()
            path.write_bytes(data)
            return
        except urllib.error.HTTPError as e:
            if e.code in (400, 403, 404):                        # not there: no use asking again
                raise
            err = e
            time.sleep(3 * (k + 1))
        except Exception as e:                                   # the server drops a request now and then
            err = e
            time.sleep(3 * (k + 1))
    raise err


class Photo:
    """One facsimile: a working copy and the scale between it and the original."""
    cache = None
    _all = {}

    def __new__(cls, facs):
        if facs not in cls._all:
            p = super().__new__(cls)
            p._load(facs)
            cls._all[facs] = p
        return cls._all[facs]

    def _load(self, facs):
        self.facs, self.url = facs, f"{IIIF}/{facs}"
        meta = self.cache / f"{facs}.json"
        if not meta.exists():
            fetch(f"{self.url}/info.json", meta)
        info = json.loads(meta.read_text())
        self.W, self.H = info["width"], info["height"]
        w = self.W if self.W < 2500 else round(self.W * SCALE)
        name = self.cache / f"{facs}_{w}.jpg"
        if not name.exists():
            fetch(f"{self.url}/full/{w},/0/default.jpg", name)
        self.img = cv2.imread(str(name))
        self.k = self.img.shape[1] / self.W                      # working pixels per original pixel
        self.grey = cv2.cvtColor(self.img, cv2.COLOR_BGR2GRAY)
        self._feats = None

    def feats(self):
        if self._feats is None:
            self._feats = cv2.SIFT_create(nfeatures=8000).detectAndCompute(self.grey, None)
        return self._feats

    def address(self, box, turn=0.0, width=WEB):
        """IIIF address of a box given in working pixels, turned clockwise by turn degrees."""
        x0, y0, x1, y1 = (v / self.k for v in box)
        x0, y0 = max(0, round(x0)), max(0, round(y0))
        x1, y1 = min(self.W, round(x1)), min(self.H, round(y1))
        return f"{self.url}/{x0},{y0},{x1 - x0},{y1 - y0}/{min(width, x1 - x0)},/{turn:g}/default.jpg"


def register(a, b):
    """Similarity transform from photograph a to photograph b: (2x3 matrix, agreeing matches, matches).

    Handwriting repeats itself, so a stroke has many look-alikes on a page, and a match over the whole
    picture is often wrong. A feature is therefore compared only with the features of b near the place
    where it is expected: the same place in the frame, or the same place relative to a corner or the centre
    of the paper, since the two photographs may be framed differently. The guess with most agreeing
    matches wins. Only a transform close to a shift (scale 0.9-1.1 in original pixels, turn below 5°) is
    accepted."""
    k1, d1 = a.feats()
    k2, d2 = b.feats()
    if d1 is None or d2 is None or len(d1) < 40 or len(d2) < 40:
        return None
    p1 = np.float32([k.pt for k in k1]) / a.k                     # original pixels
    p2 = np.float32([k.pt for k in k2]) / b.k
    knn = cv2.FlannBasedMatcher(dict(algorithm=1, trees=5), dict(checks=64)).knnMatch(d1, d2, k=min(40, len(d2)))
    qi = np.array([m.queryIdx for ms in knn for m in ms])
    ti = np.array([m.trainIdx for ms in knn for m in ms])
    dist = np.array([m.distance for ms in knn for m in ms])
    box = lambda ph: [v / ph.k for v in bounds_of(sheets(ph)[0])]
    A, B = box(a), box(b)
    guesses = [(0.0, 0.0), (B[0] - A[0], B[1] - A[1]), (B[2] - A[2], B[1] - A[1]), (B[0] - A[0], B[3] - A[3]),
               (B[2] - A[2], B[3] - A[3]), ((B[0] + B[2] - A[0] - A[2]) / 2, (B[1] + B[3] - A[1] - A[3]) / 2)]
    best = None
    for dx, dy in guesses:
        near = np.linalg.norm(p1[qi] + np.float32([dx, dy]) - p2[ti], axis=1) < 0.08 * b.W
        good = []
        q, t, d = qi[near], ti[near], dist[near]
        order = np.lexsort((d, q))                                 # by feature, then distance
        q, t, d = q[order], t[order], d[order]
        first = np.r_[True, q[1:] != q[:-1]]
        idx = np.nonzero(first)[0]
        for k, i in enumerate(idx):
            j = idx[k + 1] if k + 1 < len(idx) else len(q)
            if j - i >= 2 and d[i] < 0.8 * d[i + 1]:
                good.append((q[i], t[i]))
        if len(good) < 10:
            continue
        src = np.float32([k1[i].pt for i, _ in good])
        dst = np.float32([k2[j].pt for _, j in good])
        M, inl = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC, ransacReprojThreshold=3, maxIters=5000, confidence=0.999)
        if M is None:
            continue
        scale = np.hypot(M[0, 0], M[1, 0]) / a.k * b.k
        turn = np.degrees(np.arctan2(M[1, 0], M[0, 0]))
        if not 0.9 < scale < 1.1 or abs(turn) > 5:
            continue
        if best is None or inl.sum() > best[1]:
            best = (M, int(inl.sum()), len(good))
    if best is None and (a.W < 0.8 * b.W or a.W > 1.25 * b.W):
        # a close-up or a cut-out at another scale: compare all features, any scale
        good = [(m.queryIdx, m.trainIdx) for ms in knn if len(ms) >= 2 for m, n in [ms[:2]] if m.distance < 0.75 * n.distance]
        if len(good) >= 10:
            src = np.float32([k1[i].pt for i, _ in good])
            dst = np.float32([k2[j].pt for _, j in good])
            M, inl = cv2.estimateAffinePartial2D(src, dst, method=cv2.RANSAC, ransacReprojThreshold=3, maxIters=5000, confidence=0.999)
            if M is not None and abs(np.degrees(np.arctan2(M[1, 0], M[0, 0]))) < 5 and inl.sum() >= 25:
                best = (M, int(inl.sum()), len(good))
    return best


def bounds_of(mask):
    ys, xs = np.nonzero(mask)
    return xs.min(), ys.min(), xs.max() + 1, ys.max() + 1


def fill(mask):
    h, w = mask.shape
    ff = np.pad(mask.astype(np.uint8), 1)
    cv2.floodFill(ff, np.zeros((h + 4, w + 4), np.uint8), (0, 0), 2)
    return ff[1:-1, 1:-1] != 2


def sheets(photo, smallest=0.01):
    """Light paper on the dark ground: one filled mask per sheet, largest first."""
    g = cv2.GaussianBlur(photo.grey, (5, 5), 0)
    t, _ = cv2.threshold(g, 0, 255, cv2.THRESH_BINARY + cv2.THRESH_OTSU)
    m = (g > t).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, np.ones((9, 9), np.uint8))
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, np.ones((7, 7), np.uint8))        # pins and threads
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    order = sorted(range(1, n), key=lambda i: -st[i, 4])
    return [fill(lab == i) for i in order if st[i, 4] >= smallest * m.size]


class Side:
    """One page as photographed: where the leaf is, and millimetres <-> working pixels.

    The leaf is the largest sheet in the photograph. Its left and right edges are medians over the middle
    of its height, its top a median over the middle of its width, so that pins, guards and a neighbouring
    leaf at the edge of the frame count for little. The scale comes from the leaf's documented width, or
    from PX_PER_MM where none is documented."""

    def __init__(self, photo, width=None, height=None, page=None):
        self.photo = photo
        mask = sheets(photo)[0]
        if page:                                                 # one page of a two-page photograph
            x, y, w, h = (round(v * photo.k) for v in page)
            keep = np.zeros_like(mask)
            keep[y:y + h, x:x + w] = True
            mask &= keep
        rows, cols = np.nonzero(mask.any(axis=1))[0], np.nonzero(mask.any(axis=0))[0]
        band = mask[rows[0] + len(rows) // 5: rows[0] + len(rows) * 4 // 5]
        band = band[band.any(axis=1)]
        left = float(np.median(np.argmax(band, axis=1)))
        right = float(band.shape[1] - np.median(np.argmax(band[:, ::-1], axis=1)))
        mid = mask[:, cols[0] + len(cols) // 5: cols[0] + len(cols) * 4 // 5]
        mid = mid[:, mid.any(axis=0)]
        top = float(np.median(np.argmax(mid, axis=0)))
        bottom = float(mid.shape[0] - np.median(np.argmax(mid[::-1], axis=0)))
        self.measured = ((right - left) / photo.k / PX_PER_MM, (bottom - top) / photo.k / PX_PER_MM)
        self.pxmm = (right - left) / width if width else photo.k * PX_PER_MM
        self.width = width or (right - left) / self.pxmm
        self.height = height or (bottom - top) / self.pxmm
        self.origin = complex(left, top)
        self.box = (left, top, left + self.width * self.pxmm, top + self.height * self.pxmm)
        self.mask = mask

    def mm(self, z):
        return (np.asarray(z) - self.origin) / self.pxmm

    def outline(self, steps=24):
        """The edge of the paper, in mm, cut off at the leaf's size; clockwise from the top left."""
        x0, y0, x1, y1 = (int(round(v)) for v in self.box)
        h, w = self.mask.shape
        cut = np.zeros_like(self.mask)
        cut[max(0, y0):min(h, y1), max(0, x0):min(w, x1)] = self.mask[max(0, y0):min(h, y1), max(0, x0):min(w, x1)]
        cut = cut[max(0, y0):y1, max(0, x0):x1]
        H, W = cut.shape

        def edge(a, i):
            col = a[:, max(0, i - 6):i + 7]
            col = col[:, col.any(axis=0)]
            return float(np.median(np.argmax(col, axis=0))) if col.size else 0.0

        xs = np.linspace(0.03 * W, 0.97 * W, steps).astype(int)
        ys = np.linspace(0.03 * H, 0.97 * H, steps).astype(int)
        t = [(i, edge(cut, i)) for i in xs]
        b = [(i, H - edge(cut[::-1], i)) for i in xs]
        l = [(edge(cut.T, j), j) for j in ys]
        r = [(W - edge(cut.T[::-1], j), j) for j in ys]
        ring = [(l[0][0], t[0][1]), *t[1:-1], (r[0][0], t[-1][1]), *r[1:-1], (r[-1][0], b[-1][1]), *b[-2:0:-1], (l[-1][0], b[0][1]), *l[-2:0:-1]]
        return [[round(min(max(x / self.pxmm, 0), self.width), 2), round(min(max(y / self.pxmm, 0), self.height), 2)] for x, y in ring]


def difference(a, b, M, pxmm):
    """Colour difference of photograph a, moved onto b by M, and b; zero where a does not reach.

    Paper is not flat, and two photographs of one page differ by more than a shift and a turn. What is
    left after M is taken up by a smooth optical flow, held to at most 2 mm, so that only what really
    changed (the slip) stands out. The colour is compared on copies blurred by about 0.4 mm."""
    h, w = b.grey.shape
    moved = cv2.warpAffine(a.img, M, (w, h), flags=cv2.INTER_LINEAR)
    valid = cv2.warpAffine(np.ones(a.grey.shape, np.uint8), M, (w, h), flags=cv2.INTER_NEAREST)
    win = max(15, int(pxmm * 8)) | 1
    flow = cv2.calcOpticalFlowFarneback(b.grey, cv2.cvtColor(moved, cv2.COLOR_BGR2GRAY), None, 0.5, 4, win, 3, 7, 1.5, 0)
    flow = cv2.GaussianBlur(flow, (0, 0), pxmm * 4)
    size = np.linalg.norm(flow, axis=2, keepdims=True)
    flow *= np.minimum(1, 2 * pxmm / np.maximum(size, 1e-6))
    gx, gy = np.meshgrid(np.arange(w, dtype=np.float32), np.arange(h, dtype=np.float32))
    moved = cv2.remap(moved, gx + flow[..., 0], gy + flow[..., 1], cv2.INTER_LINEAR)
    valid = cv2.remap(valid, gx + flow[..., 0], gy + flow[..., 1], cv2.INTER_NEAREST)
    valid = cv2.erode(valid, np.ones((9, 9), np.uint8)) > 0
    lab = lambda im: cv2.cvtColor(cv2.GaussianBlur(im, (0, 0), 2.5), cv2.COLOR_BGR2LAB).astype(np.float32)
    A, B = lab(moved), lab(b.img)
    # The two photographs may be exposed differently: match the colours of a to b first, by the median
    # and spread of each channel over the paper that both show.
    sel = valid & (B[..., 0] > np.percentile(B[..., 0][valid], 30))
    for c in range(3):
        qa, qb = np.percentile(A[..., c][sel], [25, 75]), np.percentile(B[..., c][sel], [25, 75])
        k = (qb[1] - qb[0]) / max(1e-3, qa[1] - qa[0]) if c == 0 else 1.0
        A[..., c] = (A[..., c] - np.median(A[..., c][sel])) * k + np.median(B[..., c][sel])
    d = np.linalg.norm(A - B, axis=2)
    d[~valid] = 0
    return d, moved


def regions(d, pxmm, count, under, over):
    """The areas where two photographs differ: the slips. Largest first, at most count.

    under: the paper in the photograph of the page; over: the paper in the other photograph, moved onto it.
    The edges of the leaf never agree exactly in two photographs, so the search keeps 2 mm inside the paper
    that both show, and grows back out afterwards, also onto paper that only the photograph with the slip
    shows: a slip that reaches past the leaf."""
    disk = lambda mm: cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (2 * max(1, int(round(pxmm * mm))) + 1,) * 2)
    both = cv2.erode((under & over).astype(np.uint8), disk(2)) > 0
    m = ((d > 13) & both).astype(np.uint8)
    m = cv2.morphologyEx(m, cv2.MORPH_CLOSE, disk(3))           # joins the strokes of the text into an area
    m = cv2.morphologyEx(m, cv2.MORPH_OPEN, disk(1.5))
    n, lab, st, _ = cv2.connectedComponentsWithStats(m)
    found = []
    for i in range(1, n):
        part = fill(lab == i)
        if part.sum() / pxmm ** 2 < 150:                         # mm²: pins, glare, a stray stroke
            continue
        grown = (cv2.dilate(part.astype(np.uint8), disk(2.6)) > 0) & ~both    # only back over the 2 mm left out at the edge
        part = fill(cv2.morphologyEx(((part | grown) & (under | over)).astype(np.uint8), cv2.MORPH_OPEN, disk(1)) > 0)
        reach = over & ~under                                    # paper only where the slip is on
        if reach.any():
            n2, lab2 = cv2.connectedComponents(reach.astype(np.uint8))
            touch = set(np.unique(lab2[cv2.dilate(part.astype(np.uint8), disk(1)) > 0])) - {0}
            for t in touch:
                part |= lab2 == t
        found.append(part)
    found.sort(key=lambda p: -p.sum())
    return found[:count] if count else found


def split(found, count, moved, pxmm):
    """Cut the largest area in two along the strongest horizontal edge in its middle half.

    Two slips pasted edge to edge come out of the difference as one area. In the photograph with the
    slips in place, the upper slip's lower edge (or the lower one's upper edge) is a line across it."""
    while len(found) < count:
        big = found.pop(0)
        grey = cv2.GaussianBlur(cv2.cvtColor(moved, cv2.COLOR_BGR2GRAY), (0, 0), 1.5).astype(float)
        gy = np.abs(np.diff(grey, axis=0))
        ys, xs = np.nonzero(big)
        y0, y1 = ys.min(), ys.max()
        rows = range(int(y0 + 0.25 * (y1 - y0)), int(y0 + 0.75 * (y1 - y0)))
        width = lambda y: big[y].sum()
        # an edge runs the whole width; text lines do not: median, not mean
        score = [np.median(gy[y - 1:y + 2][:, big[y]].max(axis=0)) if width(y) > 20 else 0 for y in rows]
        cut = rows[int(np.argmax(score))]
        top, bottom = big.copy(), big.copy()
        top[cut:] = False
        bottom[:cut] = False
        found = sorted(found + [top, bottom], key=lambda p: -p.sum())
    return sorted(found[:count], key=lambda m: np.nonzero(m)[0].mean())


def outline_of(mask, pxmm):
    """The edge of an area as a polygon.

    The edge of a difference is ragged where ink meets the slip's border, so the area is smoothed
    first (gaps up to 6 mm closed, edges blurred by 1.5 mm). A slip is mostly cut straight: if the convex hull adds less than 12 % to the
    area, the hull is the outline; otherwise the smoothed edge, simplified to within 0.6 mm."""
    m = cv2.morphologyEx(mask.astype(np.uint8), cv2.MORPH_CLOSE, cv2.getStructuringElement(cv2.MORPH_ELLIPSE, (int(12 * pxmm) | 1,) * 2))
    m = cv2.GaussianBlur(m.astype(np.float32), (0, 0), max(1.0, 1.5 * pxmm)) > 0.5
    cs, _ = cv2.findContours(m.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    if not cs:
        cs, _ = cv2.findContours(mask.astype(np.uint8), cv2.RETR_EXTERNAL, cv2.CHAIN_APPROX_NONE)
    c = max(cs, key=cv2.contourArea)
    hull = cv2.convexHull(c)
    if cv2.contourArea(hull) < 1.12 * max(1.0, cv2.contourArea(c)):
        c = hull
    c = cv2.approxPolyDP(c, 0.6 * pxmm, True)[:, 0, :].astype(float)
    if len(c) < 4:
        x, y, w, h = cv2.boundingRect(mask.astype(np.uint8))
        c = np.array([[x, y], [x + w, y], [x + w, y + h], [x, y + h]], float)
    return c[:, 0] + 1j * c[:, 1]


def paper_colour(photo, mask):
    """Median colour of the lighter half of the pixels in the mask: the paper, not the ink."""
    lab = cv2.cvtColor(photo.img, cv2.COLOR_BGR2LAB).reshape(-1, 3).astype(float)
    sel = lab[mask.reshape(-1)]
    if len(sel) < 50:
        return None
    sel = sel[sel[:, 0] >= np.percentile(sel[:, 0], 50)]
    return np.median(sel, axis=0)


def transform(M, z):
    z = np.asarray(z)
    return M[0, 0] * z.real + M[0, 1] * z.imag + M[0, 2] + 1j * (M[1, 0] * z.real + M[1, 1] * z.imag + M[1, 2])


def bounds(z):
    return [float(z.real.min()), float(z.imag.min()), float(z.real.max()), float(z.imag.max())]


def read_tei(path):
    """Pages, slips and backs in document order. Commented-out page breaks are not read."""
    found = []
    for e in ET.parse(path).iter():
        if e.tag in (TEI + "pb", TEI + "milestone") and e.get("facs") and e.get("facs") != ".tif":
            found.append({"n": e.get("n", "").strip(), "facs": e.get("facs"), "select": e.get("select")})
    return found


PAGE = re.compile(r"^\s*(\d+)\b")


def side_name(n, paginated=False):
    """'3 verso, overklæbning' -> '3 verso'. In a paginated manuscript, page 5 is leaf 3 recto."""
    m = SIDE.match(n)
    if not m and paginated and PAGE.match(n):
        p = int(PAGE.match(n).group(1))
        return f"{(p + 1) // 2} {'recto' if p % 2 else 'verso'}"
    if not m:
        return None
    s = m.group(2).lower()
    return f"{m.group(1)} {'recto' if s.startswith('r') else 'verso'}"


def main():
    args = argparse.ArgumentParser()
    args.add_argument("manus_data", type=Path)
    args.add_argument("--cache", required=True, type=Path)
    args.add_argument("--only", nargs="*")
    args.add_argument("--check", type=Path, help="write a picture of every slip found here")
    args = args.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    Photo.cache = args.cache
    config = json.loads(CONFIG.read_text(encoding="utf-8"))
    report = {}
    for entry in config["manuscripts"]:
        if args.only and entry["id"] not in args.only:
            continue
        print("==", entry["id"], flush=True)
        report[entry["id"]] = build(entry, args)
    if args.check:
        (args.check / "report.json").write_text(json.dumps(report, ensure_ascii=False, indent=1), encoding="utf-8")


def build(entry, args):
    notes = []                                                   # what went wrong or was guessed, for the report
    pbs = read_tei(args.manus_data / entry["tei"])
    for fix in entry.get("facs", []):                            # corrections of @facs, explained in the config
        for p in pbs:
            if p["n"] == fix["n"] and p["facs"] == fix["was"]:
                p["facs"] = fix["is"]
                notes.append(f"facs of “{fix['n']}” read as {fix['is']} instead of {fix['was']}: {fix['why']}")
    fmap = entry.get("facsMap", {})
    if fmap:                                                     # the same photographs, under other names on the image server
        hit = 0
        for p in pbs:
            new = fmap.get(f"{p['n']}|{p['facs']}") or fmap.get(p["n"])
            if new:
                p["facs"], p["select"], hit = new, None, hit + 1
        notes.append(f"{hit} @facs replaced after facsMap in the config: {entry.get('facsMapWhy', '')}")
    skip = set(entry.get("skip", []))
    pages, slips = {}, []                                        # side -> pb ; slip pbs with their back
    for p in pbs:
        if p["n"] in skip:
            continue
        name = side_name(p["n"], entry.get("paginated"))
        if not name:
            notes.append(f"page break “{p['n']}” ({p['facs']}) not understood, left out")
            continue
        rest = p["n"][(SIDE.match(p["n"]) or PAGE.match(p["n"])).end():]
        if SLIP.search(rest):
            if BACK.search(rest):
                for s in reversed(slips):
                    if s["side"] == name and "back" not in s:
                        s["back"] = p
                        break
                else:
                    notes.append(f"back “{p['n']}” has no front before it")
            else:
                slips.append({"side": name, "pb": p})
        elif name in pages:
            notes.append(f"“{p['n']}” occurs twice; the first ({pages[name]['facs']}) is used")
        else:
            pages[name] = p
    sizes = entry.get("leaves", {})
    default = entry.get("size")                                  # [width, height] in mm, or None
    sides = {}
    for name, p in pages.items():
        number = name.split()[0]
        w, h = sizes.get(number, default) or (None, None)
        page = [int(v) for v in p["select"].split(",")] if p.get("select") and not SLIP.search(p["n"]) else None
        if entry.get("select", {}).get(name):                    # the page's paper, set by hand (a slip lifted over its edge)
            page = [int(v) for v in entry["select"][name].split(",")]
            notes.append(f"{name}: the page's paper set by hand to {entry['select'][name]} on {p['facs']}")
        try:
            sides[name] = Side(Photo(p["facs"]), w, h, page)
        except Exception as e:
            notes.append(f"photograph of {name} ({p['facs']}) could not be read: {e}")

    pieces, found_slips = [], []
    for s in slips:
        why = pick(entry.get("drop", {}), s["pb"])
        if why:
            notes.append(f"slip “{s['pb']['n']}” ({s['pb']['facs']}) left out: {why}")
            continue
        if s["side"] not in sides:
            notes.append(f"slip “{s['pb']['n']}”: no photograph of {s['side']}; left out")
            continue
        try:
            found_slips += locate(s, sides, notes, entry, args)
        except Exception as e:
            notes.append(f"slip “{s['pb']['n']}” not placed: {e}")

    numbers = sorted({n.split()[0] for n in sides}, key=lambda v: (int(re.match(r"\d+", v).group()), v))
    for number in numbers:
        recto, verso = sides.get(f"{number} recto"), sides.get(f"{number} verso")
        blank = None
        if recto and not verso and str(number) in entry.get("blankVerso", []):
            verso, blank = recto, blank_patch(recto)                 # an empty page, not photographed
            notes.append(f"leaf {number}: verso not photographed but empty after the manuscript description; shown as blank paper")
        if not recto or not verso:
            notes.append(f"leaf {number}: {'recto' if not recto else 'verso'} has no photograph; leaf left out")
            continue
        under = {k: v for k, v in (("recto", recto), ("verso", verso))}
        for f in found_slips:                                    # the leaf's own picture is the one without slips
            if f["side"].split()[0] == number and f.get("beneath"):
                under[f["side"].split()[1]] = f["beneath"]
        w, h = recto.width, recto.height
        documented = sizes.get(number, default)
        piece = {"id": f"leaf{number}", "kind": "leaf", "label": T(f"Blad {number}", f"Leaf {number}"),
                 "outline": under["recto"].outline(), "box": [0, 0, round(w, 2), round(h, 2)],
                 "front": {"image": under["recto"].photo.address(under["recto"].box)},
                 "back": {"image": under["verso"].photo.address(under["verso"].box)},
                 "status": {"outline": "derived", "position": "derived", "order": "derived"}}
        if blank:
            piece["back"] = {"image": blank}
            piece["description"] = T(f"Bl. {number}v er ubeskrevet og ikke fotograferet. Den er her vist som blankt papir.",
                                     f"Leaf {number}v is empty and has not been photographed. It is shown here as blank paper.")
        if documented:
            piece["documentedSize"] = {"width": [documented[0]] * 2, "height": [documented[1]] * 2, "source": entry.get("sizeSource", "Manuskriptbeskrivelsen")}
        else:
            piece["status"]["outline"] = "assumed"
        pieces.append(piece)
        for side in ("recto", "verso"):
            mine = sorted((f for f in found_slips if f["side"] == f"{number} {side}"), key=lambda f: f["box"][1])
            for f in sorted(mine, key=lambda f: bool(f.get("over"))):    # a slip named "over" lies on those it overlaps
                under = [g for g in mine if g is not f and "layer" in g and overlap(g["box"], f["box"]) > 0.05]
                f["layer"] = 1 + max((g["layer"] for g in under), default=0) if f.get("over") else 1
            for i, f in enumerate(mine, 1):
                ordinal = f"{i}. " if len(mine) > 1 else ""
                ordinal_en = ["", "1st ", "2nd ", "3rd ", "4th ", "5th "][i if len(mine) > 1 else 0]
                label = T(f"{ordinal}{'overklæbning' if ordinal else 'Overklæbning'} på {number} {side}",
                          f"{ordinal_en}{'slip' if ordinal_en else 'Slip'} pasted on {number} {side}")
                piece = {"id": f"slip-{number}{side[0]}{i if len(mine) > 1 else ''}", "kind": "pasted", "label": label,
                         "attach": {"to": f"leaf{number}", "side": side, "layer": f["layer"], "hinge": "spine"},
                         "status": {"outline": "measured", "position": "derived" if f.get("cornered") else "measured", "order": "derived"},
                         "outline": f["outline"], "box": f["box"], "front": {"image": f["front"]}, "back": {"image": f["back"]}}
                if f.get("backBox"):
                    piece["backBox"] = f["backBox"]
                if f.get("description"):
                    piece["description"] = f["description"]
                pieces.append(piece)
    placed = sum(p["kind"] == "pasted" for p in pieces)
    write(entry, pieces, placed, notes)
    for n in notes:
        print("  -", n)
    return {"slips": len(slips), "placed": placed, "leaves": sum(p["kind"] == "leaf" for p in pieces), "notes": notes,
            "found": [{k: f[k] for k in ("side", "n", "size", "swapped", "matches", "backTurn", "backFit") if k in f} for f in found_slips]}


def pick(table, pb):
    """A setting in the config for one page break: by "n|facs", or by n alone."""
    return table.get(f"{pb['n']}|{pb['facs']}") or table.get(pb["n"])


def overlap(a, b):
    w = max(0, min(a[2], b[2]) - max(a[0], b[0]))
    h = max(0, min(a[3], b[3]) - max(a[1], b[1]))
    return w * h / max(1e-6, min((a[2] - a[0]) * (a[3] - a[1]), (b[2] - b[0]) * (b[3] - b[1])))


def locate(s, sides, notes, entry, args):
    """Find the slip(s) of one slip photograph on its page. Returns one record per slip."""
    n = s["pb"]["n"]
    page = sides[s["side"]]
    F, L = Photo(s["pb"]["facs"]), page.photo
    if pick(entry.get("loose", {}), s["pb"]):
        return [loose(s, page, pick(entry["loose"], s["pb"]), notes, entry, args)]
    fit = register(F, L)
    if not fit or fit[1] < 25:
        best = max(((register(F, o.photo), name) for name, o in sides.items() if o.photo is not F),
                   key=lambda r: r[0][1] if r[0] else 0)
        if best[0] and best[0][1] >= 25:
            notes.append(f"slip “{n}” ({F.facs}) matches {best[1]}, not {s['side']}; placed on {best[1]}")
            s = dict(s, side=best[1])
            page, L, fit = sides[best[1]], sides[best[1]].photo, best[0]
        elif pick(entry.get("corner", {}), s["pb"]):
            # A slip that covers nearly the whole page leaves too little of the page in view to match.
            # The two photographs are then laid on each other by the top left corner of the paper.
            A, B = bounds_of(sheets(F)[0]), bounds_of(sheets(L)[0])
            r = L.k / F.k
            fit = (np.float32([[r, 0, B[0] - A[0] * r], [0, r, B[1] - A[1] * r]]), 0, 0)
            notes.append(f"slip “{n}” ({F.facs}): too little of the page in view to match the photographs; laid on {L.facs} by the paper's top left corner")
            s = dict(s, cornered=True)
        else:
            raise ValueError(f"{F.facs} matches no page photograph (photographed on its own, or nearly all of the page covered)")
    M, inliers, tried = fit
    against = pick(entry.get("against", {}), s["pb"])
    if against:                                                  # several slips lifted one at a time: compare with the next photograph
        A = Photo(against)
        fa, al = register(F, A), register(A, L)
        if not fa or not al:
            raise ValueError(f"{F.facs} or {A.facs} does not match")
        M = np.vstack([al[0], [0, 0, 1]]) @ np.vstack([fa[0], [0, 0, 1]])
        M = np.float32(M[:2])
        inliers, tried = min(fa[1], al[1]), min(fa[2], al[2])
        notes.append(f"slip “{n}”: compared with {A.facs}, the photograph after it was lifted")
    count = entry.get("count", {}).get(n) or (2 if re.search(r"\bto\b|tosedler|2 lapper|to lapper", n) else 1)
    d, moved = difference(F, L, M, page.pxmm)
    if against:
        dA, _ = difference(F, A, fa[0], page.pxmm)
        d = cv2.warpAffine(dA.astype(np.float32), al[0], L.grey.shape[::-1], flags=cv2.INTER_LINEAR)
    over = cv2.warpAffine(sheets(F)[0].astype(np.uint8), M, L.grey.shape[::-1], flags=cv2.INTER_NEAREST) > 0
    found = regions(d, page.pxmm, None, page.mask, over)
    if n in entry.get("split", []):                              # slips edge to edge, named in the config
        found = split(found, len(found) + 1, moved, page.pxmm)
    found = sorted(found, key=lambda p: -p.sum())[:count]
    if not found:
        raise ValueError("the two photographs do not differ")
    if len(found) < count:                                       # slips that touch: cut along the edge between them
        found = split(found, count, moved, page.pxmm)
    if len(found) < count:
        notes.append(f"slip “{n}”: {count} slips expected, {len(found)} found")
    place = pick(entry.get("place", {}), s["pb"])
    if place:                                                    # read by eye off the red chalk outline on the page
        found = []
        for x, y, w, h in (place if isinstance(place[0], list) else [place]):
            o = page.origin
            rect = np.zeros(L.grey.shape, bool)
            r0, c0 = max(0, int(o.imag + y * page.pxmm)), max(0, int(o.real + x * page.pxmm))
            rect[r0:max(r0, int(o.imag + (y + h) * page.pxmm)), c0:max(c0, int(o.real + (x + w) * page.pxmm))] = True
            found.append(rect)
            notes.append(f"slip “{n}”: outline set by hand to {w} × {h} mm at ({x}, {y}) mm, from the manuscript description or read off the photographs")
    back = Photo(s["back"]["facs"]) if s.get("back") else None
    back_sheets = sheets(back, 0.004) if back else []
    back_sheets.sort(key=lambda m: np.nonzero(m)[0].mean())     # top to bottom, as the slips
    found.sort(key=lambda m: np.nonzero(m)[0].mean())
    if back and len(back_sheets) < len(found):
        notes.append(f"slip “{n}”: {len(found)} slips but {len(back_sheets)} sheets on the photograph of the back")
    Minv = cv2.invertAffineTransform(M)
    out = []
    # Which photograph shows the slip on top? The one whose paper there has the colour of the back.
    # Decided once for the pair of photographs, from the largest slip.
    swapped = False
    big = max(range(len(found)), key=lambda j: found[j].sum())
    if back_sheets:
        ref = paper_colour(back, max(back_sheets, key=np.sum) if len(back_sheets) != len(found) else back_sheets[big])
        inner = cv2.erode(found[big].astype(np.uint8), np.ones((15, 15), np.uint8)) > 0
        cf, cl = paper_colour_img(moved, inner), paper_colour(L, inner)
        if ref is not None and cf is not None and cl is not None:
            df, dl = np.linalg.norm(cf - ref), np.linalg.norm(cl - ref)
            if dl < 0.6 * df and df - dl > 4:
                notes.append(f"slip “{n}”: by the colour of the paper, the photograph of the page ({L.facs}) may be the one with the slip in place; check")
    if pick(entry.get("on", {}), s["pb"]):                    # checked by eye: the page's photograph shows the slip in place
        swapped = pick(entry["on"], s["pb"]) == "page"
    clip = pick(entry.get("clip", {}), s["pb"])
    for j, region in enumerate(found):
        if clip:                                                 # cut to the height in the manuscript description
            h_mm, anchor = clip[j] if isinstance(clip[0], list) else clip
            rows = np.nonzero(region.any(axis=1))[0]
            h = int(round(h_mm * page.pxmm))
            lo = rows.min() if anchor == "top" else rows.max() + 1 - h
            keep = np.zeros_like(region)
            keep[max(lo, 0):lo + h] = True
            region = region & keep
            notes.append(f"slip “{n}”: cut to {h_mm} mm high from the {anchor} (height from the manuscript description, or read off the photographs)")
        if place:                                                # a rectangle set by hand stays a rectangle
            ys, xs = np.nonzero(region)
            x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
            ring = np.array([complex(x0, y0), complex(x1, y0), complex(x1, y1), complex(x0, y1)])
        else:
            ring = outline_of(region, page.pxmm)                 # in the page photograph
        in_mm = page.mm(ring)
        mirrored = s["side"].endswith("verso")
        x0, y0, x1, y1 = bounds(in_mm)
        if mirrored:
            x0, x1 = page.width - x1, page.width - x0
        box = [round(v, 2) for v in (x0, y0, x1, y1)]
        pts = [[round(float(page.width - p.real if mirrored else p.real), 2), round(float(p.imag), 2)] for p in in_mm]
        on_photo, on_box = (L, bounds(ring)) if swapped else (F, bounds(transform(Minv, ring)))
        rec = {"cornered": s.get("cornered", False) or bool(place), "side": s["side"], "n": n, "outline": pts, "box": box, "front": on_photo.address(on_box),
               "size": [round(x1 - x0, 1), round(y1 - y0, 1)], "swapped": swapped, "matches": f"{inliers}/{tried}",
               "over": entry.get("over", {}).get(n, False)}
        if swapped:                                              # the slip pb shows the page beneath: use it as the leaf's picture
            rec["beneath"] = side_from(F, M, page)
            notes.append(f"slip “{n}”: the photograph of the page ({L.facs}) shows the slip in place, the slip's ({F.facs}) the text beneath")
        if back_sheets and not pick(entry.get("blankBack", {}), s["pb"]):
            sheet = back_sheets[min(j, len(back_sheets) - 1)]
            rec.update(back_of(back, sheet, region, page, box))
        else:
            rec["back"] = blank_patch(page)
            rec["description"] = T("Lappens bagside er ikke fotograferet. Den er her vist som blankt papir.",
                                   "The back of the slip has not been photographed. It is shown here as blank paper.")
            notes.append(f"slip “{n}”: no photograph of the back; shown as blank paper")
        if args.check:
            check_picture(args.check / f"{entry['id']}_{len(out) + 1}_{re.sub(r'[^0-9a-z]+', '-', n.lower())}.jpg", F, L, M, region, ring, back, rec)
        out.append(rec)
    return out


def loose(s, page, how, notes, entry, args):
    """A slip photographed on its own, not on its leaf: its outline from the paper inside pb/@select,
    its place on the leaf from the manuscript description (how["at"]: top left corner in mm, as seen)."""
    n, F = s["pb"]["n"], Photo(s["pb"]["facs"])
    region = np.ones(F.grey.shape, bool)
    if s["pb"].get("select"):
        x, y, w, h = (int(v) for v in s["pb"]["select"].split(","))
        region[:] = False
        region[int(y * F.k):int((y + h) * F.k), int(x * F.k):int((x + w) * F.k)] = True
    paper = max((m & region for m in sheets(F, 0.002)), key=np.sum)
    ring = outline_of(paper, 1)
    # the scale: the documented width of the slip if given, else the corpus scale
    pxmm = np.ptp(ring.real) / how["width"] if how.get("width") else F.k * PX_PER_MM
    z = (ring - complex(ring.real.min(), ring.imag.min())) / pxmm
    ax, ay = how["at"]
    h_mm = float(np.ptp(z.imag))
    ay = {"bottom": page.height - h_mm, "middle": (page.height - h_mm) / 2}.get(ay, ay)
    z = z + complex(ax, ay)
    mirrored = s["side"].endswith("verso")
    pts = [[round(float(page.width - p.real if mirrored else p.real), 2), round(float(p.imag), 2)] for p in z]
    x0, y0, x1, y1 = bounds(z)
    if mirrored:
        x0, x1 = page.width - x1, page.width - x0
    rec = {"side": s["side"], "n": n, "outline": pts, "box": [round(v, 2) for v in (x0, y0, x1, y1)],
           "front": F.address(bounds(ring)), "size": [round(x1 - x0, 1), round(y1 - y0, 1)], "swapped": False,
           "matches": "loose", "over": entry.get("over", {}).get(n, False), "cornered": True,
           "description": how.get("description")}
    notes.append(f"slip “{n}”: photographed on its own; placed at {how['at']} mm after the manuscript description")
    if s.get("back"):
        B = Photo(s["back"]["facs"])
        sel = s["back"].get("select")
        if sel:
            bx, by, bw, bh = (int(v) for v in sel.split(","))
            rb = np.zeros(B.grey.shape, bool)
            rb[int(by * B.k):int((by + bh) * B.k), int(bx * B.k):int((bx + bw) * B.k)] = True
            sheet = max((m & rb for m in sheets(B, 0.002)), key=np.sum)
        else:
            sheet = sheets(B)[0]
        rec.update(back_of(B, sheet, paper, page, rec["box"]))
    else:
        rec["back"] = blank_patch(page)
    return rec


def paper_colour_img(img, mask):
    class P: pass
    p = P(); p.img = img
    return paper_colour(p, mask)


def side_from(F, M, page):
    """The page as seen in photograph F: the same leaf box, moved by the inverse of M."""
    Minv = cv2.invertAffineTransform(M)
    other = object.__new__(Side)
    other.__dict__.update(page.__dict__)
    other.photo = F
    corners = transform(Minv, np.array([complex(page.box[0], page.box[1]), complex(page.box[2], page.box[3])]))
    other.box = bounds(corners)
    other.origin = corners[0]
    other.mask = cv2.warpAffine(page.mask.astype(np.uint8), Minv, F.grey.shape[::-1], flags=cv2.INTER_NEAREST) > 0
    return other


def back_of(back, sheet, region, page, box):
    """The picture of the slip's back.

    Seen from behind, the slip is mirrored left to right. The sheet's outline in the photograph of the back,
    mirrored, is compared with the slip's outline on the page, as it is and turned half round, and the
    better fit is kept: some slips were photographed upside down. A small tilt is not levelled."""
    ys, xs = np.nonzero(sheet)
    crop = sheet[ys.min():ys.max() + 1, xs.min():xs.max() + 1][:, ::-1]
    ry, rx = np.nonzero(region)
    target = region[ry.min():ry.max() + 1, rx.min():rx.max() + 1]
    fit = cv2.resize(crop.astype(np.uint8), target.shape[::-1], interpolation=cv2.INTER_NEAREST) > 0
    iou = lambda a: (a & target).sum() / max(1, (a | target).sum())
    straight, turned = iou(fit), iou(fit[::-1, ::-1])
    turn = 180 if turned > straight + 0.02 else 0
    x0, y0, x1, y1 = xs.min(), ys.min(), xs.max() + 1, ys.max() + 1
    return {"back": back.address((x0, y0, x1, y1), turn), "backTurn": turn, "backFit": round(float(max(straight, turned)), 2)}


def blank_patch(page):
    """A piece of empty paper from the page, for a slip whose back was not photographed."""
    g = page.photo.grey.astype(float)
    x0, y0, x1, y1 = (int(v) for v in page.box)
    size = int(page.pxmm * 25)
    best, where = None, None
    for y in range(max(0, y0) + size // 4, min(g.shape[0], y1) - size, size // 2):
        for x in range(max(0, x0) + size // 4, min(g.shape[1], x1) - size, size // 2):
            p = g[y:y + size, x:x + size]
            v = p.std() - p.mean() * 0.05
            if best is None or v < best:
                best, where = v, (x, y)
    x, y = where
    return page.photo.address((x, y, x + size, y + size), width=400)


def check_picture(path, F, L, M, region, ring, back, rec):
    path.parent.mkdir(parents=True, exist_ok=True)
    a = L.img.copy()
    cv2.polylines(a, [np.int32(np.c_[ring.real, ring.imag])], True, (255, 80, 0), 3)
    b = F.img.copy()
    r2 = transform(cv2.invertAffineTransform(M), ring)
    cv2.polylines(b, [np.int32(np.c_[r2.real, r2.imag])], True, (0, 0, 255), 3)
    h = 700
    tiles = [cv2.resize(im, (int(im.shape[1] * h / im.shape[0]), h)) for im in (a, b) + ((back.img,) if back else ())]
    sheet = np.hstack([np.pad(t, ((0, 0), (0, 8), (0, 0)), constant_values=255) for t in tiles])
    cv2.putText(sheet, f"{rec['n']}  swapped={rec['swapped']}  {rec['size']} mm  turn={rec.get('backTurn')}", (10, 30), cv2.FONT_HERSHEY_SIMPLEX, 0.8, (0, 0, 255), 2)
    cv2.imwrite(str(path), sheet, [cv2.IMWRITE_JPEG_QUALITY, 80])


def write(entry, pieces, placed, notes):
    if not any(p["kind"] == "leaf" for p in pieces):
        notes.append("no leaf could be built; nothing written")
        return
    leaves = sum(p["kind"] == "leaf" for p in pieces)
    da_leaves = f"{leaves} {'blad' if leaves == 1 else 'blade'}"
    en_leaves = f"{leaves} {'leaf' if leaves == 1 else 'leaves'}"
    da_slips = f"{placed} {'overklæbning' if placed == 1 else 'overklæbninger'}"
    en_slips = f"{placed} pasted {'slip' if placed == 1 else 'slips'}"
    summary = entry.get("summary") or T(f"{da_leaves.capitalize()} med {da_slips}.", f"{en_leaves.capitalize()} with {en_slips}.")
    first = next((p for p in pieces if p["kind"] == "pasted"), None)
    stages = []
    if first:
        place = T(first["label"]["da"].split(" på ")[-1].replace(" ", " "), first["label"]["en"].split(" on ")[-1])
        place = T(f"Blad {place['da']}", f"Leaf {place['en']}")
        stages = [
            {"title": T("Under overklæbningen", "Beneath the slip"), "place": place,
             "text": T("Teksten, som Andersen dækkede til.", "The text that Andersen covered."), "show": {"piece": first["id"], "lifted": True}},
            {"title": T("Skrevet om på lappen", "Rewritten on the slip"), "place": place,
             "text": T("Den nye tekst, klæbet hen over den gamle.", "The new text, pasted over the old."), "show": {"piece": first["id"], "lifted": False, "marked": True}}]
    sized = "size" in entry or "leaves" in entry
    method = [
        T("Modellen er lavet maskinelt ud fra transskriptionens sideskift og fotografierne. Hver lap er fundet ved at sammenligne fotografiet med lappen på plads med fotografiet af siden under den; lappens omrids er kanten af det område, hvor de to fotografier er forskellige.",
          "The model was made by machine from the transcription's page breaks and the photographs. Each slip was found by comparing the photograph with the slip in place with the photograph of the page beneath it; the slip's outline is the edge of the area where the two differ."),
        T("Bladenes mål er efter manuskriptbeskrivelsen." if sized else "Bladenes mål er beregnet ud fra fotografierne med en fælles målestok for bibliotekets optagelser (ca. 39 pixel pr. mm); de er ikke målt på papiret.",
          "The size of the leaves follows the manuscript description." if sized else "The size of the leaves is calculated from the photographs with one scale for all of the library's scans (about 39 pixels per mm); it was not measured on the paper."),
        T("Lapperne drejer i modellen om ryggen sammen med bladet. I virkeligheden sidder de fleste i en fals eller var fæstnet med lim eller lak.",
          "In the model the slips turn at the spine with their leaf. In reality most hang on a guard or were fixed with glue or wax.")]
    about = {"work": entry["work"], "paragraphs": entry.get("paragraphs", []), "stages": stages,
             "notes": entry.get("notes", []) + method,
             "credit": T("Faksimiler: Det Kgl. Bibliotek, hentet fra billedserveren img.andersen.sdu.dk. Ikke gennemset af en redaktør.",
                         "Facsimiles: Royal Danish Library, fetched from the image server img.andersen.sdu.dk. Not reviewed by an editor.")}
    if entry.get("credit"):
        about["credit"] = entry["credit"]
    data = {"format": 1, "id": entry["id"], "title": entry["title"], "name": entry["name"], "summary": summary,
            "shelfmark": entry["shelfmark"], "units": "mm", "thickness": {"value": 0.1, "status": "assumed"},
            "about": about, "pieces": pieces}
    folder = OUT / entry["id"]
    folder.mkdir(parents=True, exist_ok=True)
    (folder / "manuscript.json").write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"  {leaves} leaves, {placed} slips -> {folder / 'manuscript.json'}")


if __name__ == "__main__":
    main()
