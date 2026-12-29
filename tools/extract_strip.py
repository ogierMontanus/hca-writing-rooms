"""Outline and web images of the strip that was the first section pasted over leaf 1 recto.

Reads the library's photographs; never writes to them.

    python tools/extract_strip.py --photos <folder with 99123644666905763_0068.jpg and _0069.jpg> --debug <scratch folder>

Photo 0069 shows the side with the early opening of the tale: the front of the strip on leaf 1.
Photo 0068 shows leaf 14 recto (msDesc: "bl. 13r [kaldet 14]"), where the strip now lies with its other side up:
its back on leaf 1. The strip turns over about its short edge, so both sides are upright: no rotation by 180 degrees.
"""
import argparse, json, re
from pathlib import Path

import cv2
import numpy as np
from PIL import Image

from extract_pieces import OUT, PX, simplify, spans
from scipy.ndimage import distance_transform_edt

Image.MAX_IMAGE_PIXELS = None
WIDTH, TALLEST = 214.5, 42.0        # msDesc: 214-215 x 38-42 mm
GAP_TO_A, X0 = 1.0, 3.0             # assumed place: as high as section A covers it, just inside its left edge
# The same points on both photos, in full-size pixels: two corners, three points of the mended hole, the tear, the lower edge
SAME = [((98, 88), (8444, 9600)), ((62, 1744), (8469, 11269)), ((4278, 532), (4265, 9987)), ((4440, 530), (4100, 9985)),
        ((4540, 885), (4000, 10335)), ((7950, 70), (594, 9487)), ((8000, 1587), (542, 10969))]
GUARD = 8300                        # right of this, photo 0069 shows the guard and not the strip
PINS = [(6350, 6700)]               # wooden pin across the lower edge


def edges(img):
    """Upper and lower edge of the strip, read in every 20th column against the dark table."""
    g = cv2.GaussianBlur(cv2.cvtColor(img, cv2.COLOR_BGR2GRAY), (9, 9), 0) > 105
    top, low = [], []
    for x in range(120, GUARD, 20):
        y = np.flatnonzero(g[:, x])
        top.append((x, y[0]))
        if not any(a < x < b for a, b in PINS): low.append((x, y[-1]))
    left = [(np.flatnonzero(g[y])[0], y) for y in range(130, 1720, 40)]
    return np.float32(top), np.float32(low), np.float32(left)


def smooth(p):
    """Running median: takes out fibres and specks along the edge."""
    q = p.copy()
    for i in range(len(p)): q[i, 1] = np.median(p[max(0, i - 3):i + 4, 1])
    return q


def main():
    ap = argparse.ArgumentParser(); ap.add_argument("--photos", required=True); ap.add_argument("--debug")
    a = ap.parse_args(); target = OUT / "manuscript.json"; doc = json.loads(target.read_text(encoding="utf-8"))
    read = lambda n: np.asarray(Image.open(Path(a.photos) / f"99123644666905763_{n:04d}.jpg").convert("RGB"))[:, :, ::-1].copy()
    front, page = read(69), read(68)
    top, low, left = edges(front); top, low = smooth(top), smooth(low)
    k = TALLEST / (low[0, 1] - top[0, 1])                                       # mm per pixel
    over = next(p for p in doc["pieces"] if p["id"] == "A")["outline"]
    y0 = max(y for x, y in over if y < 40 and 5 < x < X0 + WIDTH) + GAP_TO_A
    x_left = float(np.median(left[:, 0])); T = np.array([[k, 0, X0 - k * x_left], [0, k, y0 - k * float(top[:, 1].min())], [0, 0, 1]])
    mm = lambda p: np.float64(p) @ T[:2, :2].T + T[:2, 2]
    end = X0 + WIDTH; t, l = mm(top), mm(low)
    # The last millimetres lie under the guard: the edges are carried on straight
    outline = np.vstack([t, [end, t[-1, 1]], [end, l[-1, 1]], l[::-1], mm(left)[::-1]])
    box = [round(X0 - 1.5, 1), round(y0 - 1, 1), round(end + 1, 1), round(float(outline[:, 1].max()) + 1, 1)]

    # Back: photo 0068 laid on photo 0069 by the points seen on both, mirrored
    src, dst = np.float32([q for _, q in SAME]), np.float32([p for p, _ in SAME]); w = front.shape[1]
    flipped = dst * [-1, 1] + [w, 0]
    M = np.linalg.lstsq(np.c_[src, np.ones(len(src))], flipped, rcond=None)[0].T
    off = np.linalg.norm(src @ M[:, :2].T + M[:, 2] - flipped, axis=1) * k
    back_T = T @ np.array([[-1, 0, w], [0, 1, 0], [0, 0, 1.0]]) @ np.vstack([M, [0, 0, 1]])   # photo 0068 px -> mm on the recto

    size = (round((box[2] - box[0]) * PX), round((box[3] - box[1]) * PX)); to_px = np.array([[PX, 0, -box[0] * PX], [0, PX, -box[1] * PX], [0, 0, 1.0]])
    inside = np.zeros(size[::-1], np.uint8); cv2.fillPoly(inside, [np.int32((outline - box[:2]) * PX)], 1)
    inside = cv2.erode(inside, np.ones((9, 9), np.uint8)) > 0

    def picture(img, m, name, x0, x1):
        """Straightened picture. Paper that the photo does not show between x0 and x1 gets the colour of the nearest paper."""
        big = cv2.warpPerspective(cv2.GaussianBlur(img, (0, 0), 1.5), to_px @ m, size, flags=cv2.INTER_AREA)
        shown = np.zeros(img.shape[:2], np.uint8); shown[:, x0:x1] = 255
        ok = inside & (cv2.warpPerspective(shown, to_px @ m, size) > 250)
        blank = cv2.GaussianBlur(cv2.morphologyEx(big, cv2.MORPH_CLOSE, np.ones((31, 31), np.uint8)), (0, 0), 6)     # without ink
        iy, ix = distance_transform_edt(~ok, return_distances=False, return_indices=True)
        out = np.where(ok[..., None], big, blank[iy, ix])
        cv2.imwrite(str(OUT / name), out[:, ::-1] if name == "strip-back.jpg" else out, [cv2.IMWRITE_JPEG_QUALITY, 86])
    picture(front, T, "strip-front.jpg", 0, GUARD)
    picture(page, back_T, "strip-back.jpg", 60, page.shape[1])

    # Leaf 14 recto as it is today, with the strip marked
    inv = np.linalg.inv(back_T); q = np.c_[outline, np.ones(len(outline))] @ inv.T; q = q[:, :2] / q[:, 2:]
    small = cv2.resize(page, None, fx=.125, fy=.125, interpolation=cv2.INTER_AREA)
    cv2.polylines(small, [np.int32(q * .125 * 8)], True, (0, 120, 226), 7, cv2.LINE_AA, 3)
    cv2.imwrite(str(OUT / "leaf14-recto.jpg"), small, [cv2.IMWRITE_JPEG_QUALITY, 82])

    for piece in doc["pieces"]:
        if piece["id"] == "strip":
            piece.update(outline=simplify(outline), box=box)
            piece["front"].update(image="strip-front.jpg", photo=69); piece["back"].update(image="strip-back.jpg", photo=68)
    text = json.dumps(doc, indent=1, ensure_ascii=False)
    text = re.sub(r"\[\s+(-?[\d.]+(?:,\s+-?[\d.]+)*)\s+\]", lambda m: "[" + re.sub(r"\s+", " ", m[1]) + "]", text)
    target.write_text(text + "\n", encoding="utf-8", newline="\n")
    print(json.dumps(dict(px_per_mm=round(1 / k, 2), hidden_under_guard_mm=round(float(end - t[-1, 0]), 1), y0=round(y0, 1), box=box,
        size=dict(width=spans(outline, 0), height=spans(outline, 1)), sides_agree_within_mm=np.round(off, 2).tolist()), default=float))
    if a.debug:
        cv2.imwrite(f"{a.debug}/strip_on_0068.jpg", cv2.resize(small[1130:], None, fx=1.5, fy=1.5))


if __name__ == "__main__":
    main()
