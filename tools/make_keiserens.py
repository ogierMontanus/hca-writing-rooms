"""Write the model of the manuscript of "Keiserens nye Klæder" (Museum Odense, HCA/XVIII-58) with the loose slip
and the letter to Edvard Collin of 25 March 1837 lying beside it, and the data of its 4D view.

    python3 tools/make_keiserens.py            # then: python3 tools/link_opm.py && python3 tools/link_msdesc.py ../manus-data

The manuscript was stolen in 1992; the pictures are the earlier photographs on img.andersen.sdu.dk, cut to the paper.
Texts follow the genesis history (intro_keiserens-nye-klaeder.xml, Ane Grum-Schwensen) and the TEI in manus-data.
Needs Pillow only for blank.jpg, the picture of a side that was not photographed.
"""
import json
from pathlib import Path
from PIL import Image

IIIF = "https://img.andersen.sdu.dk/iiif/2"
OUT = Path(__file__).resolve().parent.parent / "public" / "manuscripts" / "keiserens-nye-klaeder-trykmanuskript"
W, H = 249, 315     # mm, manuscript description: an estimate

# the paper on each photograph, [x, y, width, height] in pixels of the full image
CROP = {
    "cover": ("OBM-HCA-XVIII-58-A_fax001.tif", (107, 42, 1085, 1369)),
    "1r": ("OBM-HCA-XVIII-58-B_fax002.tif", (156, 128, 1404, 1800)),
    "1v": ("OBM-HCA-XVIII-58-B_fax003.tif", (30, 28, 1390, 1809)),
    "2r": ("OBM-HCA-XVIII-58-B_fax004.tif", (0, 56, 1419, 1806)),
    "2v": ("OBM-HCA-XVIII-58-B_fax005.tif", (39, 24, 1431, 1796)),
    "3r": ("OBM-HCA-XVIII-58-B_fax006.tif", (0, 69, 1444, 1802)),
    "3v": ("OBM-HCA-XVIII-58-B_fax007.tif", (40, 26, 1421, 1795)),
    "4r": ("OBM-HCA-XVIII-58-B_fax008.tif", (0, 68, 1370, 1788)),
    "lap": ("OBM-HCA-XVIII-58-B_fax010.tif", (38, 53, 1348, 900)),
    "brev1": ("99124011037305763_0001.tif", (0, 185, 8260, 9320)),
    "brev2": ("99124011037305763_0002.tif", (130, 170, 8110, 9500)),
}


def image(key, size="full"):
    if key is None:
        return {"image": "blank.jpg"}
    facs, (x, y, w, h) = CROP[key]
    return {"image": f"{IIIF}/{facs}/{x},{y},{w},{h}/{size}/0/default.jpg"}


T = lambda da, en: {"da": da, "en": en}
rect = lambda x, y, w, h: [[x, y], [x + w, y], [x + w, y + h], [x, y + h]]


def piece(id, kind, label, description, front, back, x=0, y=0, w=W, h=H, size="full"):
    p = {"id": id, "kind": kind, "label": label, "outline": rect(x, y, w, h), "box": [x, y, x + w, y + h],
         "front": image(front, size), "back": image(back, size), "description": description,
         "status": {"outline": "assumed", "position": "assumed" if kind == "loose" else "derived", "order": "derived"}}
    if kind == "leaf":
        p["documentedSize"] = {"width": [W, W], "height": [H, H], "source": "Manuskriptbeskrivelsen (skøn)"}
    return p


pieces = [
    piece("cover", "leaf", T("Omslaget", "The wrapper"),
          T("Forreste halvdel af omslaget med Andersens indholdsfortegnelse: ”Den lille Havfrue” og ”Keiserens nye Klæder”. Bagsiden er ikke fotograferet.",
            "The front half of the wrapper with Andersen’s list of contents: “Den lille Havfrue” and “Keiserens nye Klæder”. The verso was not photographed."),
          "cover", None),
    piece("leaf1", "leaf", T("Blad 1", "Leaf 1"), T("Eventyrets begyndelse.", "The beginning of the tale."), "1r", "1v"),
    piece("leaf2", "leaf", T("Blad 2", "Leaf 2"), T("Den gamle minister og den næste embedsmand ser på den tomme væv.",
                                                    "The old minister and the next official look at the empty loom."), "2r", "2v"),
    piece("leaf3", "leaf", T("Blad 3", "Leaf 3"), T("Keiseren ser på væven og klædes på til processionen.",
                                                    "The Emperor looks at the loom and is dressed for the procession."), "3r", "3v"),
    piece("leaf4", "leaf", T("Blad 4", "Leaf 4"),
          T("Slutningen, som den først lød, med Andersens underskrift og en lille tegning. Bagsiden er ubeskrevet og ikke fotograferet.",
            "The ending as it first read, with Andersen’s signature and a small drawing. The verso is blank and was not photographed."),
          "4r", None),
    piece("brev", "loose", T("Brevet til Edvard Collin, 25. marts 1837", "The letter to Edvard Collin, 25 March 1837"),
          T("Det Kgl. Bibliotek, Den Collinske Brevsamling, 15-16, nr. 77. Målene er ikke kendt.",
            "Royal Danish Library, the Collin Letter Collection, 15-16, no. 77. The size is not known."),
          "brev1", "brev2", x=W + 20, y=0, w=215, h=242, size="1400,"),
    piece("lap", "loose", T("Den løse lap med den nye slutning", "The loose slip with the new ending"),
          T("Museum Odense, HCA/XVIII-58-A. Den første nedskrift af den nye slutning. Bagsiden er ubeskrevet.",
            "Museum Odense, HCA/XVIII-58-A. The first writing of the new ending. The verso is blank."),
          "lap", None, x=W + 20, y=254, w=W, h=166),
]

writing = {
    "piece": "leaf4",
    "timeline": "../../timelapse/keiserens-nye-klaeder/",
    "crop": list(CROP["4r"][1]),
    "mark": [40, 1135, 1345, 1435],
    "title": T("4D-visning", "4D view"),
    "invite": T("Vis omskrivning af slutningen", "See how the ending was rewritten"),
    "stages": [
        {"piece": "leaf4", "write": True,
         "title": T("Den første slutning", "The first ending"),
         "text": T(
             "Andersen skrev trykmanuskriptet mellem 23. januar og 9. marts 1837. Her skrives dets sidste side igen, fra ”Saa gik Keiseren i Procession” til underskriften.\n\n"
             "I denne udgave bliver bedraget ikke afsløret. Ingen vil indrømme, at de intet ser, kejseren er tilfreds, og hele byen taler om hans prægtige nye klæder. Det svarer til titlen på forlægget, Eduard von Bülows ”So ist der Lauf der Welt” (sådan går det til i verden).\n\n"
             "Hæftet skulle være udkommet den 17. marts, men blev forsinket til den 7. april. Det gav Andersen tid til at ændre slutningen.",
             "Andersen wrote the printer’s copy between 23 January and 9 March 1837. Here its last page is written again, from “Saa gik Keiseren i Procession” (So the Emperor walked in the procession) to the signature.\n\n"
             "In this version the fraud is not exposed. Nobody will admit that they see nothing, the Emperor is pleased, and the whole town talks of his splendid new clothes. This matches the title of Andersen’s source, Eduard von Bülow’s “So ist der Lauf der Welt” (That is the way of the world).\n\n"
             "The booklet was due on 17 March but was delayed until 7 April. That gave Andersen time to change the ending.")},
        {"piece": "brev", "mark": True,
         "also": {"piece": "lap", "label": T("Se den løse lap", "See the loose slip")},
         "title": T("Brevet til Edvard Collin", "The letter to Edvard Collin"),
         "text": T(
             "Den 25. marts 1837 skrev Andersen til sin ven Edvard Collin, der ofte tog sig af forbindelsen til forlægger og trykker. Han ville have slutningen fra ”Den Dragt maa jeg rigtig have paa” slettet (markeret med rødt på bladet) og en ny sat ind, ”da det giver det Hele et mere satirisk Udseende”. Nu siger et lille barn: ”Men han har jo ikke noget paa!”\n\n"
             "Den nye slutning havde Andersen allerede skrevet på en løs lap, som ligger under brevet. Brevet er en renere afskrift af den, og her føjer han til, hvorfor det krøb i kejseren: ”thi han syntes de havde ret”.\n\n"
             "Brevets ordlyd svarer til førstetrykket, som udkom den 7. april. Resten af eventyret blev ikke rettet til efter den nye slutning. Det er ofte foreslået, at en oplæsning for et barn gav Andersen idéen, men det ved man ikke; forlægget har også en afsløring.",
             "On 25 March 1837 Andersen wrote to his friend Edvard Collin, who often dealt with the publisher and printer for him. He wanted the ending from “Den Dragt maa jeg rigtig have paa” deleted (marked in red on the leaf) and a new one put in, because it gives the whole a more satirical look. Now a little child says: “But he has nothing on!”\n\n"
             "Andersen had already written the new ending on a loose slip, which lies below the letter. The letter is a cleaner copy of it, and here he adds why the Emperor squirmed: “for it seemed to him they were right”.\n\n"
             "The wording of the letter matches the first printing, published on 7 April. The rest of the tale was not adjusted to the new ending. It is often suggested that reading the tale aloud to a child gave Andersen the idea, but this is not known; his source also has an exposure.")},
    ],
}

manuscript = {
    "format": 1, "id": OUT.name,
    "title": T("”Keiserens nye Klæder”", "“Keiserens nye Klæder” (The Emperor’s New Clothes)"),
    "name": T("Trykmanuskriptet til ”Keiserens nye Klæder”", "The printer’s copy of “Keiserens nye Klæder”"),
    "summary": T("Omslag og 4 blade, med en løs lap og brevet til Edvard Collin.", "A wrapper and 4 leaves, with a loose slip and the letter to Edvard Collin."),
    "shelfmark": "Museum Odense, HCA/XVIII-58",
    "units": "mm",
    "thickness": {"value": 0.1, "status": "assumed"},
    "about": {
        "work": T("H.C. Andersen: ”Keiserens nye Klæder”", "H.C. Andersen: “Keiserens nye Klæder” (The Emperor’s New Clothes)"),
        "paragraphs": [T(
            "Trykmanuskriptet til eventyret: et omslag og fire blade, der har ligget i samme hæfte som ”Den lille Havfrue”. Til højre ligger brevet til Edvard Collin og den løse lap med den nye slutning. Manuskriptet blev stjålet fra H.C. Andersens Hus i 1992; modellen bygger på tidligere fotografier.",
            "The printer’s copy of the tale: a wrapper and four leaves that once belonged to the same booklet as “Den lille Havfrue”. To the right lie the letter to Edvard Collin and the loose slip with the new ending. The manuscript was stolen from Hans Christian Andersen’s House in 1992; the model is built on earlier photographs.")],
        "stages": [],
        "notes": [T(
            "Bladenes mål (249 × 315 mm) er et skøn fra manuskriptbeskrivelsen. Brevets og lappens størrelse er antaget, og deres placering på bordet er valgt for modellens skyld.",
            "The size of the leaves (249 × 315 mm) is an estimate from the manuscript description. The sizes of the letter and slip are assumed, and their places on the table are chosen for the model.")],
        "credit": T(
            "Manuskriptet og lappen: fotografier © Odense Bys Museer. Brevet: Det Kgl. Bibliotek. Billederne hentes fra img.andersen.sdu.dk. Ikke gennemset af en redaktør.",
            "Manuscript and slip: photographs © Odense Bys Museer. Letter: Royal Danish Library. The pictures are fetched from img.andersen.sdu.dk. Not reviewed by an editor."),
    },
    "writing": writing,
    "pieces": pieces,
}

OUT.mkdir(parents=True, exist_ok=True)
Image.new("RGB", (50, 63), (196, 180, 170)).save(OUT / "blank.jpg", quality=90)
(OUT / "manuscript.json").write_text(json.dumps(manuscript, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
print("wrote", OUT)
