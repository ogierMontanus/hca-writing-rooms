import * as THREE from "three";
import { chair, cloth, Kit, lace, M, painted, plain, wood, type Room } from "./kit";
import { photosOf, roomPhotos } from "./nyhavn-photos";
import type { P3, RoomDef } from "./types";

/*
 * Positions were read off the museum's photographs of the four walls. Scale: the desk is 131 cm wide according to
 * the museum's object page; that gives about 145 px/m on the door wall and 182 px/m on the window wall in the
 * enlarged photographs, and from there the size of the room.
 */
const W = 4.15, L = 6, H = 3.1, DADO = 1.03, TOP = 2.8;
const LEFT = Math.PI / 2, RIGHT = -Math.PI / 2;         // turns a piece's front into the room from either long wall

const paint = plain("#bfb6a4", .75), red = plain("#7c2231", .92), grey = plain("#a89f8e", .85), ceiling = plain("#ece9e2", .9);
const mahogany = wood("#5a2617"), dark = wood("#35170f"), walnut = wood("#7a4423"), oak = wood("#a07a3e", .6);
const green = cloth("#4a4a33", "damask", 2.5), leather = plain("#4b4c31", .75);

function shell(room: Room): void {
  const k = new Kit(), t = .2;
  // Window wall with two openings
  const holes: [number, number][] = [[.74, 1.84], [2.72, 3.82]], sill = .93, head = 2.62;
  let x = 0;
  for (const [a, b] of [...holes, [W, W] as [number, number]]) { k.box(a - x, H, t, paint, [(x + a) / 2, H / 2, -t / 2], [0, 0, 0], 0); x = b; }
  for (const [a, b] of holes) {
    k.box(b - a, sill, t, paint, [(a + b) / 2, sill / 2, -t / 2], [0, 0, 0], 0); k.box(b - a, H - head, t, paint, [(a + b) / 2, (H + head) / 2, -t / 2], [0, 0, 0], 0);
    k.box(b - a + .14, .035, .16, paint, [(a + b) / 2, sill, .03]);
    const c = (a + b) / 2, m = plain("#e3ded2", .6);
    for (const [cx, cy, w, h] of [[a + .025, 1.77, .05, 1.7], [b - .025, 1.77, .05, 1.7], [c, 1.77, .09, 1.7], [c, sill + .04, 1.1, .06], [c, head - .025, 1.1, .05], [c, 2.12, 1.1, .08], [c, 1.5, 1.1, .03]] as const)
      k.box(w, h, .05, m, [cx, cy, -.12]);
    k.box(b - a - .1, .5, .02, paint, [c, .5, .01]);
  }
  // Long walls: dado, rail, red panels between painted uprights
  const wall = (px: number, s: 1 | -1, panels: [number, number, number, number][], skip?: [number, number]) => {
    k.box(t, H, L, s === 1 ? grey : paint, [px - s * t / 2, H / 2, L / 2], [0, 0, 0], 0);
    for (const [z0, z1, y0, y1] of panels) {
      k.box(.012, y1 - y0, z1 - z0, red, [px, (y0 + y1) / 2, (z0 + z1) / 2], [0, 0, 0], 0);
      for (const e of [-1, 1]) { k.box(.05, .035, z1 - z0 + .07, paint, [px, e > 0 ? y1 : y0, (z0 + z1) / 2]); k.box(.05, y1 - y0, .035, paint, [px, (y0 + y1) / 2, e > 0 ? z1 : z0]); }
    }
    const runs: [number, number][] = skip ? [[0, skip[0]], [skip[1], L]] : [[0, 5]];
    for (const [a, b] of runs) {
      k.box(.03, DADO - .04, b - a, paint, [px, (DADO - .04) / 2, (a + b) / 2], [0, 0, 0], 0);
      k.box(.09, .035, b - a, paint, [px, DADO - .06, (a + b) / 2]); k.box(.06, .16, b - a, paint, [px, .08, (a + b) / 2]);
      const n = Math.max(1, Math.round((b - a) / 1.05)), w = (b - a) / n;
      for (let i = 0; i < n; i++) k.box(.05, .56, w - .2, paint, [px, .54, a + w * (i + .5)]);
    }
  };
  wall(0, 1, [[.19, .99, DADO, TOP], [1.14, 3.95, DADO, TOP], [4.07, 4.88, DADO, TOP]]);
  wall(W, -1, [[.08, 1.92, DADO, TOP], [2.09, 3.51, 2.42, TOP], [3.69, 5.87, DADO, TOP]], [2.05, 3.55]);
  k.box(.06, TOP, .13, paint, [0, TOP / 2, 4.96]);
  // Cornice in three steps, ceiling, end wall
  for (const [d, h, y] of [[.07, .09, 2.88], [.13, .06, 2.95], [.22, .12, 3.04]] as const) {
    for (const px of [0, W]) k.box(2 * d, h, L, ceiling, [px, y, L / 2]);
    for (const pz of [0, L]) k.box(W, h, 2 * d, ceiling, [W / 2, y, pz]);
  }
  k.box(W + 2 * t, .1, L + 2 * t, ceiling, [W / 2, H + .05, L / 2], [0, 0, 0], 0);
  room.place("walls", "Vægge, paneler og loft", "Walls, panelling and ceiling", "source", k, { note: ["Farver og inddeling følger museets fotografier. Rummets mål er beregnet ud fra skrivebordets bredde.", "Colours and divisions follow the museum's photographs. The size of the room is calculated from the width of the desk."] });

  const end = new Kit(); end.box(W, H, t, grey, [W / 2, H / 2, L + t / 2], [0, 0, 0], 0); end.box(W, .16, .05, grey, [W / 2, .08, L]);
  room.place("end", "Endevæg", "End wall", "guess", end, { note: ["Væggen over for vinduerne ses ikke på fotografierne.", "The wall opposite the windows is not visible in the photographs."] });

  const mat = painted(256, 256, (c, r) => { c.fillStyle = "#a88252"; c.fillRect(0, 0, 256, 256); for (let y = 0; y < 256; y += 8) for (let i = 0; i < 256; i += 8) { c.fillStyle = (i + y) % 16 ? `rgba(90,55,15,${.1 + r() * .16})` : `rgba(255,225,160,${.08 + r() * .14})`; c.fillRect(i, y, 7, 7); } }, [16, 22]);
  const floor = new Kit(); floor.box(W, .1, L, new THREE.MeshStandardMaterial({ map: mat, roughness: 1 }), [W / 2, -.05, L / 2], [0, 0, 0], 0);
  room.place("floor", "Gulvmåtte", "Floor matting", "source", floor);

  const door = new Kit(), leaf = plain("#c9c1af", .6);
  door.box(.1, 2.38, 1.46, paint, [W, 1.19, 2.8]);
  for (const z of [2.48, 3.115]) { door.box(.06, 2.27, .625, leaf, [W - .045, 1.145, z]); for (const [y, h] of [[1.92, .5], [1.5, .2], [.98, .62], [.4, .44]] as const) door.box(.03, h, .42, leaf, [W - .068, y, z], [0, 0, 0], .01); }
  door.box(.02, .2, .035, M.brass, [W - .085, 1.08, 2.77]); door.cyl(.008, .008, .1, M.brass, [W - .11, 1.12, 2.8], [1.571, 0, 0]);
  room.place("door", "Fløjdør", "Double door", "source", door);

  const view = painted(1024, 512, (c, r) => {
    c.fillStyle = "#c9d0d3"; c.fillRect(0, 0, 1024, 512);
    let x0 = 0; const cs = ["#b9ab94", "#a99a8c", "#c2b8a2", "#9fa19c", "#b5a08c"];
    while (x0 < 1024) { const w = 110 + r() * 80, h = 330 + r() * 90; c.fillStyle = cs[Math.floor(r() * 5)]!; c.fillRect(x0, 512 - h, w, h); c.fillStyle = "#7b6158"; c.fillRect(x0, 512 - h, w, 34);
      c.fillStyle = "#5e6468"; for (let y = 512 - h + 55; y < 470; y += 62) for (let i = 14; i < w - 22; i += 32) { c.fillRect(x0 + i, y, 15, 32); } x0 += w; }
  });
  const out = new Kit(), p = out.add(new THREE.PlaneGeometry(14, 7), new THREE.MeshBasicMaterial({ map: view }), [W / 2, 2.6, -6]); p.castShadow = p.receiveShadow = false;
  room.place("outside", "Udsigt over Nyhavn", "View across Nyhavn", "guess", out, { note: ["Antydning af husrækken på den anden side af kanalen. Museets rum har et fotografi bag ruderne.", "A suggestion of the houses across the canal. The museum's room has a photograph behind the panes."] });

  const cur = new Kit(), l = lace();
  for (const [c, a, b] of [[1.29, .52, 2.02], [3.27, 2.54, 3.98]] as const) {
    cur.cyl(.022, .022, 1.62, dark, [c, 2.79, .13], [0, 0, 1.571]);
    // Held aside at sill height: wide above, narrow at the tie
    for (const [s, edge] of [[1, a], [-1, b]] as const) cur.curtain(2.0, l, [edge, 2.78, .12], 9, (v) => .78 * (1 - .8 * Math.sin(Math.min(1, v * 1.08) * 1.571) ** 2.4), (v) => s * (.39 - .33 * Math.min(1, v * 1.08) ** 2.4), .022);
  }
  room.place("curtains", "Blondegardiner", "Lace curtains", "source", cur);
}

export function desk(): Kit {
  const k = new Kit(), w = 1.31, d = .67, y = .745;
  k.box(w, .026, d, walnut, [0, y - .013, 0]);
  for (const s of [-1, 1]) {
    k.box(.37, .235, d - .05, walnut, [s * .45, y - .143, 0]);
    for (const i of [0, 1]) { k.box(.3, .092, .02, walnut, [s * .455, y - .085 - i * .112, d / 2 - .022]); k.box(.02, .035, .006, M.silver, [s * .455, y - .085 - i * .112, d / 2 - .01]); }
    for (const z of [-1, 1]) k.leg(y - .255, .05, walnut, [s * (w / 2 - .06), 0, z * (d / 2 - .07)]);
    k.plate([[-d / 2, 0], [d / 2 - .04, 0], [d / 2 - .06, .03], [.1, .045], [-.1, .1], [-d / 2, .105]], .014, walnut, [s * (w / 2 - .012), y, 0], [0, -1.571, 0], false, .001);
  }
  k.box(.55, .1, d - .12, walnut, [0, y - .075, -.02]); k.box(.5, .075, .02, walnut, [0, y - .075, d / 2 - .08]); k.box(.02, .035, .006, M.silver, [0, y - .075, d / 2 - .067]);
  k.box(w, .105, .014, walnut, [0, y + .052, -d / 2 + .008]);
  for (const x of [-.6, 0, .6]) k.turned([[.012, 0], [.018, .012], [.006, .02], [.014, .034], [0, .046]], walnut, [x, y + .105, -d / 2 + .01]);
  k.box(.5, .004, .5, leather, [0, y + .002, .02], [0, 0, 0], 0);
  return k;
}

function sofa(): Kit {
  const k = new Kit(), w = 1.95;
  k.box(1.5, .09, .68, mahogany, [0, .3, 0]); k.box(1.46, .16, .66, green, [0, .4, 0], [0, 0, 0], .05);
  k.plate([[-.78, .4], [.78, .4], [.78, .72], [.62, .8], [.42, .85], [.22, .95], [0, .99], [-.22, .95], [-.42, .85], [-.62, .8], [-.78, .72]], .09, green, [0, 0, -.32], [-.12, 0, 0], false, .02);
  k.tube([[-.8, .72, -.38], [-.62, .82, -.39], [-.42, .87, -.39], [-.22, .97, -.41], [0, 1.01, -.41], [.22, .97, -.41], [.42, .87, -.39], [.62, .82, -.39], [.8, .72, -.38]], .024, mahogany);
  for (let i = -3; i <= 3; i++) k.ball(.02, mahogany, [Math.sin(i * .42) * .075, 1.05 + Math.cos(i * .42) * .075, -.41], [.7, 2.3, .7], [0, 0, -i * .42]);
  for (const s of [-1, 1]) {
    k.plate([[.68, .3], [.8, .3], [.94, .5], [.99, .66], [1.02, .73], [.95, .77], [.86, .74], [.8, .6], [.68, .44]].map(([a, b]) => [s * a!, b!] as [number, number]), .56, green, [0, 0, 0], [0, 0, 0], true, .02);
    k.cyl(.095, .095, .62, green, [s * .93, .69, 0], [1.571, 0, 0]);
    k.cyl(.088, .088, .05, mahogany, [s * .93, .69, .32], [1.571, 0, 0]);
    k.tube([[s * .7, .3, .33], [s * .82, .38, .33], [s * .86, .52, .33], [s * .9, .64, .33]], .028, mahogany);
    for (const z of [-.26, .3]) k.plate([[.6, .3], [.78, .3], [.74, .2], [.8, .08], [.9, .02], [.88, 0], [.76, .02], [.66, .14]].map(([a, b]) => [s * a!, b!] as [number, number]), .05, mahogany, [0, 0, z], [0, 0, 0], true);
  }
  k.box(.38, .3, .1, cloth("#a08c62", "damask", 1), [.05, .6, -.17], [-.25, 0, 0], .045);
  k.g.scale.x = w / 2.04;
  return k;
}

/** Three leaves in an embossed oval, as on the two cartons with pressed leaves. */
function pressed(c: CanvasRenderingContext2D, no: string): void {
  c.strokeStyle = "rgba(255,255,255,.5)"; c.lineWidth = 3; c.beginPath(); c.ellipse(128, 122, 82, 98, 0, 0, 7); c.stroke();
  for (const [a, top] of [[-.9, false], [.2, true], [1.2, false]] as const) { c.save(); c.translate(128, 140); c.rotate(a); c.fillStyle = !top && no.endsWith("23") ? "#3f4a40" : "#96603a"; c.beginPath(); c.ellipse(0, -26, 12, 26, 0, 0, 7); c.fill(); c.restore(); }
}

function pictures(room: Room): void {
  const black = plain("#211a16", .5), brown = wood("#4a2415"), silver = plain("#a7a294", .4, .5);
  // x0, y0, x1, y1 in the enlarged photograph of the sofa wall
  const put = (id: string, box: [number, number, number, number], frame: THREE.Material, tone: [string, string], mat: number, da: string, en: string, no: string, bar?: number) => {
    const [x0, y0, x1, y1] = box, k = new Kit();
    k.picture((x1 - x0) / 401, (y1 - y0) / 401, frame, { tone, mat, bar, art: tone === leafs ? (c) => pressed(c, no) : undefined });
    room.place(id, da, en, "source", k, { at: [.008, 2.387 - (y0 + y1) / 802, 4.835 - (x0 + x1) / 802], turn: LEFT, note: [`${no}. Billedet er antydet, ikke gengivet.`, `${no}. The picture is suggested, not reproduced.`] });
  };
  const sepia: [string, string] = ["#cdb48c", "#a98d66"], ink: [string, string] = ["#a7a59c", "#4b4b49"], photo: [string, string] = ["#c3b7a1", "#7e735f"], leafs: [string, string] = ["#dcd2ba", "#cfc4a8"];
  put("englebarn", [35, 207, 230, 353], M.gold, ["#5c4a35", "#33261c"], 0, "”Englebarn”, maleri af Mariane Frederikke Stub, 1832", "“Angel Child”, painting by Mariane Frederikke Stub, 1832", "HCA/XV-17", .055);
  put("torre", [63, 375, 212, 492], M.gold, ["#86b0c4", "#b79d78"], 0, "”Torre del Annunziata”, maleri af Carl Georg Enslen, 1855", "“Torre del Annunziata”, painting by Carl Georg Enslen, 1855", "HCA/XV-4", .06);
  put("strandparti", [477, 72, 588, 162], M.gold, ["#9db0b8", "#8a7a5c"], 0, "Italiensk strandparti, maleri af Henriette Wulff, 1838", "Italian shore, painting by Henriette Wulff, 1838", "HCA/XV-7");
  put("bruehl", [477, 213, 584, 302], M.gold, ["#4c5356", "#1d2326"], 0, "”Den brühlske terasse”, maleri af J.C. Dahl, 1837", "“Brühl's Terrace”, painting by J.C. Dahl, 1837", "HCA/XV-1");
  put("vandfald", [487, 352, 570, 418], M.gold, ["#5f6a6c", "#2f3327"], 0, "Landskab med vandfald, maleri af J.C. Dahl, 1844(?)", "Landscape with waterfall, painting by J.C. Dahl, 1844(?)", "HCA/XV-2", .05);
  put("schiller", [659, 50, 770, 183], black, leafs, 0, "Pressede blade fra kransen på Schillers kiste", "Pressed leaves from the wreath on Schiller's coffin", "HCA/XVI-22", .016);
  put("goethe", [657, 215, 768, 349], black, leafs, 0, "Pressede blade fra kransen på Goethes grav", "Pressed leaves from the wreath on Goethe's grave", "HCA/XVI-23", .016);
  put("barndomshjem", [655, 394, 766, 481], silver, photo, .03, "H.C. Andersens barndomshjem, træsnit, 1868", "Andersen's childhood home, woodcut, 1868", "HCA/XII-20", .012);
  put("engelen", [812, 50, 1025, 316], silver, ink, .06, "”Engelen”, stålstik efter Wilhelm von Kaulbach", "“The Angel”, engraving after Wilhelm von Kaulbach", "HCA/1969/327", .022);
  put("maxen", [837, 346, 1007, 485], brown, photo, .02, "”Maxen og dets omgivelser”, litografi, 1855", "“Maxen and its surroundings”, lithograph, 1855", "HCA/XII-9", .022);
  put("goetzloff", [1068, 47, 1188, 193], M.gold, sepia, .035, "Italiensk sceneri, sepiategning af K.W. Götzloff, 1841", "Italian scene, sepia drawing by K.W. Götzloff, 1841", "HCA/XV-15");
  put("barberini", [1242, 52, 1355, 183], silver, ["#a08a6c", "#7d6a52"], .03, "”Piazza Barberini i Rom”, akvarel af Gustav Palm, 1846", "“Piazza Barberini in Rome”, watercolour by Gustav Palm, 1846", "HCA/XV-6", .012);
  put("soderkoping", [1145, 225, 1284, 328], black, sepia, .025, "”Söderköping”, akvarel af Fritz von Dardel, 1849", "“Söderköping”, watercolour by Fritz von Dardel, 1849", "HCA/XV-3", .02);
  put("rolighed1", [1090, 355, 1200, 486], black, photo, .05, "Landstedet ”Rolighed” før ombygningen 1869, fotografi", "The country house Rolighed before the rebuilding of 1869, photograph", "HCA/XII-13", .02);
  put("rolighed2", [1228, 354, 1338, 486], black, photo, .05, "Landstedet ”Rolighed” efter ombygningen 1869, fotografi", "The country house Rolighed after the rebuilding of 1869, photograph", "HCA/XII-14", .02);
  put("malmstrom", [1449, 115, 1577, 280], black, ["#c2b190", "#7d6a50"], .025, "Andersen omgivet af figurer fra sine eventyr, tegning af August Malmström, 1863", "Andersen surrounded by figures from his tales, drawing by August Malmström, 1863", "HCA/A-235", .02);
  put("ingemann", [1680, 193, 1769, 299], silver, ["#d2cec3", "#6d6a66"], .012, "B.S. Ingemann, litografi af Em. Bærentzen, 1846", "B.S. Ingemann, lithograph by Em. Bærentzen, 1846", "HCA/XI-25", .012);

  const right = (id: string, da: string, en: string, no: string, k: Kit, y: number, z: number) => room.place(id, da, en, "source", k, { at: [W - .008, y, z], turn: RIGHT, note: [`${no}. Billedet er antydet, ikke gengivet.`, `${no}. The picture is suggested, not reproduced.`] });
  const pic = (w: number, h: number, frame: THREE.Material, o: Parameters<Kit["picture"]>[3]) => { const k = new Kit(); k.picture(w, h, frame, o); return k; };
  right("storke", "”En Storkerede”, farvelitografi af Adolf Mackeprang", "“A Stork's Nest”, colour lithograph by Adolf Mackeprang", "HCA/1959/23", pic(.44, .53, silver, { tone: ["#aab596", "#6c6a48"], mat: .035, bar: .02 }), 1.95, .72);
  right("collin", "”Den collinske Gård”, tegning af Heinrich Hansen", "“The Collin House”, drawing by Heinrich Hansen", "HCA/1985/301", pic(.22, .22, brown, { tone: photo, mat: .035, bar: .015 }), 1.46, .74);
  right("moscher", "Landskab, angiveligt af J.C. Dahl efter Jacob van Moscher", "Landscape, said to be by J.C. Dahl after Jacob van Moscher", "HCA/XV-13", pic(.75, .52, M.gold, { tone: ["#8ea6b4", "#54472c"], bar: .06 }), 1.6, 4.81);
  const med = new Kit(), bronze = plain("#5a3a28", .45, .6), copper = plain("#9c5236", .4, .6);
  for (const [z, y, m] of [[-.28, .1, bronze], [.28, .1, copper], [-.28, -.1, bronze], [.28, -.1, bronze]] as const) { med.cyl(.075, .078, .012, m, [z, y, .008], [1.571, 0, 0], 40); med.ball(.04, m, [z, y, .012], [.8, 1.1, .3]); }
  room.place("medaljoner", "Medaljoner af Dante, Petrarca, Ariosto og Tasso", "Medallions of Dante, Petrarch, Ariosto and Tasso", "source", med, { at: [W - .008, 1.44, .74], turn: RIGHT, note: ["HCA/XIII-63, 1961/35, 1957/16 og XIII-64. Hang over Andersens skrivebord i Nyhavn 18. Hvem der hænger hvor, kan ikke afgøres på fotografierne.", "HCA/XIII-63, 1961/35, 1957/16 and XIII-64. They hung above Andersen's desk at Nyhavn 18. Which is which cannot be told from the photographs."] });
}

/** Head and shoulders; Andersen's long nose and full hair are only hinted at. */
function bust(m: THREE.Material, h: number): Kit {
  const k = new Kit();
  k.turned([[0, 0], [.075, 0], [.075, .018], [.05, .03], [.045, .055], [.06, .07], [0, .075]], m, [0, 0, 0]);
  k.ball(.1, m, [0, .165, 0], [1.2, .95, .78]); k.ball(.1, m, [0, .205, -.008], [1.45, .55, .72]); for (const s of [-1, 1]) k.ball(.055, m, [s * .115, .195, -.005], [1, 1.1, 1]);
  k.cyl(.06, .046, .13, m, [0, .275, -.004], [.08, 0, 0]);
  k.ball(.07, m, [0, .385, .004], [.86, 1.22, 1.06]); k.ball(.05, m, [0, .337, .022], [.92, .8, 1]); k.ball(.078, m, [0, .415, -.018], [1, .9, 1]);
  for (const s of [-1, 1]) { k.ball(.036, m, [s * .062, .39, -.012], [.7, 1.7, 1.2]); k.ball(.014, m, [s * .024, .4, .066], [1.4, .55, .7]); }
  k.plate([[0, 0], [.026, .002], [.004, .045]], .01, m, [0, .362, .07], [0, -1.571, 0], false, .004); k.ball(.012, m, [0, .343, .068], [1.6, .5, .6]);
  k.g.scale.setScalar(h / .5); return k;
}

function furniture(room: Room): void {
  room.place("desk", "Skrivebord i nøddetræ", "Walnut desk", "source", desk(), { at: [W - .4, 0, .78], turn: RIGHT, solid: true, note: [
    "HCA/XIII-10, 86 × 131 × 67 cm. Gave til H.C. Andersen fra Fru Melchior og Fru Henriques den 2. april 1867.",
    "HCA/XIII-10, 86 × 131 × 67 cm. A gift to Andersen from Mrs Melchior and Mrs Henriques on 2 April 1867."] });
  room.place("deskchair", "Skrivebordsstol", "Desk chair", "source", chair(mahogany, cloth("#5b2230"), "klismos", .86), { at: [W - 1.12, 0, .85], turn: 1.35, solid: true, note: ["HCA/XIII-11. Fødselsdagsgave fra Dorothea Melchior, 1868.", "HCA/XIII-11. Birthday present from Dorothea Melchior, 1868."] });
  const on = (id: string, da: string, en: string, k: Kit, at: P3, turn: number, no: string) => room.place(id, da, en, "source", k, { at, turn, note: [no, no] });
  const T = .749;
  const wreath = new Kit(); { const f = new Kit(); f.picture(.29, .25, plain("#3a2a1c", .5), { tone: ["#e2d8c0", "#e2d8c0"], bar: .01, art: (c, r) => { for (let i = 0; i < 260; i++) { const a = r() * 6.3, q = 78 + (r() - .5) * 34; c.fillStyle = ["#a8712f", "#c79a4a", "#8a8a55", "#7a4a35", "#d8b878"][i % 5]!; c.beginPath(); c.ellipse(128 + Math.cos(a) * q, 128 + Math.sin(a) * q, 9, 3.5, r() * 3, 0, 7); c.fill(); } } }); wreath.put(f, [0, .122, 0]); f.g.rotation.x = -.35; }
  on("krans", "Krans af pressede blomster", "Wreath of pressed flowers", wreath, [W - .22, T, .27], RIGHT + .35, "HCA/XVI-2");
  const twist = (): Kit => { const k = new Kit(); k.turned([[0, 0], [.045, 0], [.045, .015], [.02, .03], [.012, .04]], dark, [0, 0, 0]); for (const o of [0, 3.14]) k.tube(Array.from({ length: 13 }, (_, i): P3 => [Math.cos(i * .9 + o) * .009, .035 + i * .0115, Math.sin(i * .9 + o) * .009]), .009, walnut); k.turned([[.01, .17], [.03, .185], [.026, .19], [.013, .192], [.015, .215], [0, .215]], M.brass, [0, 0, 0]); return k; };
  const sticks = new Kit(); sticks.put(twist(), [-.21, 0, 0]); sticks.put(twist(), [.21, 0, 0]);
  on("stager", "To trælysestager", "Two wooden candlesticks", sticks, [W - .17, T, .78], RIGHT, "HCA/XIII-86, XIII-87");
  const tray = new Kit(), jar = (x: number) => { tray.turned([[0, .012], [.03, .012], [.036, .03], [.024, .048]], M.glass, [x, 0, 0]); tray.turned([[0, .014], [.026, .014], [.03, .03], [0, .03]], plain("#10111c", .3), [x, 0, 0]); tray.turned([[.024, .048], [.028, .055], [.028, .07], [.02, .077], [0, .078]], mahogany, [x, 0, 0]); };
  tray.plate([[-.13, -.1], [.13, -.1], [.145, -.05], [.138, 0], [.145, .05], [.13, .1], [-.13, .1], [-.145, .05], [-.138, 0], [-.145, -.05]], .016, mahogany, [0, .01, 0], [-1.571, 0, 0]);
  for (const z of [-.088, .088]) tray.box(.24, .016, .014, M.brass, [0, .024, z]); for (const x of [-.13, .13]) tray.box(.014, .016, .13, M.brass, [x, .024, 0]);
  jar(-.078); jar(.078); tray.box(.075, .032, .05, mahogany, [0, .032, 0]);
  on("skrivetoej", "Træbakke med to blækhuse", "Wooden tray with two inkwells", tray, [W - .22, T, .78], RIGHT, "HCA/XIII-85, 29 × 20 cm");
  const small = new Kit();
  small.box(.21, .018, .045, plain("#4c3a2c", .7), [-.42, .009, .1], [0, .5, 0]); small.ball(.016, plain("#7d5a4a"), [-.42, .017, .1], [2, .2, .9], [0, .5, 0]);
  small.add(new THREE.TorusGeometry(.043, .005, 8, 32), dark, [-.26, .006, .22], [1.571, 0, 0]); small.cyl(.007, .009, .1, dark, [-.33, .008, .26], [0, .5, 1.571]);
  for (const a of [.45, .62]) small.box(.17, .004, .008, M.iron, [-.4, .004, .22], [0, a, 0], 0);
  small.plate([[0, 0], [.2, .008], [.22, .018], [.19, .026], [0, .02]], .004, M.white, [.36, .004, .16], [-1.571, 0, -.35], false, .001);
  small.box(.2, .03, .04, M.silver, [.42, .015, .02], [0, -.3, 0]); small.cyl(.0035, .003, .17, M.white, [.2, .005, .14], [0, -.7, 1.571]);
  on("smaating", "Brillefoderal, forstørrelsesglas, lysesaks, papirkniv og pen", "Spectacle case, magnifying glass, candle snuffers, paper knife and pen", small, [W - .42, T, .78], RIGHT, "HCA/XIII-90, XIII-39, XIII-38-B, XIII-67, XIII-68");
  const coco = new Kit(); coco.turned([[0, 0], [.03, 0], [.03, .006], [.01, .014], [.012, .022], [.045, .05], [.05, .075], [.04, .1], [.015, .115], [.008, .13], [0, .135]], plain("#2b2320", .35, .2), [0, 0, 0]);
  on("baeger", "Bæger, formentlig Ingemanns kokosnøddebæger", "Cup, probably Ingemann's coconut cup", coco, [W - .2, T, 1.2], 0, "HCA/XIII-109(?)");
  const basket = new Kit(), wicker = cloth("#6b4a2c", "stripe", 6); basket.turned([[0, .012], [.11, .012], [.11, 0], [.115, 0], [.165, .27], [.175, .28], [.165, .285], [.155, .27], [.11, .02]], wicker, [0, 0, 0], 36);
  room.place("papirkurv", "Papirkurv", "Waste-paper basket", "source", basket, { at: [W - .38, 0, 1.72], solid: true, note: ["HCA/XIII-46", "HCA/XIII-46"] });

  // Pier glass between the windows
  const c = new Kit(); c.box(.72, .12, .36, mahogany, [0, .06, 0]); c.box(.64, .7, .3, mahogany, [0, .46, 0]); c.box(.74, .09, .38, mahogany, [0, .87, 0]); c.box(.4, .5, .01, wood("#7a3a20", .3), [0, .46, .153]);
  for (const x of [-.31, .31]) c.cyl(.027, .023, .66, dark, [x, .46, .165]);
  c.box(.52, .14, .1, mahogany, [0, .99, -.12]); c.box(.52, 1.35, .05, mahogany, [0, 1.72, -.14]); c.box(.62, .07, .13, mahogany, [0, 2.42, -.12]);
  for (const s of [-1, 1]) c.plate([[0, 0], [.26, 0], [.25, .06], [.16, .09], [.1, .16], [.04, .17], [.05, .1], [0, .08]].map(([a, b]) => [s * a!, b!] as [number, number]), .04, mahogany, [0, 2.455, -.13]);
  c.box(.37, .95, .01, new THREE.MeshStandardMaterial({ color: "#9aa6ad", roughness: .06, metalness: 1 }), [0, 1.55, -.112], [0, 0, 0], 0);
  room.place("spejl", "Konsol med spejl", "Pier glass and console", "source", c, { at: [2.27, 0, .2], solid: true, note: ["HCA/XIII-9. Brugt af Andersen hos fru Anholm, Nyhavn 67, i årene 1848–65.", "HCA/XIII-9. Used by Andersen at Mrs Anholm's, Nyhavn 67, in the years 1848–65."] });
  const top = new Kit(); top.put(bust(plain("#2a2522", .4, .3), .3), [.15, 0, .02], -.2);
  for (const [x, z] of [[-.17, .03]] as const) { top.turned([[0, 0], [.055, 0], [.055, .02], [.025, .035], [.02, .06], [.028, .1], [.016, .2], [.03, .215], [.02, .225], [.02, .25], [0, .25]], M.silver, [x, 0, z]); top.cyl(.01, .01, .03, M.white, [x, .262, z]); }
  room.place("buste1838", "Buste af H.C. Andersen, 1838, og glaslysestage", "Bust of Andersen, 1838, and glass candlestick", "source", top, { at: [2.27, .915, .22], note: ["HCA/X-B-4 og XIII-77. Busten er sandsynligvis af J.A. Jerichau.", "HCA/X-B-4 and XIII-77. The bust is probably by J.A. Jerichau."] });

  // Sofa group
  room.place("sofa", "Sofa i mahogni", "Mahogany sofa", "source", sofa(), { at: [.52, 0, 2.55], turn: LEFT, solid: true, note: ["HCA/XIII-74, med svanepuden HCA/XIII-55. Sofaen var udstillet i Chicago i 1892 og kom først hjem i 1912.", "HCA/XIII-74, with the swan cushion HCA/XIII-55. The sofa was shown in Chicago in 1892 and came home only in 1912."] });
  const stool = new Kit(); stool.box(1.35, .05, .24, mahogany, [0, .07, 0]); stool.box(1.33, .09, .23, cloth("#4c1420"), [0, .13, 0], [0, 0, 0], .04); for (const x of [-.63, .63]) for (const z of [-.09, .09]) stool.ball(.028, dark, [x, .026, z], [1, .9, 1.3]);
  room.place("fodskammel", "Lang fodskammel", "Long footstool", "source", stool, { at: [1.04, 0, 2.55], turn: LEFT, solid: true, note: ["HCA/XIII-103", "HCA/XIII-103"] });
  const t = new Kit(); { const tt = t.cyl(.645, .65, .03, mahogany, [0, .735, 0], [0, 0, 0], 64); tt.scale.z = .74; const ap = t.cyl(.6, .62, .055, mahogany, [0, .695, 0], [0, 0, 0], 64); ap.scale.z = .73; }
  t.turned([[0, .09], [.13, .09], [.14, .13], [.1, .16], [.085, .18], [.1, .2], [.075, .22], [.095, .25], [.07, .28], [.09, .31], [.065, .33], [.06, .5], [.075, .67], [0, .68]], dark, [0, 0, 0]);
  t.plate(Array.from({ length: 24 }, (_, i): [number, number] => { const a = i * Math.PI / 12, r = .16 + .22 * Math.abs(Math.cos(2 * a)) ** 3; return [Math.cos(a) * r, Math.sin(a) * r]; }), .035, dark, [0, .085, 0], [-1.571, 0, Math.PI / 4], true);
  for (let i = 0; i < 4; i++) { const a = i * 1.571 + .785; t.ball(.04, dark, [Math.cos(a) * .37, .035, -Math.sin(a) * .37], [1.6, .85, 1], [0, a, 0]); }
  room.place("bord", "Ovalt bord", "Oval table", "source", t, { at: [1.72, 0, 2.55], turn: LEFT, solid: true, note: ["HCA/XIII-3. Brugt af Andersen hos fru Anholm, Nyhavn 67, i årene 1848–65.", "HCA/XIII-3. Used by Andersen at Mrs Anholm's, Nyhavn 67, in the years 1848–65."] });
  const bowl = new Kit(); bowl.turned([[0, 0], [.075, 0], [.075, .02], [.045, .035], [.03, .05]], M.marble, [0, 0, 0]); for (const a of [0, 2.09, 4.19]) bowl.tube(Array.from({ length: 6 }, (_, i): P3 => [Math.cos(a + i * .55) * (.035 - i * .002), .04 + i * .024, Math.sin(a + i * .55) * (.035 - i * .002)]), .015, M.marble);
  bowl.turned([[0, .165], [.09, .172], [.135, .19], [.14, .21], [.12, .198], [0, .18]], M.marble, [0, 0, 0]); for (let i = 0; i < 26; i++) { const a = i * .2417; bowl.ball(.02, M.marble, [Math.cos(a) * .135, .192 + (i % 2) * .012, Math.sin(a) * .135], [1.1, 1, 1.1]); }
  on("opsats", "Hvid opsats af alabast", "White alabaster centrepiece", bowl, [1.62, .751, 2.4], 0, "HCA/1948/35");
  const folder = new Kit(); folder.box(.3, .022, .38, plain("#3a1a22", .7), [0, .011, 0]); folder.box(.29, .014, .37, M.paper, [.008, .011, 0]);
  on("brevmappe", "Brevmappe", "Letter case", folder, [1.82, .751, 2.86], .2, "HCA/XIII-26, 1865");
  for (const [i, x, z, r] of [[1, 2.06, 3.3, -2.45], [2, 2.15, 1.85, -.75]] as const) room.place(`stol${i}`, "Stol med rund ryg", "Balloon-back chair", "source", chair(dark, green, "balloon", .9), { at: [x, 0, z], turn: r, solid: true, note: ["HCA/XIII-75 og XIII-76. Udstillet i Chicago i 1892.", "HCA/XIII-75 and XIII-76. Shown in Chicago in 1892."] });
  room.place("stol3", "Stol", "Chair", "source", chair(dark, cloth("#26382a"), "rail", .92), { at: [1.05, 0, .5], turn: .4, solid: true, note: ["En af de fire stole HCA/XIII-4 til 7 fra Nyhavn 67.", "One of the four chairs HCA/XIII-4 to 7 from Nyhavn 67."] });

  // Bookcase, whatnot, child and rocking chair along the sofa wall
  const b = new Kit(), bw = .83, bh = 1.58; for (const x of [-bw / 2 + .015, bw / 2 - .015]) b.box(.03, bh - .04, .27, oak, [x, bh / 2, 0]); b.box(bw + .07, .045, .31, oak, [0, bh - .02, 0]); b.box(bw + .02, .06, .28, oak, [0, .03, 0]);
  for (const [i, y] of [.07, .37, .64, .92, 1.21].entries()) { b.box(bw - .05, .022, .25, oak, [0, y, 0]);
    if (i === 4) b.books(.76, .25, .16, [-.38, y + .011, .02], room.rnd, plain("#5b3038", .7)); else if (i === 3) { b.books(.27, .23, .17, [-.38, y + .011, .02], room.rnd); b.book(.3, .02, .2, 0, [.2, y + .022, 0]); }
    else if (i === 2) { b.books(.2, .22, .16, [-.38, y + .011, .02], room.rnd); b.books(.5, .22, .16, [-.17, y + .011, .02], room.rnd, plain("#6a2f24", .6)); } else if (i === 1) { b.books(.36, .21, .16, [-.38, y + .011, .02], room.rnd); b.books(.2, .21, .16, [.18, y + .011, .02], room.rnd); }
    else { b.books(.12, .24, .17, [.26, y + .011, .02], room.rnd); b.book(.2, .035, .15, 2, [-.18, y + .03, .02]); } }
  room.place("reol", "Gulmalet bogreol", "Bookcase, painted yellow", "source", b, { at: [.19, 0, .99], turn: LEFT, solid: true, note: ["HCA/XIII-13. Bøgerne er antydet.", "HCA/XIII-13. The books are suggested."] });
  const cup = new Kit(); cup.turned([[0, 0], [.03, 0], [.028, .01], [.042, .06], [.036, .09], [.045, .105], [.04, .105], [.03, .09], [0, .02]], M.white, [.22, 0, 0]);
  cup.tube([[-.16, .02, 0], [-.155, .08, .01], [-.17, .13, 0], [-.145, .17, 0], [-.16, .21, .01]], .011, M.iron); cup.turned([[0, 0], [.04, 0], [.03, .015], [0, .02]], M.iron, [-.16, 0, 0]); cup.turned([[0, .21], [.03, .225], [.026, .225], [0, .215]], M.iron, [-.16, 0, 0]);
  on("storkestage", "Cigarbæger og lysestage formet som en stork", "Cigar cup and candlestick shaped like a stork", cup, [.19, 1.583, .97], LEFT, "HCA/XIII-92, XIII-37");
  const e = new Kit(); for (const y of [.05, .27, .5, .74]) e.box(.5, .025, .37, dark, [0, y, 0]); for (const x of [-.22, .22]) for (const z of [-.155, .155]) e.turned(Array.from({ length: 29 }, (_, i): [number, number] => [.012 + .009 * Math.abs(Math.sin(i * .78)), i * .0264]), dark, [x, 0, z], 12);
  e.turned([[0, 0], [.028, 0], [.006, .02], [.006, .05], [.035, .08], [.037, .13]], M.glass, [-.05, .515, 0]);
  room.place("etagere", "Etagere", "Whatnot", "source", e, { at: [.27, 0, .3], turn: LEFT, solid: true, note: ["HCA/XIII-12. Fødselsdagsgave, 1871.", "HCA/XIII-12. Birthday present, 1871."] });
  const gs = new Kit(); gs.box(.3, .035, .17, M.marble, [0, .018, 0]);
  for (const s of [-1, 1]) { const f = new Kit(), q = plain("#d3cec1", .6); for (const x of [-.022, .022]) f.cyl(.018, .023, .19, q, [x, .1, 0]); f.turned([[.066, .08], [.058, .2], [.05, .27], [.058, .33], [.045, .37], [.018, .385]], q, [0, 0, 0]).scale.z = .72; f.ball(.028, q, [0, .42, 0], [.9, 1.2, 1]); f.tube([[s * .052, .35, 0], [s * .078, .27, .01], [s * .06, .2, .04]], .014, q); f.tube([[-s * .052, .35, 0], [-s * .072, .28, .025], [-s * .085, .25, .045]], .014, q); gs.put(f, [s * .074, .035, 0], s * .12); }
  on("goetheschiller", "Goethe og Schiller, statuette efter Ernst Rietschel", "Goethe and Schiller, statuette after Ernst Rietschel", gs, [.27, .753, .3], LEFT, "HCA/1961/36, 1859");
  const tb = new Kit(); tb.box(.68, .03, .4, M.marble, [0, .685, 0]); tb.box(.64, .05, .36, dark, [0, .645, 0]); for (const x of [-.29, .29]) for (const z of [-.15, .15]) tb.cyl(.013, .018, .62, dark, [x, .31, z]); tb.box(.58, .02, .02, dark, [0, .2, 0]); for (const x of [-.29, .29]) tb.box(.02, .02, .3, dark, [x, .2, 0]);
  { const q = M.marble, y = .7; tb.box(.52, .06, .28, q, [0, y + .03, 0], [0, 0, 0], .025); tb.ball(.09, q, [-.02, y + .13, 0], [1.7, .85, 1]); tb.ball(.075, q, [-.21, y + .15, .02], [1, .95, .95]); for (const s of [-1, 1]) { tb.tube([[-.1, y + .17, s * .06], [-.02, y + .24, s * .05], [.05, y + .29, s * .02]], .02, q); tb.tube([[.1, y + .13, s * .05], [.19, y + .22, s * .06], [.1, y + .27, s * .035], [.06, y + .31, s * .03]], .027, q); } }
  room.place("dreng", "”Lille dreng der leger med sin fod”, skulptur af G.C. Freund", "“Little boy playing with his foot”, sculpture by G.C. Freund", "source", tb, { at: [.3, 0, 4.05], turn: LEFT, solid: true, note: ["HCA/XIII-110", "HCA/XIII-110"] });
  const r = new Kit(), seat = cloth("#6b5a38", "damask", 2), iron = plain("#4a4034", .45, .6);
  { const line: [number, number][] = [[.42, .3], [.36, .42], [.2, .4], [0, .34], [-.14, .37], [-.24, .52], [-.33, .75], [-.44, 1.06]], pts = new THREE.CatmullRomCurve3(line.map(([z, y]) => new THREE.Vector3(0, y, z))).getPoints(50), g = new THREE.PlaneGeometry(.56, 1, 4, 50), p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) { const q = pts[Math.floor(i / 5)]!; p.setXYZ(i, p.getX(i), q.y, q.z); } g.computeVertexNormals(); r.add(g, seat);
    for (const s of [-1, 1]) { r.tube([[s * .3, 1.08, -.45], [s * .3, .74, -.34], [s * .3, .5, -.25], [s * .3, .35, -.12], [s * .3, .33, .05], [s * .3, .41, .22], [s * .3, .4, .38], [s * .3, .2, .42], [s * .3, .07, .3]], .012, iron); r.tube([[s * .3, .75, -.34], [s * .33, .72, -.1], [s * .33, .66, .15], [s * .32, .5, .33], [s * .3, .4, .38]], .011, iron); r.tube([[s * .3, .13, -.66], [s * .3, .035, -.35], [s * .3, .012, 0], [s * .3, .035, .3], [s * .3, .1, .55]], .013, iron); r.tube([[s * .3, .33, .02], [s * .3, .15, -.1], [s * .3, .03, -.3]], .011, iron); r.add(new THREE.CapsuleGeometry(.036, .2, 6, 14), seat, [s * .33, .72, 0], [1.4, 0, 0]); }
    for (const [y, z] of [[1.08, -.45], [.13, -.66], [.1, .55]] as const) r.cyl(.009, .009, .6, iron, [0, y, z], [0, 0, 1.571]); for (let i = 0; i < 28; i++) r.cyl(.004, .006, .11, plain("#6d5227"), [-.27 + i * .02, .25, .42], [0, 0, 0], 6); }
  room.place("gyngestol", "Gyngestol", "Rocking chair", "source", r, { at: [1.02, 0, 4.72], turn: 1.05, solid: true, note: ["HCA/XIII-14. Fødselsdagsgave, 1859; betrækket er fra 1872.", "HCA/XIII-14. Birthday present, 1859; the cover is from 1872."] });

  // Folding screen in the corner
  const sc = new Kit(), collage = (seed: number) => new THREE.MeshStandardMaterial({ roughness: .8, map: painted(256, 640, (c, q) => { c.fillStyle = "#4b3f2c"; c.fillRect(0, 0, 256, 640); const cs = ["#8a7449", "#5a4a30", "#a48c5a", "#3c3a2c", "#7b4a33", "#6e6d4a", "#b39d6c"]; for (let i = 0; i < 420; i++) { c.fillStyle = cs[Math.floor(q() * 7)]!; c.globalAlpha = .35 + q() * .4; c.beginPath(); c.ellipse(q() * 256, q() * 640, 6 + q() * 26, 6 + q() * 20, q() * 3, 0, 7); c.fill(); } }, undefined, seed) });
  for (const [i, x] of [-.735, -.245, .245, .735].entries()) { const p = new Kit(), sh: [number, number][] = [[-.235, 0], [.235, 0], [.235, 1.42], [.2, 1.5], [.12, 1.54], [-.12, 1.54], [-.2, 1.5], [-.235, 1.42]]; p.plate(sh, .02, oak); p.box(.41, 1.4, .026, collage(5 + i * 7), [0, .76, 0], [0, 0, 0], 0); sc.put(p, [x * .93, 0, i % 2 ? .06 : -.06], i % 2 ? .38 : -.38); }
  room.place("skaerm", "Skærmbræt", "Folding screen", "source", sc, { at: [1.02, 0, 5.74], turn: Math.PI, solid: true, note: ["Udklipsskærm af grevinde Wanda Danneskiold-Samsøe, 1873. Motiverne er kun antydet; pladsen ved endevæggen er skønnet.", "Screen with cut-outs by Countess Wanda Danneskiold-Samsøe, 1873. The motifs are only suggested; its place by the end wall is estimated."] });

  // Buffet on the door wall
  const bf = new Kit(), flame = wood("#7c3a1c", .3); bf.box(1.02, .92, .46, mahogany, [0, .53, -.05]); bf.box(1.06, .03, .5, mahogany, [0, 1, -.04]); bf.box(1.02, .13, .03, mahogany, [0, 1.07, -.28]); bf.box(.9, .11, .02, flame, [0, .9, .185]);
  for (const x of [-.225, .225]) { bf.box(.4, .62, .02, flame, [x, .47, .185]); bf.ball(.014, dark, [x, .9, .2]); }
  for (const s of [-1, 1]) { const x = s * .765; bf.box(.47, .08, .59, mahogany, [x, .1, 0]); bf.box(.44, .93, .55, mahogany, [x, .58, 0]); bf.box(.3, .6, .02, flame, [x, .5, .28]); bf.box(.38, .1, .02, flame, [x, .95, .28]); bf.box(.5, .035, .6, mahogany, [x, 1.055, 0]);
    bf.turned([[.33, 0], [.31, .03], [.25, .06], [.24, .085], [0, .085]], mahogany, [x, 1.072, 0], 4).rotation.y = .785; for (const a of [-.19, .19]) for (const z of [-.24, .24]) bf.turned([[.014, 0], [.02, .01], [.014, .03], [.026, .045], [.02, .06]], dark, [x + a, 0, z], 12); }
  room.place("buffet", "Buffet", "Sideboard", "source", bf, { at: [W - .36, 0, 4.83], turn: RIGHT, solid: true, note: ["HCA/XIII-1. Andersen brugte den som skrivebord, mens han boede hos fru Anholm, Nyhavn 67, i årene 1848–65.", "HCA/XIII-1. Andersen used it as a desk while he lived at Mrs Anholm's, Nyhavn 67, in the years 1848–65."] });
  // Seen from the room, left on the buffet is towards the windows (-x here)
  on("durham", "Buste af H.C. Andersen af Joseph Durham, 1847", "Bust of Andersen by Joseph Durham, 1847", bust(plain("#b98f70", .75), .52), [W - .36, 1.157, 5.52], RIGHT, "HCA/X-B-1");
  const bt = new Kit(), blue = plain("#4d86c9", .2), milk = new THREE.MeshStandardMaterial({ color: "#dfeaf2", roughness: .15, transparent: true, opacity: .88 });
  { const v: [number, number][] = [[0, 0], [.035, 0], [.032, .012], [.02, .03], [.045, .1], [.047, .14], [.028, .2], [.026, .225], [.048, .245], [.044, .245], [.02, .225]]; bt.turned(v, M.white, [-.27, 0, -.1]); bt.turned(v, M.white, [.32, 0, -.1]); }
  bt.turned([[0, .004], [.12, .006], [.145, .014], [.143, .018], [0, .01]], milk, [-.27, 0, .08]); bt.turned([[0, .012], [.035, .012], [.05, .06], [.04, .11], [.014, .15], [.016, .19], [.024, .2]], milk, [-.3, 0, .06]); bt.ball(.018, milk, [-.3, .225, .06], [.8, 1.6, .8]); bt.tube([[-.285, .19, .06], [-.24, .185, .06], [-.245, .13, .06], [-.262, .08, .06]], .008, blue); for (const [x, z] of [[-.2, .07], [-.29, .15]] as const) { bt.turned([[0, .012], [.03, .012], [.036, .075], [.033, .075], [.028, .018]], milk, [x, 0, z]); bt.add(new THREE.TorusGeometry(.034, .004, 6, 24), blue, [x, .045, z], [1.571, 0, 0]); }
  { const p = new Kit(); p.box(.36, .27, .022, M.black, [0, .135, 0]); const o = p.add(new THREE.CircleGeometry(.1, 40), plain("#a39c8f", .5), [0, .14, .0125]); o.scale.x = 1.15; bt.put(p, [.04, .01, -.13]); p.g.rotation.x = -.5; }
  bt.turned([[0, 0], [.036, 0], [.04, .05], [.034, .078], [0, .084]], plain("#b8925a", .8), [.4, 0, .1]); bt.ball(.01, plain("#b8925a", .8), [.4, .09, .1]); bt.tube([[.365, .03, .1], [.34, .045, .1], [.325, .075, .1]], .008, plain("#b8925a", .8)); bt.tube([[.435, .065, .1], [.465, .06, .1], [.46, .03, .1], [.437, .02, .1]], .006, plain("#b8925a", .8));
  on("glas", "Glasbakke med karaffel, to vaser, læsepult og tepotte", "Glass tray with carafe, two vases, reading stand and teapot", bt, [W - .36, 1.016, 4.83], RIGHT, "HCA/XIII-105, XIII-98, XIII-41, 1951/87");
  const lp = new Kit(); { const p = new Kit(); p.plate([[-.2, 0], [.2, 0], [.21, .1], [.19, .24], [.1, .27], [0, .25], [-.1, .27], [-.19, .24], [-.21, .1]], .014, dark); const o = p.add(new THREE.CircleGeometry(.07, 32), M.paper, [0, .13, .014]); o.scale.x = 1.4; lp.put(p, [0, 0, -.08]); p.g.rotation.x = -.4; } lp.turned([[0, 0], [.06, .006], [.07, .012], [.03, .01], [.035, .03], [.045, .055], [.042, .055], [0, .015]], M.white, [-.02, 0, .13]);
  on("loevpult", "Læsepult udskåret som egeløv og kop med Kongens Nytorv", "Reading stand carved as oak leaves and cup with Kongens Nytorv", lp, [W - .36, 1.157, 4.08], RIGHT, "HCA/XIII-40, XIII-99");
  const wallThings = new Kit(); wallThings.box(.1, 1.12, .008, cloth("#7ba39b", "damask", 1), [0, 0, .01]); wallThings.add(new THREE.TorusGeometry(.03, .007, 8, 24), M.brass, [0, -.6, .015]); wallThings.box(.09, .24, .01, plain("#4a4a38"), [.2, -.18, .01], [0, 0, 0], .003); wallThings.box(.02, .16, .006, M.silver, [.2, -.18, .018]);
  room.place("klokkestreng", "Klokkestreng og broderet termometer", "Bell pull and embroidered thermometer", "source", wallThings, { at: [W - .008, 1.79, 3.83], turn: RIGHT, note: ["HCA/XIII-101, XIII-69", "HCA/XIII-101, XIII-69"] });
  const sills = new Kit(); sills.turned([[0, 0], [.03, 0], [.015, .02], [.04, .08], [.03, .13], [.045, .16], [.04, .16], [0, .1]], plain("#231c18", .4), [1.65, .948, .04]); sills.turned([[0, 0], [.03, 0], [.045, .05], [.04, .05], [0, .01]], M.white, [2.93, .948, .04]); sills.turned([[0, 0], [.025, 0], [.02, .03], [.03, .1], [.026, .1], [0, .02]], M.glass, [3.4, .948, .04], 6);
  room.place("karm", "Vaser og kop i vindueskarmen", "Vases and cup on the window sills", "source", sills, { note: ["Bl.a. HCA/1970/339 og A-240, som stod i Andersens stue i Nyhavn 18.", "Among them HCA/1970/339 and A-240, which stood in Andersen's room at Nyhavn 18."] });
}

export const nyhavn: RoomDef = {
  id: "nyhavn",
  title: { da: "Nyhavnsstuen", en: "The Nyhavn room" },
  place: { da: "København, Nyhavn", en: "Copenhagen, Nyhavn" },
  intro: [
    { da: "Stuen er bygget efter museets fotografier af Nyhavnsstuen. Her er H.C. Andersens ejendele fra flere boliger samlet, blandt andet Nyhavn 67, hvor han boede med afbrydelser 1848–65, og Nyhavn 18. Rummet viser altså ikke én bestemt dag i hans liv.", en: "The room is modelled on the museum's photographs of its Nyhavn room. It brings together Andersen's belongings from several homes, among them Nyhavn 67, where he lived with interruptions 1848–65, and Nyhavn 18. It does not show one particular day in his life." },
    { da: "Billeder og bøger er kun antydet. Rummets mål er beregnet ud fra skrivebordet, som er 131 cm bredt.", en: "Pictures and books are only suggested. The size of the room is calculated from the desk, which is 131 cm wide." },
  ],
  sources: [{ da: "Museum Odense, HCA X, ”Nyhavnsstuen”, og museets genstandssider for HCA/XIII-10 og XIII-85.", en: "Museum Odense, HCA X, “Nyhavnsstuen”, and the museum's object pages for HCA/XIII-10 and XIII-85." }],
  pictures: { photos: roomPhotos, shown: false, credit: { da: "Fotos: Museum Odense. Billederne hentes fra museets egen server.", en: "Photos: Museum Odense. The pictures are loaded from the museum's own server." } },
  photos: (thing) => photosOf(thing.id, thing.label),
  size: { w: W, l: L, h: H },
  start: { at: [2.55, 1.62, 5.3], look: [2.15, 1.25, .4] },
  source: { at: [1.97, 1.2, 5.85], look: [1.97, 1.2, 0], fov: 73, label: { da: "Som museets foto", en: "As in the museum's photo" } },
  desk: { at: [W - 1.0, 1.42, .84], look: [W - .4, .75, .8] },
  manuscript: { url: "manuscripts/iisjomfruen/manuscript.json", at: [W - .5, .752, .78], turn: -Math.PI / 2, note: {
    da: "”Iisjomfruen” er ikke skrevet ved dette bord. Kladden blev til i Brunnen, Maxen og Sorø i sommeren 1861, og Andersen fik først bordet flere år senere.", en: "“Iisjomfruen” was not written at this desk. The draft came about in Brunnen, Maxen and Sorø in the summer of 1861, and Andersen was given the desk only years later." } },
  build(room) {
    shell(room); pictures(room); furniture(room);
    room.lights.add(new THREE.HemisphereLight("#f3f1ec", "#a07a52", .85));
    room.sun("#fff1da", 1.7, [6.2, 6.4, -8], [1.9, .6, 1.8], 7);
    room.glow("#fff3e2", 5, [W / 2, 2.55, 3.4], true); room.glow("#eaf0f5", 2.2, [1.29, 1.9, .5]); room.glow("#eaf0f5", 2.2, [3.0, 1.9, .6]);
  },
};
