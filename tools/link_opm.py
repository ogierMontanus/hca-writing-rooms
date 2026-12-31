"""Link each side of each piece to its page in the edition on beta.auh.sdu.dk/opm.

    python tools/link_opm.py

Reads the facsimile pages of every edition on the site, page by page, and writes `page` next to `image`
in every `front` and `back` of the manuscript files. A side is matched by the image on the image
server that both use. The pieces of "Iisjomfruen" use photographs kept in this repository, so they
are matched by the edition's own name for the page instead (checked against the pictures).
A side that cannot be matched gets no link, and the script says which.

Run it again after make_kometen.py, make_psychen.py or make_pasted.py, which write the files without links.
Only `page` lines are touched; the rest of each file stays as it is.
"""
import json, re, sys, urllib.parse, urllib.request
from concurrent.futures import ThreadPoolExecutor
from pathlib import Path

OPM = "https://beta.auh.sdu.dk/opm/"
# The facsimile editions are found from the list of works: index.html -> <work>/dossier/001.html
# -> <work>/<source>/facs/001.html. Where two editions show the same image, the first one in
# the work's dossier wins.
# Iisjomfruen: number of the photograph in this repository -> the edition's name for the page.
# The strip is on leaf 13 recto today (14 by Andersen's numbering, see README, "The strip").
BY_LABEL = {
    "iisjomfruen": ("iisjomfruen/iisjomfruen_kladden", {
        3: "1 recto", 1: "1 recto, overklæbning", 2: "1 recto, overklæbning, bagside",
        6: "1 verso", 4: "1 verso, overklæbning", 5: "1 verso, overklæbning, bagside",
        68: "13 recto, indklæbning", 69: "13 recto, indklæbning, bagside",
    }),
}
# Manuscripts made by make_pasted.py whose photographs have other names than in the edition (facsMap in
# tools/pasted_manuscripts.json): matched by the edition's name for the page, which is the TEI's pb/@n.
BY_PASTED_LABEL = {"iisjomfruen-kladde": "iisjomfruen/iisjomfruen_kladden"}
OUT = Path(__file__).resolve().parent.parent / "public" / "manuscripts"
PB = re.compile(r'<pb-facs-link[^>]*\bfacs="([^"]+)"[^>]*>(.*?)</pb-facs-link>', re.S)


def pages(edition):
    """(url, image, label) for every page of a facsimile edition."""
    n = 1
    while True:
        url = f"{OPM}{edition}/facs/{n:03d}.html"
        html = get(url)
        for image, label in PB.findall(html):
            yield url, image, " ".join(label.split())
        if f'href="{n + 1:03d}.html"' not in html:
            return
        n += 1


def same(image):
    """The edition sometimes shows a cut-out of a photograph, named <image>_cut.tif."""
    return re.sub(r"_cut\.tif$", ".tif", image)


def get(url):
    return urllib.request.urlopen(url, timeout=30).read().decode("utf-8")


def editions():
    """<work>/<source> for every facsimile edition, in the order of the works and their dossiers."""
    works = dict.fromkeys(re.findall(r'href="([^"/]+)/dossier/001\.html"', get(OPM + "index.html")))
    with ThreadPoolExecutor(8) as pool:
        dossiers = pool.map(lambda w: (w, get(f"{OPM}{w}/dossier/001.html")), works)
        return [f"{w}/{src}" for w, html in dossiers
                for src in dict.fromkeys(re.findall(r'href="\.\./([^"/]+)/facs/001\.html"', html))]


def pasted_labels(id):
    """image -> pb/@n, from the facsMap of one manuscript in tools/pasted_manuscripts.json (first n wins)."""
    config = json.loads((Path(__file__).resolve().parent / "pasted_manuscripts.json").read_text(encoding="utf-8"))
    entry = next(e for e in config["manuscripts"] if e["id"] == id)
    labels = {}
    for key, image in entry.get("facsMap", {}).items():
        labels.setdefault(image, key.split("|")[0])
    return labels


def main():
    by_image, by_label = {}, {}
    found_editions = editions()
    with ThreadPoolExecutor(8) as pool:
        for edition, found in zip(found_editions, pool.map(lambda e: list(pages(e)), found_editions)):
            for url, image, label in found:
                by_image.setdefault(same(image), url)
                by_label.setdefault((edition, label), url)

    missing = []
    for path in sorted(OUT.glob("*/manuscript.json")):
        text = re.sub(r',\n\s*"page": "[^"]*"', "", path.read_text(encoding="utf-8"))
        m = json.loads(text)
        found = {}                  # image -> page, for each side
        for p in m["pieces"]:
            for side in ("front", "back"):
                s = p.get(side)
                if not s:
                    continue
                if m["id"] in BY_PASTED_LABEL:
                    hit = re.search(r"/iiif/2/([^/]+\.tif)/", s["image"])
                    url = by_label.get((BY_PASTED_LABEL[m["id"]], pasted_labels(m["id"]).get(hit and hit.group(1))))
                elif m["id"] in BY_LABEL:
                    edition, labels = BY_LABEL[m["id"]]
                    url = by_label.get((edition, labels.get(s.get("photo"))))
                else:
                    hit = re.search(r"/iiif/2/([^/]+\.tif)/", s["image"])
                    url = hit and by_image.get(same(urllib.parse.unquote(hit.group(1))))
                if url:
                    found[(s["image"], s.get("photo"))] = url
                else:
                    missing.append(f'{m["id"]}: {p["id"]} {side}')

        def add(hit):
            url = found.get((json.loads(hit.group(3)), int(hit.group(5)) if hit.group(5) else None))
            return hit.group(0) + (f',\n{hit.group(2)}"page": "{url}"' if url else "")
        text = re.sub(r'"(front|back)": \{\n([ \t]*)"image": ("[^"]*")(,\n[ \t]*"photo": (\d+))?', add, text)
        path.write_text(text, encoding="utf-8")
        json.loads(text)            # still valid
    for x in missing:
        print("no page:", x, file=sys.stderr)


if __name__ == "__main__":
    main()
