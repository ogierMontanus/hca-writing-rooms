"""Link each side of each piece to its page in the edition on beta.auh.sdu.dk/opm.

    python tools/link_opm.py

Reads the facsimile pages of the editions below, page by page, and writes `page` next to `image`
in every `front` and `back` of the manuscript files. A side is matched by the image on the image
server that both use. The pieces of "Iisjomfruen" use photographs kept in this repository, so they
are matched by the edition's own name for the page instead (checked against the pictures).
A side that cannot be matched gets no link, and the script says which.

Run it again after make_kometen.py or make_psychen.py, which write the files without links.
Only `page` lines are touched; the rest of each file stays as it is.
"""
import json, re, sys, urllib.request
from pathlib import Path

OPM = "https://beta.auh.sdu.dk/opm/"
EDITIONS = [                        # facsimile editions, in the order they are searched
    "kometen/kometen_anden-kladde_fragment",
    "kometen/kometen_fragment-af-foerste-kladde",
    "kometen/kometen_renskrift_vor-gamle-skolemester",
    "kometen/kometen_renskriften",
    "iisjomfruen/iisjomfruen_kladden",
    "psychen/psychen_kladden_stjernen-fortalte-det-psycken",
]
# Iisjomfruen: number of the photograph in this repository -> the edition's name for the page.
# The strip is on leaf 13 recto today (14 by Andersen's numbering, see README, "The strip").
BY_LABEL = {
    "iisjomfruen": ("iisjomfruen/iisjomfruen_kladden", {
        3: "1 recto", 1: "1 recto, overklæbning", 2: "1 recto, overklæbning, bagside",
        6: "1 verso", 4: "1 verso, overklæbning", 5: "1 verso, overklæbning, bagside",
        68: "13 recto, indklæbning", 69: "13 recto, indklæbning, bagside",
    }),
}
OUT = Path(__file__).resolve().parent.parent / "public" / "manuscripts"
PB = re.compile(r'<pb-facs-link[^>]*\bfacs="([^"]+)"[^>]*>(.*?)</pb-facs-link>', re.S)


def pages(edition):
    """(url, image, label) for every page of a facsimile edition."""
    n = 1
    while True:
        url = f"{OPM}{edition}/facs/{n:03d}.html"
        html = urllib.request.urlopen(url, timeout=30).read().decode("utf-8")
        for image, label in PB.findall(html):
            yield url, image, " ".join(label.split())
        if f'href="{n + 1:03d}.html"' not in html:
            return
        n += 1


def main():
    by_image, by_label = {}, {}
    for edition in EDITIONS:
        for url, image, label in pages(edition):
            by_image.setdefault(image, url)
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
                if m["id"] in BY_LABEL:
                    edition, labels = BY_LABEL[m["id"]]
                    url = by_label.get((edition, labels.get(s.get("photo"))))
                else:
                    hit = re.search(r"/iiif/2/([^/]+\.tif)/", s["image"])
                    url = hit and by_image.get(hit.group(1))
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
