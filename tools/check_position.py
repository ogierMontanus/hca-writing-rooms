"""Measure the finished model against the library's photographs.

First run `npx playwright test position`, which writes four views from straight above, then

    python tools/check_position.py --photos <folder with 99123644666905763_0001.jpg ...> [--overlay <folder>]

Each view is laid over the photograph by means of the LEAF alone (shift, rotation and one common scale). Whatever
displacement is then left inside the pasted section is an error in the model's position. The red chalk lines on
the leaf, which mark where the sections belong, give a second check that does not depend on the photographs
of the sections in place.
"""
import argparse, json
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

import cv2
import numpy as np

ROOT = Path(__file__).resolve().parent.parent
VIEWS = ROOT / "test-results" / "position"
PX = 5
STATES = {"A-down": (1, "A"), "A-lifted": (3, None), "B-down": (4, "B"), "B-lifted": (6, None)}
stat = lambda v: f"median {np.median(v):.2f}, 95 % {np.percentile(v, 95):.2f} mm (n={len(v)})"


def photo(folder, n):
    f = np.fromfile(Path(folder) / f"99123644666905763_{n:04d}.jpg", np.uint8)      # imread fails on some paths
    img = cv2.imdecode(f, cv2.IMREAD_REDUCED_COLOR_4)
    return cv2.resize(img, None, fx=.5, fy=.5, interpolation=cv2.INTER_AREA)


def matches(view, pic):
    sift = cv2.SIFT_create(12000, contrastThreshold=.02)
    g = [cv2.cvtColor(i, cv2.COLOR_BGR2GRAY) for i in (view, pic)]
    (k1, d1), (k2, d2) = (sift.detectAndCompute(i, None) for i in g)
    pairs = cv2.BFMatcher().knnMatch(d1, d2, k=2)
    good = [a for a, b in pairs if a.distance < .72 * b.distance]
    a = np.float32([k1[m.queryIdx].pt for m in good]); b = np.float32([k2[m.trainIdx].pt for m in good])
    # Wide net: only throws out false matches; a section several mm out of place would still be let through
    _, ok = cv2.estimateAffinePartial2D(a, b, ransacReprojThreshold=10 * PX, maxIters=20000)
    ok = ok.ravel() == 1
    return a[ok], b[ok]


def similarity(a, b, tol):
    m, ok = cv2.estimateAffinePartial2D(a, b, ransacReprojThreshold=tol, maxIters=20000, confidence=.9999)
    return m, ok.ravel() == 1


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--photos", required=True); ap.add_argument("--overlay")
    args = ap.parse_args()
    info = json.loads((VIEWS / "views.json").read_text())
    doc = json.loads((ROOT / "public/manuscripts/iisjomfruen/manuscript.json").read_text(encoding="utf-8"))
    outline = {p["id"]: np.array(p["outline"]) for p in doc["pieces"]}

    def in_view(name, pts):
        x0, y0, *_ = info[name]["box"]
        x = pts[:, 0] if name[0] == "A" else 2 * info["hinge"] - pts[:, 0]
        return np.stack([(x - x0) * PX, (pts[:, 1] - y0) * PX], 1).astype(np.float32)

    def run(name):
        n, piece = STATES[name]
        view, pic = cv2.imread(str(VIEWS / f"{name}.png")), photo(args.photos, n)
        a, b = matches(view, pic)
        leaf = in_view(name, outline["leaf1"])
        within = lambda poly, d: np.array([cv2.pointPolygonTest(poly.reshape(-1, 1, 2), tuple(map(float, p)), True) > d for p in a])
        on_piece = within(in_view(name, outline[piece]), 0) if piece else np.zeros(len(a), bool)
        on_leaf = within(leaf, 0) & ~on_piece
        m, used = similarity(a[on_leaf], b[on_leaf], 2 * PX)
        scale = np.hypot(m[0, 0], m[1, 0])
        off = (cv2.transform(a[None], m)[0] - b) / (scale * PX)
        err = np.linalg.norm(off, axis=1)
        lines = [f"{name} against photo {n:04d}", f"  leaf:    {stat(err[on_leaf][used])}; {used.sum()} of {on_leaf.sum()} matches used"]
        if piece:
            _, fine = similarity(a[on_piece], b[on_piece], 2 * PX)
            e, o = err[on_piece][fine], off[on_piece][fine]
            lines.append(f"  section: {stat(e)}, max {e.max():.2f}; mean shift x {o[:, 0].mean():+.2f}, y {o[:, 1].mean():+.2f} mm")
        # The photographs of the two sides differ by up to 3 mm in perspective, and the model follows the recto. So the
        # verso is also compared with the perspective taken out, again by means of the leaf alone.
        h, ok = cv2.findHomography(a[on_leaf], b[on_leaf], cv2.RANSAC, PX)
        off = (cv2.perspectiveTransform(a[None], h)[0] - b) / (scale * PX)
        err = np.linalg.norm(off, axis=1)
        text = f"  perspective taken out: leaf {stat(err[on_leaf][ok.ravel() == 1])}"
        if piece: text += f"; section {stat(err[on_piece][fine])}"
        lines.append(text)
        if args.overlay:
            out = pic.copy()
            for key, col in (("leaf1", (0, 200, 0)), (piece, (255, 0, 255))):
                if key: cv2.polylines(out, [np.int32(cv2.transform(in_view(name, outline[key])[None], m)[0])], True, col, 1, cv2.LINE_AA)
            cv2.imencode(".png", out)[1].tofile(str(Path(args.overlay) / f"{name}.png"))
        return lines

    def chalk(name, piece):
        """Distance from the section's edges to the chalk lines on the uncovered leaf."""
        view = cv2.imread(str(VIEWS / f"{name}-lifted.png")).astype(int)
        red = (view[..., 2] - view[..., 1] > 45) & (view[..., 2] - view[..., 0] > 45)
        poly, x0, y0 = in_view(f"{name}-lifted", outline[piece]), *info[f"{name}-lifted"]["box"][:2]
        mask = cv2.fillPoly(np.zeros(red.shape, np.uint8), [np.int32(poly)], 1)
        lines = []
        for edge in ("top", "bottom") if piece == "A" else ("top",):
            d = []
            for x in range(red.shape[1]):
                col = np.flatnonzero(mask[:, x])
                if len(col) < 60 * PX: continue
                y = col[0] if edge == "top" else col[-1]
                near = np.flatnonzero(red[max(0, y - 8 * PX): y + 8 * PX, x])
                if len(near): d.append((near.mean() + max(0, y - 8 * PX) - y) / PX)
            lines.append(f"  {piece}, {edge} edge: chalk line {np.median(d):+.2f} mm (5-95 %: {np.percentile(d, 5):+.2f} to {np.percentile(d, 95):+.2f}; "
                         f"found over {len(d) / PX:.0f} mm)" if len(d) > 20 else f"  {piece}, {edge} edge: no chalk line found")
        return lines

    with ThreadPoolExecutor(2) as pool:
        for lines in pool.map(run, STATES): print("\n".join(lines))
    print("Chalk lines on the leaf (+ = below the section's edge)")
    print("\n".join(chalk("A", "A") + chalk("B", "B")))


if __name__ == "__main__":
    main()
