"""Write the model of the first fair copy of "Den sidste Perle" (Museum Odense, HCA/2024/10): one double leaf that
Andersen folded like a letter and sent to N.C.L. Abrahams in October 1852.

    python3 tools/make_den_sidste_perle.py            # then: python3 tools/link_opm.py

The four photographs are cut to the paper on img.andersen.sdu.dk. Each photograph shows a little of the facing
page at the spine, so the spine is placed 213 mm (the width in the manuscript description) from the outer edge.
The creases were measured on the photographs of leaf 2 (where the paper is mostly blank): two lengthwise creases
60 and 137.5 mm from the spine, one across 138 mm from the top. See docs/folded-letter.md.
"""
import json, urllib.parse
from pathlib import Path

IIIF = "https://img.andersen.sdu.dk/iiif/2"
OUT = Path(__file__).resolve().parent.parent / "public" / "manuscripts" / "den-sidste-perle-renskrift1" / "manuscript.json"
W, H = 213, 275     # mm, manuscript description (Finn Gredal Jensen, rev. 24.9.2025)

# facs, size of the photograph, and the paper on it measured at 2000 px wide: top, bottom, outer edge, side of the outer edge
PHOTOS = {
    "1r": ("Den sidste Perle_HCA-2024-10a_1 recto.tif", (6352, 7996), (24, 2490, 1983, "right")),
    "1v": ("Den sidste Perle_HCA-2024-10b_1 verso.tif", (6263, 7996), (16, 2514, 22, "left")),
    "2r": ("Den sidste Perle_HCA-2024-10b_2 recto.tif", (6318, 7996), (9, 2487, 1974, "right")),
    "2v": ("Den sidste Perle_HCA-2024-10a_2 verso.tif", (6304, 7996), (24, 2507, 27, "left")),
}


def image(side):
    facs, (fw, fh), (top, bottom, outer, at) = PHOTOS[side]
    k = fw / 2000
    scale = (bottom - top) / H                       # px per mm at 2000 px
    spine = outer - W * scale if at == "right" else outer + W * scale
    x0, x1 = sorted((spine, outer))
    x, y, w, h = round(x0 * k), round(top * k), round((x1 - x0) * k), round((bottom - top) * k)
    return {"image": f"{IIIF}/{urllib.parse.quote(facs)}/{x},{y},{w},{h}/1400,/0/default.jpg"}


T = lambda da, en: {"da": da, "en": en}
SIZE = {"width": [W, W], "height": [H, H], "source": "Manuskriptbeskrivelse (Finn Gredal Jensen, rev. 24.9.2025)"}
RECT = [[0, 0], [W, 0], [W, H], [0, H]]

leaves = [
    {"id": "leaf1", "kind": "leaf", "label": T("Blad 1", "Leaf 1"), "outline": RECT, "box": [0, 0, W, H],
     "front": image("1r"), "back": image("1v"), "documentedSize": SIZE,
     "description": T("Overskriften ”Den sidste Perle.” øverst på forsiden. Bagsiden var inderst, da brevet var foldet.",
                      "The title “Den sidste Perle.” at the top of the recto. The verso was on the inside while the letter was folded."),
     "status": {"outline": "assumed", "position": "measured", "order": "measured"}},
    {"id": "leaf2", "kind": "leaf", "label": T("Blad 2", "Leaf 2"), "outline": RECT, "box": [0, 0, W, H],
     "front": image("2r"), "back": image("2v"), "documentedSize": SIZE,
     "description": T("Teksten slutter øverst på forsiden med Andersens underskrift. På bagsiden står Arthur Abrahams’ påskrift og ”H. C. Andersen.”; den var udenpå, da brevet var foldet.",
                      "The text ends at the top of the recto with Andersen’s signature. The verso carries Arthur Abrahams’ note and “H. C. Andersen.”; it was on the outside while the letter was folded."),
     "status": {"outline": "assumed", "position": "measured", "order": "measured"}},
]

folding = {
    "status": "derived",
    # In the order Andersen is taken to have folded it; the viewer starts at the end and unfolds backwards.
    "steps": [
        {"axis": "y", "at": 138, "moves": "after", "towards": "front"},   # lower half up over the front: 1r inside
        {"axis": "x", "at": 60, "moves": "before", "towards": "back"},    # the narrow panel at the spine under
        {"axis": "x", "at": 137.5, "moves": "after", "towards": "back"},  # the outer panel under, outermost
        {"turn": "round"},                                                 # so that the note can be read
        {"turn": "over"},                                                  # the side with "H. C. Andersen." up
    ],
    "views": [
        {"at": 5, "title": T("Solgt i 2024 og 1986", "Sold in 2024 and 1986"),
         "text": T("Museum Odense købte manuskriptet den 20. juni 2024 hos RR Auctions i Amherst, New Hampshire. Før det var det solgt hos Sotheby’s i London i november 1986, formodentlig fra dødsboet efter Henrik Nicolaj Abrahams (1907–84), barnebarn af Arthur Abrahams. Køberen dengang er ukendt.",
                   "Museum Odense bought the manuscript on 20 June 2024 at RR Auctions in Amherst, New Hampshire. Before that it had been sold at Sotheby’s in London in November 1986, presumably from the estate of Henrik Nicolaj Abrahams (1907–84), grandson of Arthur Abrahams. The buyer then is not known.")},
        {"at": 4, "title": T("Arvingens påskrift", "The heir’s note"),
         "text": T("Udenpå det foldede brev skrev Arthur Abrahams, søn af modtageren: ”H. C. Andersen sendte dette Eventyr til min Fader nogle Dage efter min Moders Død, som et Tegn paa hans Deltagelse. / Arthur Abrahams.” På den anden side står ”H. C. Andersen.” med hans latinske hånd. N.C.L. Abrahams var selv en stor samler, men lagde ikke manuskriptet i sin samling, måske fordi det var et for personligt minde. Det var ikke blandt hans manuskripter, som staten købte i 1878, og Arthur Abrahams havde det endnu i 1894.",
                   "On the outside of the folded letter Arthur Abrahams, the recipient’s son, wrote: “H. C. Andersen sendte dette Eventyr til min Fader nogle Dage efter min Moders Død, som et Tegn paa hans Deltagelse. / Arthur Abrahams.” (H. C. Andersen sent this tale to my father a few days after my mother’s death, as a token of his sympathy.) The other side has “H. C. Andersen.” in his roman hand. N.C.L. Abrahams was a great collector, but he did not put the manuscript in his collection, perhaps because it was too personal a keepsake. It was not among his manuscripts that the state bought in 1878, and Arthur Abrahams still had it in 1894.")},
        {"at": 1, "title": T("Foldet som et brev", "Folded as a letter"),
         "text": T("Arket var foldet to gange på langs og én gang på tværs, så det kunne ligge i en kuvert. Foldningerne ses stadig i papiret.",
                   "The sheet was folded twice lengthwise and once across, so that it could go in an envelope. The creases can still be seen in the paper.")},
        {"at": 0, "title": T("Andersens brev til N.C.L. Abrahams", "Andersen’s letter to N.C.L. Abrahams"),
         "text": T("Frederikke Abrahams døde den 26. oktober 1852. ”Den sidste Perle” blev skrevet som en trøst til hendes mand, N.C.L. Abrahams, og Andersen sendte ham manuskriptet nogle dage efter dødsfaldet, i de sidste dage af oktober 1852. Selv beholdt han en afskrift, den anden renskrift (Det Kgl. Bibliotek, Collinske Samling 36, 4°, I:31).",
                   "Frederikke Abrahams died on 26 October 1852. “Den sidste Perle” (The Last Pearl) was written as a consolation for her husband, N.C.L. Abrahams, and Andersen sent him the manuscript a few days after her death, in the last days of October 1852. He kept a copy himself, the second fair copy (Royal Danish Library, Collin 36, 4°, I:31).")},
    ],
    "text": T("Foldningen er sluttet fra papiret: foldelinjerne er målt på fotografierne (60 og 137,5 mm fra ryggen og 138 mm fra oven), og felterne er lagt, så de to påskrifter kommer udenpå, og så det smalle felt ved ryggen ligger inderst. Rækkefølgen af foldningerne er et gæt.",
              "The folding is inferred from the paper: the creases were measured on the photographs (60 and 137.5 mm from the spine and 138 mm from the top), and the panels are laid so that the two notes come on the outside and the narrow panel at the spine lies innermost. The order of the folds is a guess."),
}

m = {
    "format": 1,
    "id": "den-sidste-perle-renskrift1",
    "title": T("”Den sidste Perle”", "“Den sidste Perle” (The Last Pearl)"),
    "name": T("Første renskrift af ”Den sidste Perle”", "The first fair copy of “Den sidste Perle”"),
    "summary": T("1 dobbeltblad, sendt som brev; kan foldes ud.", "1 double leaf, sent as a letter; can be unfolded."),
    "shelfmark": "Museum Odense, HCA/2024/10",
    "units": "mm",
    "thickness": {"value": 0.1, "status": "assumed"},
    "about": {
        "work": T("H.C. Andersen: ”Den sidste Perle”", "H.C. Andersen: “Den sidste Perle” (The Last Pearl)"),
        "paragraphs": [T("Et dobbeltblad i kvart, som Andersen foldede og sendte som brev. Modellen ligger foldet sammen, som brevet så ud, da det blev sendt. Fold det ud trin for trin; hvert trin fortæller et stykke af overleveringen, bagfra.",
                         "A double leaf in quarto that Andersen folded and sent as a letter. The model starts folded up, as the letter looked when it was sent. Unfold it step by step; each step tells part of how the manuscript came down to us, backwards in time.")],
        "stages": [],
        "notes": [
            T("Bladenes mål er fra manuskriptbeskrivelsen (213 × 275 mm). Fotografierne er skåret til ved papirets ydre kant og strakt til de mål; de er ikke rettet for skævhed.",
              "The size of the leaves is from the manuscript description (213 × 275 mm). The photographs are cut at the paper’s outer edge and fitted to that size; they are not corrected for skew."),
            T("I modellen bøjer papiret skarpt i foldene og ligger fladt imellem. Det virkelige papir er tykkere i foldene og buer.",
              "In the model the paper bends sharply at the creases and lies flat between them. The real paper is thicker at the folds and curves."),
        ],
        "credit": T("Faksimiler: Museum Odense, hentet fra billedserveren img.andersen.sdu.dk. Ikke gennemset af en redaktør.",
                    "Facsimiles: Museum Odense, fetched from the image server img.andersen.sdu.dk. Not reviewed by an editor."),
    },
    "folding": folding,
    "pieces": leaves,
}
OUT.parent.mkdir(parents=True, exist_ok=True)
OUT.write_text(json.dumps(m, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print(OUT)
