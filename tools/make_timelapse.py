"""Write the data of a writing timelapse: the ink of a facsimile, split into words and corrections, with
the order in which a pen would have drawn each pixel.

    python tools/make_timelapse.py tools/timelapse/keiserens-nye-klaeder.json --cache <scratch folder>

The spec (see its "notes") says where the lines and words are on the facsimile and which corrections the
TEI records. This script does the rest:

1. Ink: the page minus a smooth estimate of the paper (a wide maximum filter, blurred).
2. Lines: every stroke goes to the nearest line core along the ink itself (a watershed from the x-height
   bands), so an ascender that touches the line above stays with its own word.
3. Words: by the x positions in the spec. Corrections: by their boxes.
4. Pen order: each word is thinned to a one-pixel skeleton and walked from its leftmost end, keeping the
   direction where the stroke branches. Every pixel of ink gets the position of the nearest skeleton pixel.

Output, in public/timelapse/<id>/:
  ink.png        one pixel per pixel of the region: R = segment (255 none, 254 written before the
                 passage), G = pen position, high 8 bits, B = low 4 bits << 4 | ink strength 0-15.
                 Fully opaque, so the browser keeps the numbers exact.
  timeline.json  segments (words, strokes, additions) with their text, length and TEI, plus the events.

The facsimile itself stays on the image server; the page fetches it. Needs numpy, scipy, scikit-image, Pillow.
"""
import argparse, json, math, urllib.request
from pathlib import Path

import numpy as np
from PIL import Image
from scipy import ndimage as ndi
from skimage.morphology import skeletonize
from skimage.segmentation import watershed

ROOT = Path(__file__).resolve().parent.parent
INK = 55            # ink is this much darker than the paper (0-255 grey)
SOFT = (32, 90)     # ink strength ramps from 0 to 1 between these
CORE = 6            # half height of the x-height band that seeds a line
DOT = 14            # a skeleton piece shorter than this is a dot or a tick: drawn after its word
JUMP = 4.0          # pen position added for lifting the pen to another stroke
NONE, BEFORE = 255, 254


def fetch(spec, cache: Path) -> np.ndarray:
    cache.mkdir(parents=True, exist_ok=True)
    f = cache / (spec["facs"] + ".jpg")
    if not f.exists():
        url = f'{spec["iiif"]}{spec["facs"]}/full/full/0/default.jpg'
        urllib.request.urlretrieve(url, f)
    im = np.asarray(Image.open(f).convert("RGB")).astype(float)
    if list(im.shape[1::-1]) != spec["imageSize"]:
        raise SystemExit(f"{f}: size {im.shape[1::-1]}, the spec says {spec['imageSize']}")
    return im


def walk(seg: np.ndarray):
    """Skeleton of one segment, walked like a pen. Returns (skeleton pixel ys, xs, positions, length)."""
    sk = skeletonize(seg)
    ys, xs = np.nonzero(sk)
    if not len(ys):
        ys, xs = np.nonzero(seg)
        if not len(ys):
            return ys, xs, np.zeros(0), 0.0
        return ys, xs, (xs - xs.min()).astype(float), float(xs.max() - xs.min() + 1)
    index = {(y, x): i for i, (y, x) in enumerate(zip(ys, xs))}
    nb = [[index[(y + dy, x + dx)] for dy in (-1, 0, 1) for dx in (-1, 0, 1)
           if (dy or dx) and (y + dy, x + dx) in index] for y, x in zip(ys, xs)]
    lab, n = ndi.label(sk, structure=np.ones((3, 3)))
    comp = lab[ys, xs]
    pieces = []
    for c in range(1, n + 1):
        members = np.nonzero(comp == c)[0]
        ends = [i for i in members if len(nb[i]) == 1]
        cand = ends or list(members)
        start = min(cand, key=lambda i: (xs[i], ys[i]))
        pieces.append((len(members) < DOT, xs[members].min(), start))
    pieces.sort(key=lambda p: (p[0], p[1]))
    pos = np.full(len(ys), -1.0)
    t = 0.0
    for _, _, start in pieces:
        if t: t += JUMP
        pos[start] = t
        path = [start]
        prev = {start: None}
        while path:
            cur = path[-1]
            free = [j for j in nb[cur] if pos[j] < 0]
            if not free:
                path.pop()
                if path and any(pos[j] < 0 for j in nb[path[-1]]):
                    t += JUMP
                continue
            p = prev[cur]
            if p is None:
                nxt = min(free, key=lambda j: (xs[j], ys[j]))
            else:
                dy0, dx0 = ys[cur] - ys[p], xs[cur] - xs[p]
                nxt = max(free, key=lambda j: ((ys[j] - ys[cur]) * dy0 + (xs[j] - xs[cur]) * dx0)
                          / math.hypot(ys[j] - ys[cur], xs[j] - xs[cur]))
            t += math.hypot(ys[nxt] - ys[cur], xs[nxt] - xs[cur])
            pos[nxt] = t
            prev[nxt] = cur
            path.append(nxt)
    return ys, xs, pos, t


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("spec")
    ap.add_argument("--cache", default="/tmp/timelapse-cache")
    ap.add_argument("--debug", help="write a picture of lines and segments here")
    a = ap.parse_args()
    spec = json.loads(Path(a.spec).read_text("utf-8"))
    X0, Y0, W, H = spec["region"]
    im = fetch(spec, Path(a.cache))[Y0:Y0 + H, X0:X0 + W]
    grey = im.mean(2)
    paper = ndi.gaussian_filter(ndi.maximum_filter(grey, size=31), 15)
    dark = paper - grey
    ink = ndi.binary_opening(dark > INK)
    for x0, y0, x1, y1, _ in spec.get("ignore", []):
        dark[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] = 0
        ink[y0 - Y0:y1 - Y0, x0 - X0:x1 - X0] = False
    soft = (dark > SOFT[0]) & ndi.binary_dilation(ink, iterations=2)
    strength = np.clip((dark - SOFT[0]) / (SOFT[1] - SOFT[0]), 0, 1)

    # 2. lines
    lines = spec["lines"]
    xs = np.arange(W)
    centre = np.array([np.interp(xs + X0, spec["lineX"], ln["y"]) - Y0 for ln in lines])
    yy = np.arange(H)[:, None]
    seeds = np.zeros((H, W), np.int32)
    for i in range(len(lines)):
        seeds[(np.abs(yy - centre[i][None, :]) < CORE) & ink] = i + 1
    bx0, by0, bx1, by1 = spec["before"]["box"]
    seeds[by0 - Y0:by1 - Y0, bx0 - X0:bx1 - X0][ink[by0 - Y0:by1 - Y0, bx0 - X0:bx1 - X0]] = BEFORE
    line = watershed(np.zeros((H, W)), seeds, mask=ink, connectivity=2)
    # strokes that touch no line core: dots, ticks, commas. To the line they sit on or just above.
    lab, n = ndi.label(ink & (line == 0), structure=np.ones((3, 3)))
    for i, sl in enumerate(ndi.find_objects(lab)):
        m = lab[sl] == i + 1
        if m.sum() < 25: continue
        py, px = np.nonzero(m)
        y, x = py.mean() + sl[0].start, int(px.mean() + sl[1].start)
        tall = m.shape[0] >= 14
        below = [k for k in range(len(lines)) if -38 <= centre[k][x] - y <= -5]
        if tall and below:      # a comma or the foot of a semicolon hangs below its own line
            line[sl][m] = below[0] + 1
            continue
        cand = [k for k in range(len(lines)) if -15 <= centre[k][x] - y <= 50]
        if cand:
            line[sl][m] = min(cand, key=lambda k: abs(centre[k][x] - y - 15)) + 1

    # 3. segments: words in reading order, then the boxes
    seg = np.full((H, W), NONE, np.int32)
    seg[line == BEFORE] = BEFORE
    segments, where = [], {}
    for li, ln in enumerate(lines):
        left = 0
        for ti, tok in enumerate(ln["tokens"]):
            right = W if tok[1] is None else tok[1] - X0
            sid = len(segments)
            segments.append({"kind": "word", "text": tok[0], "line": li, "token": ti,
                             "join": len(tok) > 2 and tok[2] == "+",
                             **({"paragraph": True} if ti == 0 and ln.get("paragraph") else {})})
            where[(li, ti)] = sid
            m = (line == li + 1)
            m[:, :max(left, 0)] = False
            m[:, right:] = False
            seg[m] = sid
            left = right
    def take(box, sid):
        if len(box) == 5:   # a stroke: from x0, y0 to x1, y1, this wide
            ax, ay, bx, by, width = box
            gy, gx = np.mgrid[0:H, 0:W]
            gx, gy = gx + X0, gy + Y0
            vx, vy = bx - ax, by - ay
            u = np.clip(((gx - ax) * vx + (gy - ay) * vy) / (vx * vx + vy * vy), 0, 1)
            near = np.hypot(gx - ax - u * vx, gy - ay - u * vy) <= width / 2
            seg[near & ink & (seg != BEFORE)] = sid
            return
        x0, y0, x1, y1 = box
        win = (slice(max(y0 - Y0, 0), max(y1 - Y0, 0)), slice(max(x0 - X0, 0), max(x1 - X0, 0)))
        sub = seg[win]
        sub[ink[win] & (sub != BEFORE)] = sid

    word_of = {s["text"]: i for i, s in enumerate(segments)}
    for b in spec.get("boxes", []):
        sid = len(segments)
        segments.append({"kind": "figure", "text": b["text"], "after": word_of[b["after"]], "why": b["why"]})
        take(b["box"], sid)
    events = []
    for e in spec["events"]:
        target = where[tuple(e["on"])]
        ev = {k: v for k, v in e.items() if k not in ("box", "on")}
        ev["target"] = target
        if "box" in e:
            sid = len(segments)
            segments.append({"kind": e["kind"], "text": e.get("result", e["label"]), "event": e["id"]})
            take(e["box"], sid)
            ev["segment"] = sid
        else:
            ev["segment"] = target
        events.append(ev)
    if len(segments) > 250:
        raise SystemExit("more than 250 segments do not fit in one byte")
    for s in spec["sentences"]:
        segments[where[tuple(s)]]["sentenceEnd"] = True

    # 4. pen order
    dist, (ny, nx) = ndi.distance_transform_edt(seg == NONE, return_indices=True)
    seg_soft = np.where(soft & (dist <= 3), seg[ny, nx], NONE)
    seg_soft[ink] = seg[ink]
    pos = np.zeros((H, W), np.int32)
    for sid, s in enumerate(segments):
        m = seg == sid
        if not m.any():
            s["length"] = 0
            continue
        sl = ndi.find_objects(m.astype(np.int32))[0]
        sl = (slice(max(sl[0].start - 3, 0), sl[0].stop + 3), slice(max(sl[1].start - 3, 0), sl[1].stop + 3))
        sm = m[sl]
        sy, sx, sp, total = walk(sm)
        grid = np.ones(sm.shape, bool)
        grid[sy, sx] = False
        _, (iy, ix) = ndi.distance_transform_edt(grid, return_indices=True)
        lookup = np.full(sm.shape, 0.0)
        lookup[sy, sx] = sp
        here = seg_soft[sl] == sid
        val = lookup[iy, ix]
        pos[sl][here] = np.round(val[here] / max(total, 1) * 4095).astype(np.int32)
        s["length"] = round(float(total), 1)
        ys_, xs_ = np.nonzero(sm)
        s["box"] = [int(xs_.min() + sl[1].start), int(ys_.min() + sl[0].start),
                    int(xs_.max() + sl[1].start), int(ys_.max() + sl[0].start)]

    out = np.zeros((H, W, 3), np.uint8)
    out[..., 0] = np.where(seg_soft == NONE, NONE, seg_soft)
    out[..., 1] = pos >> 4
    q = np.round(strength * 15).astype(np.int32)
    q[ink] = np.maximum(q[ink], 8)
    out[..., 2] = ((pos & 15) << 4) | np.where(seg_soft == NONE, 0, q)
    target = ROOT / "public" / "timelapse" / spec["id"]
    target.mkdir(parents=True, exist_ok=True)
    Image.fromarray(out, "RGB").save(target / "ink.png", optimize=True)
    timeline = {k: spec[k] for k in ("id", "title", "source", "tei", "facs", "iiif", "imageSize", "region")}
    timeline["segments"] = segments
    timeline["events"] = events
    (target / "timeline.json").write_text(json.dumps(timeline, ensure_ascii=False, indent=1) + "\n", "utf-8")
    print(f"{len(segments)} segments, {len(events)} events, {int((seg_soft != NONE).sum())} ink pixels -> {target}")

    if a.debug:
        rng = np.random.default_rng(3)
        colours = rng.integers(40, 220, (256, 3)).astype(np.uint8)
        colours[NONE] = 255
        colours[BEFORE] = 0
        pic = colours[seg_soft]
        Image.fromarray(pic).save(a.debug)
        ramp = np.stack([pos / 4095 * 255, 40 + 0 * pos, 255 - pos / 4095 * 255], -1).astype(np.uint8)
        ramp[seg_soft == NONE] = 255
        Image.fromarray(ramp).save(a.debug.replace(".png", "-order.png"))


if __name__ == "__main__":
    main()
