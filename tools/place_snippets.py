"""Place pasted slips on the canvas of their leaf, using pb/@select (see docs/pb-select-placement.md).

    python tools/place_snippets.py <TEI file> ... --cache <scratch folder> [--out <folder>]

pb/@select is "x,y,width,height" in pixels of the image named by pb/@facs. A slip photographed
while lying on its leaf has the same position on the leaf as in that photograph, apart from the
small difference in framing between the two photographs. That difference is measured from the
parts of the leaf that both show. With --out, an IIIF Presentation 3 manifest and a preview of
every placement are written there. Needs numpy and Pillow, and reads img.andersen.sdu.dk.
"""
import argparse, copy, json, re, urllib.error, urllib.request
import xml.etree.ElementTree as ET
from pathlib import Path

import numpy as np
from PIL import Image, ImageDraw

IIIF = "https://img.andersen.sdu.dk/iiif/2"
WIDTH = 2000                       # preview width in pixels used for matching
PATCH, REACH, STEP = 80, 160, 140  # patch side, search distance, grid step (preview pixels)
TOLERANCE = 6.0                    # a match agrees with the transform within this (preview pixels)
SLIP = re.compile(r"overkl|\blap\b|seddel")
BACK = re.compile(r"bagsid")
LEAF = re.compile(r"^(\d+a?) (recto|verso)(, fragment.*)?$")


class Photo:
    def __init__(self, facs, cache):
        self.facs, self.url = facs, f"{IIIF}/{facs}"
        name, meta = cache / f"{facs}.jpg", cache / f"{facs}.json"
        if not meta.exists():
            urllib.request.urlretrieve(f"{self.url}/info.json", meta)
        if not name.exists():
            urllib.request.urlretrieve(f"{self.url}/full/{WIDTH},/0/default.jpg", name)
        info = json.loads(meta.read_text())
        self.width, self.height = info["width"], info["height"]
        self.image = Image.open(name).convert("RGB")
        self.grey = np.asarray(self.image.convert("L"), float)
        self.scale = self.grey.shape[1] / self.width       # preview pixels per original pixel

    def at(self, scale):
        """This photograph, shrunk to the given preview pixels per original pixel if it is larger."""
        if self.scale <= scale * 1.02:
            return self
        small = copy.copy(self)
        small.image = self.image.resize((round(self.width * scale), round(self.height * scale)), Image.Resampling.LANCZOS)
        small.grey, small.scale = np.asarray(small.image.convert("L"), float), scale
        return small


def correlate(patch, area):
    """Normalised cross-correlation of the patch at every position inside the area."""
    h, w = patch.shape
    p = patch - patch.mean()
    shape = area.shape
    num = np.fft.irfft2(np.fft.rfft2(area) * np.conj(np.fft.rfft2(p, shape)), shape)
    num = num[: shape[0] - h + 1, : shape[1] - w + 1]

    def window(a):
        s = np.pad(a, ((1, 0), (1, 0))).cumsum(0).cumsum(1)
        return s[h:, w:] - s[:-h, w:] - s[h:, :-w] + s[:-h, :-w]

    var = window(area * area) - window(area) ** 2 / (h * w)
    return num / np.sqrt(np.maximum(var, 1e-6) * (p * p).sum())


def register(slip, leaf, box):
    """Similarity transform slip photo -> leaf photo, from patches outside the slip (box in preview pixels)."""
    x0, y0, x1, y1 = box
    a, b, src, dst = slip.grey, leaf.grey, [], []
    for y in range(20, a.shape[0] - PATCH - 20, STEP):
        for x in range(20, a.shape[1] - PATCH - 20, STEP):
            if x + PATCH > x0 and x < x1 and y + PATCH > y0 and y < y1:
                continue
            patch = a[y:y + PATCH, x:x + PATCH]
            if patch.std() < 18:                           # blank paper or background
                continue
            top, left = max(0, y - REACH), max(0, x - REACH)
            area = b[top:y + PATCH + REACH, left:x + PATCH + REACH]
            if min(area.shape) < PATCH:
                continue
            score = correlate(patch, area)
            j, i = np.unravel_index(int(np.argmax(score)), score.shape)
            if score[j, i] > 0.5:
                src.append(complex(x + PATCH / 2, y + PATCH / 2))
                dst.append(complex(left + i + PATCH / 2, top + j + PATCH / 2))
    if len(src) < 2:
        return None
    src, dst = np.array(src), np.array(dst)
    rng, best = np.random.default_rng(1), np.zeros(len(src), bool)
    for _ in range(3000):                                  # RANSAC: dst = m * src + t
        i, j = rng.choice(len(src), 2, replace=False)
        m = (dst[i] - dst[j]) / (src[i] - src[j])
        if not 0.95 < abs(m) < 1.05 or abs(np.angle(m)) > 0.05:
            continue
        good = np.abs(m * src + dst[i] - m * src[i] - dst) < TOLERANCE
        if good.sum() > best.sum():
            best = good
    if best.sum() < 8 or best.sum() < len(src) / 2:          # chance agreement on the wrong leaf
        return None
    A = np.stack([src[best], np.ones(best.sum())], axis=1)
    m, t = np.linalg.lstsq(A, dst[best], rcond=None)[0]
    res = np.abs(m * src[best] + t - dst[best])
    return {"m": m, "t": t, "inliers": int(best.sum()), "tried": len(src),
            "rms": float(np.sqrt((res ** 2).mean()) / slip.scale)}


def read_tei(path):
    """Leaf pages and rectangles on slips, in document order. Commented-out pb are ignored.

    A leaf is {photograph: [(n, page)]}. page is None for a whole photograph, or the leaf's own select
    when the photograph shows two pages; a slip is then placed on that page."""
    leaves, slips = {}, []
    for pb in ET.parse(path).iter("{http://www.tei-c.org/ns/1.0}pb"):
        n, facs, select = pb.get("n", ""), pb.get("facs", ""), pb.get("select")
        if not facs:
            continue
        rect = [int(v) for v in select.split(",")] if select else None
        if LEAF.match(n):
            pages = leaves.setdefault(facs, [])
            if all(page != rect for _, page in pages):
                pages.append((n, rect))
        elif rect and SLIP.search(n):
            slips.append({"n": n, "facs": facs, "select": rect})
    return leaves, slips


def place(slip, leaves, cache):
    """Register one slip photograph against every leaf photograph and keep the best."""
    photo = Photo(slip["facs"], cache)
    x, y, w, h = slip["select"]
    found = []
    for facs, pages in leaves.items():
        if facs == slip["facs"]:
            continue
        try:
            leaf = Photo(facs, cache)
        except urllib.error.HTTPError:
            continue
        scale = min(photo.scale, leaf.scale)               # compare at one scale: one photograph may be a crop
        near, leaf = photo.at(scale), leaf.at(scale)
        fit = register(near, leaf, [v * near.scale for v in (x, y, x + w, y + h)])
        if fit:
            found.append((fit["inliers"], facs, pages, leaf, fit, near))
    if not found:
        return photo, None
    _, facs, pages, leaf, fit, photo = max(found, key=lambda f: f[0])
    m, t, s = fit["m"], fit["t"], photo.scale
    corners = [(m * complex(px * s, py * s) + t) / leaf.scale for px, py in ((x, y), (x + w, y), (x + w, y + h), (x, y + h))]
    xs, ys = [c.real for c in corners], [c.imag for c in corners]
    target = [round(min(xs)), round(min(ys)), round(max(xs) - min(xs)), round(max(ys) - min(ys))]
    runner = sorted((f[0] for f in found), reverse=True)[1:2]
    cx, cy = target[0] + target[2] / 2, target[1] + target[3] / 2
    offset = [round(cx - (x + w / 2)), round(cy - (y + h / 2))]
    n, page = min(pages, key=lambda p: 0 if not p[1] else
                  abs(cx - p[1][0] - p[1][2] / 2) + abs(cy - p[1][1] - p[1][3] / 2))
    if page:                                               # coordinates on the page, not on the spread
        target[0] -= page[0]; target[1] -= page[1]
    return photo, {"leaf": n, "page": page, "leafFacs": facs, "xywh": target, "offset": offset, "inliers": fit["inliers"],
                   "tried": fit["tried"], "rms": round(fit["rms"], 1), "turn": round(float(np.degrees(np.angle(m))), 2), "next": runner[0] if runner else 0,
                   "photo": leaf, "m": m, "t": t}


def preview(photo, slip, hit, path):
    """The leaf photograph with the slip's rectangle warped onto it, beside the slip photograph."""
    x, y, w, h = slip["select"]
    s, leaf = photo.scale, hit["photo"]
    mask = Image.new("L", photo.image.size, 0)
    ImageDraw.Draw(mask).rectangle([x * s, y * s, (x + w) * s - 1, (y + h) * s - 1], fill=255)
    inv, off = 1 / hit["m"], -hit["t"] / hit["m"]          # PIL wants output -> input
    data = (inv.real, -inv.imag, off.real, inv.imag, inv.real, off.imag)
    warp = lambda im: im.transform(leaf.image.size, Image.Transform.AFFINE, data, Image.Resampling.BILINEAR)
    out = leaf.image.copy()
    out.paste(warp(photo.image), (0, 0), warp(mask))
    px, py = hit["page"][:2] if hit["page"] else (0, 0)
    tx, ty, tw, th = (v * leaf.scale for v in np.add(hit["xywh"], (px, py, 0, 0)))
    ImageDraw.Draw(out).rectangle([tx, ty, tx + tw, ty + th], outline=(220, 0, 0), width=5)
    sheet = Image.new("RGB", (out.width * 2 + 40, out.height), "white")
    sheet.paste(leaf.image, (0, 0)); sheet.paste(out, (out.width + 40, 0))
    sheet.thumbnail((1600, 1600))
    sheet.save(path, quality=85)


def clip(region, target, width, height):
    """Keep the target inside the canvas (a media fragment cannot leave it) and trim the region to match."""
    (x, y, w, h), (X, Y, W, H) = region, target
    x0, y0, x1, y1 = max(X, 0), max(Y, 0), min(X + W, width), min(Y + H, height)
    return ([round(x + (x0 - X) * w / W), round(y + (y0 - Y) * h / H), round((x1 - x0) * w / W), round((y1 - y0) * h / H)],
            [x0, y0, x1 - x0, y1 - y0])


def manifest(name, leaves, placed, cache):
    """IIIF Presentation 3: one canvas per leaf page, slips painted onto it in document order."""
    base = f"urn:place-snippets:{name}"
    items = []
    every = [(facs, n, page) for facs, pages in leaves.items() for n, page in pages]
    for k, (facs, n, page) in enumerate(every, 1):
        try:
            leaf = Photo(facs, cache)
        except urllib.error.HTTPError:
            continue
        canvas = f"{base}:canvas:{k}"
        width, height = page[2:] if page else (leaf.width, leaf.height)

        def painting(ident, url, region, width, height, target):
            body = {"id": f"{url}/{region}/full/0/default.jpg", "type": "Image", "format": "image/jpeg", "width": width,
                    "height": height, "service": [{"id": url, "type": "ImageService2", "profile": "level2"}]}
            if region != "full":
                body = {"type": "SpecificResource", "source": body | {"id": f"{url}/full/full/0/default.jpg"},
                        "selector": {"type": "ImageApiSelector", "region": region}}
            return {"id": f"{canvas}:{ident}", "type": "Annotation", "motivation": "painting", "body": body, "target": target}

        ground = ",".join(map(str, page)) if page else "full"
        notes = [painting("leaf", leaf.url, ground, leaf.width, leaf.height, canvas)]
        mine = (p for p in placed if p[2]["leafFacs"] == facs and p[2]["page"] == page)
        for i, (slip, photo, hit) in enumerate(mine, 1):
            region, target = clip(slip["select"], hit["xywh"], width, height)
            a = painting(f"slip{i}", photo.url, ",".join(map(str, region)), photo.width, photo.height,
                         f"{canvas}#xywh={','.join(map(str, target))}")
            a["label"] = {"da": [slip["n"]]}
            notes.append(a)
        items.append({"id": canvas, "type": "Canvas", "label": {"da": [n]}, "width": width, "height": height,
                      "items": [{"id": f"{canvas}:page", "type": "AnnotationPage", "items": notes}]})
    return {"@context": "http://iiif.io/api/presentation/3/context.json", "id": f"{base}:manifest", "type": "Manifest",
            "label": {"da": [name]}, "items": items}


def main():
    args = argparse.ArgumentParser()
    args.add_argument("tei", nargs="+", type=Path)
    args.add_argument("--cache", required=True, type=Path)
    args.add_argument("--out", type=Path)
    args = args.parse_args()
    args.cache.mkdir(parents=True, exist_ok=True)
    for path in args.tei:
        leaves, slips = read_tei(path)
        print(f"\n## {path.stem}: {len(slips)} rectangles on slips, {len(leaves)} leaf photographs")
        placed = []
        for k, slip in enumerate(slips, 1):
            row = f"{slip['n']} | {slip['facs']} | {','.join(map(str, slip['select']))}"
            if BACK.search(slip["n"]):
                print(f"BACK     {row}")
                continue
            try:
                photo, hit = place(slip, leaves, args.cache)
            except urllib.error.HTTPError as e:
                print(f"NO IMAGE {row} | HTTP {e.code}")
                continue
            if not hit:
                print(f"UNPLACED {row}")
                continue
            placed.append((slip, photo, hit))
            print(f"PLACED   {row} -> {hit['leaf']} | {hit['leafFacs']} | {','.join(map(str, hit['xywh']))}"
                  f" | offset {hit['offset'][0]},{hit['offset'][1]} | {hit['inliers']}/{hit['tried']} (next {hit['next']})"
                  f" | rms {hit['rms']} | turn {hit['turn']}")
            if args.out:
                args.out.mkdir(parents=True, exist_ok=True)
                preview(photo, slip, hit, args.out / f"{path.stem}-{k}.jpg")
        if args.out and placed:
            args.out.mkdir(parents=True, exist_ok=True)
            data = manifest(path.stem, leaves, placed, args.cache)
            (args.out / f"{path.stem}.manifest.json").write_text(json.dumps(data, ensure_ascii=False, indent=1), encoding="utf-8")


if __name__ == "__main__":
    main()
