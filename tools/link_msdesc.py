"""Link each manuscript to the manuscript description of its work, where manus-data says it is published.

    python tools/link_msdesc.py [path to a checkout of manus-data, default ../manus-data]

A work's description counts as published when the work's article in manus-data,
`data/articles/<work>/index.xml`, lists `msDesc_<work>.xml` among its comments (an item that is
commented out does not count) and that file is there. Such manuscripts get `msDesc` next to
`shelfmark`, with the address of the description in the edition; all others lose it.

The work is read off the manuscript's links to the edition (`page`, see link_opm.py), or else is the
longest article name in manus-data that the manuscript's id starts with.

Run it again after make_kometen.py, make_psychen.py or make_pasted.py, and when the descriptions
move to their live address (change MSDESC below). Only `msDesc` lines are touched.
"""
import json, re, sys
import xml.etree.ElementTree as ET
from pathlib import Path

# The address of a work's description. The pages are on the edition's beta site for now.
MSDESC = "https://beta.auh.sdu.dk/opm/{work}/msDesc/001.html"
TEI = "{http://www.tei-c.org/ns/1.0}"
OUT = Path(__file__).resolve().parent.parent / "public" / "manuscripts"


def published(articles):
    """Names of the works whose description manus-data lists and has."""
    found = set()
    for index in sorted(articles.glob("*/index.xml")):
        work = index.parent.name
        items = {(i.text or "").strip() for i in ET.parse(index).iter(TEI + "item")}
        if f"msDesc_{work}.xml" in items and (index.parent / f"msDesc_{work}.xml").is_file():
            found.add(work)
    return found


def work_of(m, articles):
    pages = {re.match(r"https://beta\.auh\.sdu\.dk/opm/([^/]+)/", s["page"]).group(1)
             for p in m["pieces"] for s in (p.get("front"), p.get("back")) if s and s.get("page")}
    if len(pages) == 1:
        return pages.pop()
    names = [a.name for a in articles.iterdir() if a.is_dir() and m["id"].startswith(a.name)]
    return max(names, key=len, default=None)


def main():
    data = Path(sys.argv[1] if len(sys.argv) > 1 else OUT.parent.parent.parent / "manus-data")
    articles = data / "data" / "articles"
    if not articles.is_dir():
        sys.exit(f"no data/articles in {data}")
    done = published(articles)
    for path in sorted(OUT.glob("*/manuscript.json")):
        text = re.sub(r',\n\s*"msDesc": "[^"]*"', "", path.read_text(encoding="utf-8"))
        m = json.loads(text)
        work = work_of(m, articles)
        if work in done:
            text = re.sub(r'(\n([ \t]*)"shelfmark": "[^"]*")', lambda h: h.group(1) + f',\n{h.group(2)}"msDesc": "{MSDESC.format(work=work)}"', text, count=1)
        print(f'{m["id"]}: {work or "no work found"}, {"description published" if work in done else "no description"}')
        path.write_text(text, encoding="utf-8")
        json.loads(text)            # still valid


if __name__ == "__main__":
    main()
