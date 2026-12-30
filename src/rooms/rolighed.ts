import * as THREE from "three";
import { chair, cloth, inkSet, Kit, lace, M, painted, plain, wood, type Room } from "./kit";
import type { P3, RoomDef } from "./types";

/*
 * Everything was read off the woodcut in Illustreret Tidende, 15 August 1875. Its perspective has one vanishing
 * point, at (626, 510) in a copy 2000 px wide. With the desk set to 75 cm the eye is 1.73 m above the floor and
 * the wall with the balcony door is 2.7 m high up to the cornice. How far away that wall is cannot be told from
 * the drawing; the distance assumes a horizontal angle of view of 48 degrees.
 */
const W = 3.42, L = 6.1, H = 2.92, CORNICE = 2.7, EYE: P3 = [1.07, 1.73, 5.81];
const N0 = .62, N1 = 2.72, DEEP = .48, HEAD = 2.48;      // the bay with the windows
const RIGHT = -Math.PI / 2, LEFT = Math.PI / 2;

const mahogany = wood("#4d2114"), dark = wood("#301610"), trim = plain("#e4dfd2", .65), panel = plain("#5c594d", .75), pale = wood("#b3a48c"), top = wood("#94816a");
// The texture is laid out in metres (see `metric`), so the streaks are the same size on every wall
const wallpaper = (ground: string) => new THREE.MeshStandardMaterial({ roughness: .95, map: painted(1024, 1024, (c, r) => { c.fillStyle = ground; c.fillRect(0, 0, 1024, 1024); for (let i = 0; i < 6000; i++) { c.fillStyle = r() > .5 ? "rgba(255,255,240,.07)" : "rgba(50,55,35,.07)"; c.fillRect(r() * 1024, r() * 1024, 2, 8 + r() * 20); } }, [1 / 1.2, 1 / 1.2]) });
/** Gives a box texture coordinates in metres instead of 0 to 1 on each face. */
const metric = (m: THREE.Mesh) => {
  const { width: w, height: h, depth: d } = (m.geometry as THREE.BoxGeometry).parameters, uv = m.geometry.getAttribute("uv"), face = [[d, h], [d, h], [w, d], [w, d], [w, h], [w, h]];
  for (let i = 0; i < uv.count; i++) { const [a, b] = face[Math.floor(i / 4)]!; uv.setXY(i, uv.getX(i) * a!, uv.getY(i) * b!); }
  return m;
};
// The woodcut has the wall with the desk in the light and the other two in shade
const paper = wallpaper("#8b8d7a"), light = wallpaper("#b4b7a0");
const deep = cloth("#84524f", "damask", 2);

function shell(room: Room): void {
  const k = new Kit(), t = .15;
  metric(k.box(t, H, L, paper, [-t / 2, H / 2, L / 2], [0, 0, 0], 0)); metric(k.box(t, H, L, light, [W + t / 2, H / 2, L / 2], [0, 0, 0], 0));
  metric(k.box(N0, H, t, paper, [N0 / 2, H / 2, -t / 2], [0, 0, 0], 0)); metric(k.box(W - N1, H, t, paper, [(W + N1) / 2, H / 2, -t / 2], [0, 0, 0], 0));
  metric(k.box(N1 - N0, H - HEAD, t, paper, [(N0 + N1) / 2, (H + HEAD) / 2, -t / 2], [0, 0, 0], 0));
  k.box(W, .14, .03, trim, [W / 2, .07, 0], [0, 0, 0], .004).visible = false;
  for (const [a, b] of [[0, N0], [N1, W]] as const) k.box(b - a, .16, .03, panel, [(a + b) / 2, .08, .012]);
  for (const x of [0, W]) k.box(.03, .16, L, panel, [x, .08, L / 2]);
  room.place("walls", "Vægge", "Walls", "source", k, { note: ["Højde og bredde er beregnet ud fra træsnittets perspektiv. Rummet er holdt i gråt som træsnittet.", "Height and width are calculated from the perspective of the woodcut. The room is kept in grey like the woodcut."] });

  // Bright field on the walls to the left of the window
  const ray = (w: number, h: number, shape: [number, number][], bars: [number, number, number, number][]) => new THREE.MeshBasicMaterial({ color: "#f3efe4", transparent: true, depthWrite: false, opacity: .62, alphaMap: painted(256, 256, (g) => {
    g.fillStyle = "#000"; g.fillRect(0, 0, 256, 256); const P = ([x, y]: [number, number]) => [x / w * 256, (1 - y / h) * 256] as const;
    g.filter = "blur(3px)"; g.fillStyle = "#fff"; g.beginPath(); for (const q of shape) g.lineTo(...P(q)); g.fill();
    g.strokeStyle = "rgba(0,0,0,.55)"; g.lineWidth = 7; for (const [x0, y0, x1, y1] of bars) { g.beginPath(); g.moveTo(...P([x0, y0])); g.lineTo(...P([x1, y1])); g.stroke(); } g.filter = "none";
  }) });
  const sunny = new Kit(), pane = (w: number, h: number, m: THREE.Material, at: P3, turn: number) => { const q = sunny.add(new THREE.PlaneGeometry(w, h), m, at, [0, turn, 0]); q.castShadow = q.receiveShadow = false; q.raycast = () => {}; };
  pane(N0, 1.9, ray(N0, 1.9, [[N0, 1.8], [0, 1.26], [0, .3], [N0, 1]], [[0, .62], [0, .92]].map(([, y]) => [0, y! - .1, N0, y! + .44])), [N0 / 2, 1.15, .004], 0);
  pane(2, 1.4, ray(2, 1.4, [[2, 1.26], [.15, .86], [.15, 0], [2, 0]], [[2, .82, .2, .42], [2, .52, .2, .12]]), [.004, 1.15 - .25, 1], LEFT);
  room.place("sunlight", "Solstråler på væggen", "Sunbeams on the wall", "source", sunny);

  const c = new Kit(), frieze = new THREE.MeshStandardMaterial({ roughness: .9, map: painted(512, 64, (g, r) => { g.fillStyle = "#cfc9b4"; g.fillRect(0, 0, 512, 64); g.strokeStyle = "#8f8a70"; g.lineWidth = 3; g.beginPath(); for (let x = 0; x <= 512; x += 4) g.lineTo(x, 32 + Math.sin(x * .0982) * 11); g.stroke(); for (let x = 8; x < 512; x += 16) { const y = 32 + Math.sin(x * .0982) * 11, s = x % 32 ? 1 : -1; g.fillStyle = r() > .5 ? "#8c8b68" : "#a19c79"; g.beginPath(); g.ellipse(x, y + s * 11, 9, 5, s * .8, 0, 7); g.fill(); } }, [3, 1]) });
  k.g.updateMatrixWorld();
  for (const [len, at, turn] of [[W, [W / 2, 0, 0], 0], [L, [0, 0, L / 2], LEFT], [L, [W, 0, L / 2], RIGHT], [W, [W / 2, 0, L], Math.PI]] as [number, P3, number][]) {
    const s = new Kit(); s.box(len, .035, .05, trim, [0, CORNICE + .015, .02]); s.box(len, .12, .02, frieze, [0, CORNICE + .1, .055], [.35, 0, 0], 0); s.box(len, .05, .13, trim, [0, CORNICE + .19, .06]); c.put(s, at, turn);
  }
  c.box(W + .3, .1, L + .3, plain("#d8d5c8", .95), [W / 2, H + .05, L / 2], [0, 0, 0], 0);
  room.place("cornice", "Loft og gesims med bladfrise", "Ceiling and cornice with leaf frieze", "source", c);

  const e = new Kit(); metric(e.box(W, H, t, paper, [W / 2, H / 2, L + t / 2], [0, 0, 0], 0)); e.box(.96, 2.16, .06, trim, [1.8, 1.08, L]); e.box(.8, 2.04, .06, panel, [1.8, 1.02, L - .02]); for (const y of [.5, 1.45]) e.box(.56, .72, .04, panel, [1.8, y, L - .05], [0, 0, 0], .012); e.ball(.028, M.brass, [2.12, 1.02, L - .09]);
  room.place("end", "Bagvæg med dør", "Rear wall with door", "guess", e, { note: ["Træsnittet viser ikke væggen bag beskueren. Døren er gættet.", "The woodcut does not show the wall behind the viewer. The door is a guess."] });

  const planks = painted(512, 512, (g, r) => { for (let i = 0; i < 4; i++) { g.fillStyle = ["#8d6b45", "#85623d", "#94724b", "#805d3a"][i]!; g.fillRect(0, i * 128, 512, 128); for (let j = 0; j < 60; j++) { g.strokeStyle = `rgba(50,28,8,${.05 + r() * .12})`; const y = i * 128 + r() * 128; g.beginPath(); g.moveTo(0, y); g.bezierCurveTo(170, y + r() * 8, 340, y - r() * 8, 512, y); g.stroke(); } g.fillStyle = "rgba(25,12,4,.75)"; g.fillRect(0, i * 128, 512, 3); } }, [1.6, 7]);
  const f = new Kit(); f.box(W, .1, L + DEEP, new THREE.MeshStandardMaterial({ map: planks, roughness: .6 }), [W / 2, -.05, (L - DEEP) / 2], [0, 0, 0], 0);
  room.place("floor", "Bræddegulv", "Boarded floor", "source", f);

  // Bay: two windows with panelled parapet, balcony door between them
  const b = new Kit(), z = -DEEP, sill = .85;
  for (const [x, s] of [[N0, -1], [N1, 1]] as const) b.box(.1, HEAD, DEEP, trim, [x + s * .05, HEAD / 2, z / 2], [0, 0, 0], 0);
  b.box(N1 - N0 + .2, .1, DEEP, trim, [(N0 + N1) / 2, HEAD + .05, z / 2 - .02], [0, 0, 0], 0);
  for (const [x0, x1, open] of [[N0, 1.2, false], [2.11, N1, true]] as const) {
    const m = (x0 + x1) / 2, w = x1 - x0;
    b.box(w, sill, .1, panel, [m, sill / 2, z]); b.box(w - .16, .56, .03, panel, [m, .42, z + .05], [0, 0, 0], .01); b.box(w + .02, .035, .24, trim, [m, sill, z + .06]);
    for (const x of [x0 + .03, x1 - .03]) b.box(.06, HEAD - sill, .08, trim, [x, (HEAD + sill) / 2, z]); b.box(w, .05, .08, trim, [m, HEAD - .025, z]);
    const sash = new Kit(), sw = w - .12; for (const x of [.02, sw - .02]) sash.box(.04, 1.5, .035, trim, [x, .75, 0]); for (const y of [.02, .93, 1.48]) sash.box(sw, .04, .035, trim, [sw / 2, y, 0]);
    b.put(sash, [open ? x1 - .06 : x0 + .06, sill + .05, z + .02], open ? Math.PI - 1.05 : 0);
  }
  for (const x of [1.225, 2.085]) b.box(.055, HEAD, .11, mahogany, [x, HEAD / 2, z]); b.box(.9, .06, .1, trim, [1.655, HEAD - .03, z]);
  const rail = plain("#e8e4d8", .5); b.box(.9, .03, .03, rail, [1.655, .96, z - .5]); b.box(.9, .02, .02, rail, [1.655, .12, z - .5]); for (let i = 0; i < 6; i++) { const x = 1.28 + i * .15; b.tube([[x - .06, .9, z - .5], [x, .82, z - .5], [x + .045, .72, z - .5], [x, .64, z - .5], [x - .04, .56, z - .5], [x, .44, z - .5], [x + .05, .3, z - .5], [x, .14, z - .5]], .006, rail); b.cyl(.006, .006, .84, rail, [x + .075, .54, z - .5]); } b.box(1.3, .1, .6, plain("#8d8778"), [1.655, -.06, z - .32]);
  room.place("windows", "Altandør og vinduer", "Balcony door and windows", "source", b);

  const cur = new Kit(), l = lace(), valance = plain("#8f8572", .7); cur.box(2.18, .13, .16, valance, [1.633, 2.45, .1]); cur.box(2.24, .03, .19, valance, [1.633, 2.53, .1]);
  for (const [x, w, d] of [[.86, .72, .42], [1.65, .92, .46], [2.42, .74, .42]] as const) {
    const g = new THREE.PlaneGeometry(w, 1, 40, 16), p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) { const u = p.getX(i) / w * 2, v = .5 - p.getY(i); p.setXYZ(i, p.getX(i), -v * (.12 + d * (1 - u * u)), .012 * Math.sin(v * 22 + u * u * 5)); } g.computeVertexNormals(); cur.add(g, l, [x, 2.4, .1]).castShadow = false;
  }
  for (const [x, s] of [[.55, 1], [2.71, -1]] as const) { const g = new THREE.PlaneGeometry(1, 1, 24, 16), p = g.getAttribute("position"); for (let i = 0; i < p.count; i++) { const u = p.getX(i) + .5, v = .5 - p.getY(i); p.setXYZ(i, s * u * .3, -v * (.86 - u * .55), Math.sin(u * 26) * .018); } g.computeVertexNormals(); cur.add(g, l, [x, 2.4, .12]).castShadow = false; }
  room.place("curtains", "Gardinkappe og ophængte blonder", "Pelmet and draped lace", "source", cur);

  const sea = painted(2048, 1024, (g, r) => {
    const s = g.createLinearGradient(0, 0, 0, 560); s.addColorStop(0, "#b9cbd6"); s.addColorStop(1, "#ece6d6"); g.fillStyle = s; g.fillRect(0, 0, 2048, 560);
    const w = g.createLinearGradient(0, 560, 0, 830); w.addColorStop(0, "#a9bfc6"); w.addColorStop(1, "#7f9ea6"); g.fillStyle = w; g.fillRect(0, 560, 2048, 280);
    g.fillStyle = "#8d9a92"; for (let x = 1165; x < 1500; x += 6) g.fillRect(x, 556 - r() * 9 * Math.sin((x - 1165) / 107), 7, 12);
    g.fillStyle = "rgba(255,255,255,.22)"; for (let i = 0; i < 260; i++) g.fillRect(r() * 2048, 570 + r() * 250, 15 + r() * 50, 1.5);
    const ship = (x: number, y: number, q: number, c: string) => { g.fillStyle = "#4a443c"; g.fillRect(x - 11 * q, y, 24 * q, 4 * q); g.fillStyle = c; g.beginPath(); g.moveTo(x, y - 34 * q); g.lineTo(x + 13 * q, y - 2 * q); g.lineTo(x, y - 2 * q); g.fill(); g.beginPath(); g.moveTo(x - 2 * q, y - 28 * q); g.lineTo(x - 12 * q, y - 2 * q); g.lineTo(x - 2 * q, y - 2 * q); g.fill(); };
    ship(1140, 596, 1, "#f1ece0"); ship(1085, 574, .6, "#e6e0d0"); g.fillStyle = "#4d4a44"; g.fillRect(1030, 566, 26, 4); g.fillRect(1042, 556, 3, 10); g.fillStyle = "rgba(90,90,90,.28)"; for (let i = 0; i < 12; i++) { g.beginPath(); g.arc(1044 + i * 1.5, 552 - i * 6, 2 + i * .5, 0, 7); g.fill(); }
    g.fillStyle = "#8c9468"; g.beginPath(); g.moveTo(0, 640); g.bezierCurveTo(500, 620, 900, 630, 1010, 648); g.bezierCurveTo(1090, 664, 1120, 706, 1300, 716); g.bezierCurveTo(1500, 728, 1800, 720, 2048, 700); g.lineTo(2048, 1024); g.lineTo(0, 1024); g.fill();
    for (const [x, y, n, sp] of [[380, 560, 900, 230], [880, 610, 420, 90], [1400, 570, 420, 100], [1760, 560, 800, 200]] as const) for (let i = 0; i < n; i++) { g.fillStyle = ["#4d6038", "#5e7244", "#3f5230", "#788a55"][Math.floor(r() * 4)]!; g.beginPath(); g.ellipse(x + (r() + r() - 1) * sp, y + (r() + r() - 1) * sp * .8 + 90, 6 + r() * 12, 4 + r() * 8, r() * 3, 0, 7); g.fill(); }
  });
  const v = new Kit(), pl = v.add(new THREE.PlaneGeometry(18, 9), new THREE.MeshBasicMaterial({ map: sea }), [1.7, 2.02, -9]); pl.castShadow = pl.receiveShadow = false;
  room.place("outside", "Udsigt over Øresund", "View over the Sound", "source", v, { note: ["Skibe, kyst og træer efter træsnittet, frit gengivet.", "Ships, coast and trees after the woodcut, freely rendered."] });
}

/** A newspaper lying on the round table (radius R, height TH) with its lower end over the edge, along the folds of the cloth. */
function newspaper(R: number, TH: number): Kit {
  const front = painted(768, 1024, (g, r) => {
    g.fillStyle = "#e6dfca"; g.fillRect(0, 0, 768, 1024); g.fillStyle = g.strokeStyle = "#1d1a16"; g.textAlign = "center";
    g.font = "bold 76px Georgia, 'Times New Roman', serif"; g.fillText("Illustreret Tidende", 384, 100, 720); g.fillRect(28, 126, 712, 5); g.fillRect(28, 138, 712, 2);
    g.lineWidth = 3; g.strokeRect(210, 170, 348, 250); g.globalAlpha = .45; for (let i = 0; i < 240; i++) g.fillRect(216 + r() * 310, 176 + r() * 232, 6 + r() * 26, 3);
    g.globalAlpha = .6; for (const x of [36, 280, 524]) for (let y = 180; y < 990; y += 15) if (x !== 280 || y > 440) g.fillRect(x, y, 208 - (r() < .12 ? r() * 120 : 0), 5);
  });
  const w = .27, d = .37, turn = -.34, cx = -.01, cz = .38, top = TH + .012;
  const g = new THREE.PlaneGeometry(w, d, 40, 60), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) {
    const px = p.getX(i), pz = -p.getY(i), x = cx + px * Math.cos(turn) + pz * Math.sin(turn), z = cz - px * Math.sin(turn) + pz * Math.cos(turn);
    const rho = Math.hypot(x, z), a = Math.atan2(z, x), drop = rho - R;
    if (drop <= 0) { p.setXYZ(i, x, top, z); continue; }
    const corner = Math.abs(Math.sin(2 * a)) ** 4, v = drop / (.43 + .24 * corner), out = R + v * (.05 + .035 * Math.sin(a * 11) * v + .2 * corner * v) + .007;
    p.setXYZ(i, Math.cos(a) * out, top - drop, Math.sin(a) * out);
  }
  g.computeVertexNormals();
  const k = new Kit(); k.add(g, new THREE.MeshStandardMaterial({ map: front, roughness: .95, side: THREE.DoubleSide }));
  return k;
}

function furniture(room: Room): void {
  const rug = new Kit(), rm = painted(512, 768, (g, r) => { g.fillStyle = "#4e2a2a"; g.fillRect(0, 0, 512, 768); g.fillStyle = "#2f3a34"; g.fillRect(22, 22, 468, 724); g.fillStyle = "#6a3a33"; g.fillRect(84, 84, 344, 600); for (let i = 0; i < 520; i++) { const e = i % 2, x = e ? 100 + r() * 312 : r() > .5 ? 30 + r() * 46 : 436 + r() * 46, y = e ? 100 + r() * 568 : 30 + r() * 708; g.fillStyle = ["#a98a55", "#87908a", "#b56f55", "#c9b48a"][Math.floor(r() * 4)]!; g.globalAlpha = .55; g.beginPath(); g.ellipse(x, y, 3 + r() * 8, 2 + r() * 5, r() * 3, 0, 7); g.fill(); } });
  rug.box(1.85, .012, 2.7, new THREE.MeshStandardMaterial({ map: rm, roughness: 1 }), [1.02, .006, 2.55], [0, 0, 0], 0);
  room.place("rug", "Tæppe", "Rug", "source", rug);

  // Round table with cloth
  const t = new Kit(), border = painted(1024, 256, (g, r) => { g.fillStyle = "#3f2b3a"; g.fillRect(0, 0, 1024, 256); for (let i = 0; i < 34; i++) { const x = i * 30 + 15, y = 205 + Math.sin(i * 1.7) * 14; for (let k = 0; k < 7; k++) { g.fillStyle = ["#7d6266", "#67705a", "#85735a"][i % 3]!; g.beginPath(); g.ellipse(x + Math.cos(k * .9) * 11, y + Math.sin(k * .9) * 11, 7, 4, k * .9, 0, 7); g.fill(); } } g.fillStyle = "rgba(255,255,255,.03)"; for (let i = 0; i < 2000; i++) g.fillRect(r() * 1024, r() * 256, 3, 1); g.strokeStyle = "#75634c"; g.lineWidth = 3; g.strokeRect(-9, 172, 1042, 1); g.strokeRect(-9, 244, 1042, 1); });
  const R = .5, TH = .8, g = new THREE.CylinderGeometry(1, 1, 1, 160, 24, true), p = g.getAttribute("position");
  for (let i = 0; i < p.count; i++) { const a = Math.atan2(p.getZ(i), p.getX(i)), v = .5 - p.getY(i), corner = Math.abs(Math.sin(2 * a)) ** 4, rr = R + v * (.05 + .035 * Math.sin(a * 11) * v + .2 * corner * v); p.setXYZ(i, Math.cos(a) * rr, -v * (.43 + .24 * corner), Math.sin(a) * rr); }
  g.computeVertexNormals(); t.add(g, new THREE.MeshStandardMaterial({ map: border, roughness: .95, side: THREE.DoubleSide }), [0, TH, 0]);
  t.cyl(R + .002, R, .012, cloth("#3f2b3a"), [0, TH, 0], [0, 0, 0], 80); for (let i = 0; i < 4; i++) { const a = i * 1.571 + .5; t.tube([[Math.cos(a) * .3, .5, Math.sin(a) * .3], [Math.cos(a) * .33, .34, Math.sin(a) * .33], [Math.cos(a) * .27, .14, Math.sin(a) * .27], [Math.cos(a) * .36, .015, Math.sin(a) * .36]], .026, dark); }
  const TX = 1.4, TZ = 1.63;
  room.place("table", "Rundt bord med dug", "Round table with cloth", "source", t, { at: [TX, 0, TZ], solid: true });
  room.place("newspaper", "Illustreret Tidende", "Illustreret Tidende (newspaper)", "source", newspaper(R, TH), { at: [TX, 0, TZ], note: ["Træsnittet viser et ark, der hænger ud over bordkanten. At det er avisen Illustreret Tidende, er tilføjet.", "The woodcut shows a sheet hanging over the edge of the table. That it is the newspaper Illustreret Tidende is our addition."] });
  const v = new Kit(); v.turned([[0, 0], [.036, 0], [.026, .008], [.014, .02], [.05, .08], [.052, .11], [.028, .2], [.034, .215]], M.glass, [0, 0, 0]); v.foliage([.13, .12, .13], 190, .05, M.leaf, [0, .33, 0], room.rnd); v.foliage([.14, .13, .14], 90, .042, plain("#d9a6a0", .8), [0, .34, 0], room.rnd); v.foliage([.13, .13, .13], 60, .04, M.white, [0, .35, 0], room.rnd); for (let i = 0; i < 6; i++) v.tube([[0, .03, 0], [0, .15, 0], [Math.cos(i) * .06, .3, Math.sin(i) * .06]], .002, M.leaf);
  room.place("vase", "Vase med blomster", "Vase of flowers", "source", v, { at: [TX, TH + .006, TZ - .1] });
  const o = new Kit(), y = TH + .008; for (const s of [-1, 1]) { o.box(.125, .014, .19, M.paper, [-.29 + s * .06, .01, .05], [0, .35, s * -.1], .003); } o.box(.26, .004, .2, dark, [-.29, .002, .05], [0, .35, 0], 0); o.book(.17, .025, .11, 3, [.27, .013, .06], -.35); o.book(.16, .022, .11, 0, [.29, .037, .05], .1);
  o.turned([[0, .004], [.033, .004], [.036, .09], [.034, .09], [.031, .01]], M.glass, [-.15, 0, -.16]);
  room.place("tablethings", "Opslået bog, glas og bøger", "Open book, glass and books", "source", o, { at: [TX, y, TZ] });

  // Seats on the left
  const a = new Kit(); a.box(.62, .2, .6, deep, [0, .34, 0], [0, 0, 0], .06); a.plate([[-.25, .3], [.25, .3], [.27, .7], [.25, 1.0], [.14, 1.14], [0, 1.18], [-.14, 1.14], [-.25, 1.0], [-.27, .7]], .1, deep, [0, 0, -.27], [-.16, 0, 0], true, .035); for (const s of [-1, 1]) { a.plate([[-.25, .35], [.28, .35], [.3, .55], [.2, .62], [-.25, .72]], .07, deep, [s * .32, 0, 0], [0, -1.571, 0], false, .03); for (const z of [-.24, .24]) a.turned([[.012, 0], [.02, .06], [.014, .09], [.026, .13], [.026, .24]], dark, [s * .27, 0, z], 12); }
  room.place("armchair", "Lænestol", "Armchair", "source", a, { at: [.68, 0, .92], turn: 1.25, solid: true, note: ["Her sidder H.C. Andersen på træsnittet. Stolen er delvis skjult; benene og sædet er gættet.", "In the woodcut Andersen sits here. The chair is partly hidden; its legs and seat are conjecture."] });
  const s = new Kit(), seat: [number, number][] = [[.1, 1.5], [.3, 1.38], [.56, 1.42], [.67, 1.62], [.64, 1.95], [.5, 2.3], [.42, 2.65], [.4, 2.95], [.3, 3.12], [.12, 3.12], [.07, 2.6], [.07, 2]];
  s.plate(seat.map(([x, z]) => [x, -z]), .12, deep, [0, .33, 0], [-1.571, 0, 0], true, .045); s.plate(seat.map(([x, z]) => [x, -z]), .1, plain("#4a2126", .95), [0, .23, 0], [-1.571, 0, 0], true, .004);
  s.tufted([[.09, 2.75, .5], [.09, 2.3, .82], [.1, 1.85, 1], [.2, 1.5, 1.02], [.42, 1.38, .92], [.6, 1.4, .72], [.7, 1.5, .58], [.77, 1.6, .52]], .24, .13, deep);
  s.box(.36, .34, .1, cloth("#8a7448", "damask", 1), [.25, .59, 2.02], [-.42, 1.3, .3], .045); for (const [x, z] of [[.6, 1.5], [.36, 3.02], [.14, 1.5], [.12, 3.02]] as const) s.turned([[.014, 0], [.02, .02], [.014, .05], [.028, .08], [.024, .18]], dark, [x, 0, z], 12);
  room.place("sofa", "Chaiselong med pude", "Chaise longue with cushion", "source", s, { solid: true, note: ["Kun hovedenden ses på træsnittet. Fodenden er gættet.", "Only the head end is visible in the woodcut. The foot end is conjecture."] });
  const mi = new Kit(); mi.picture(.66, .82, dark, { oval: true, tone: ["#97a5a8", "#5d6a6c"] });
  room.place("oval", "Oval ramme", "Oval frame", "source", mi, { at: [.006, 1.86, 1.72], turn: LEFT, note: ["Billede eller spejl; træsnittet viser kun kanten.", "A picture or a mirror; the woodcut shows only its edge."] });

  // Desk on the right wall
  const d = new Kit(), dw = 1.27, dd = .54, y0 = .75; d.box(dw, .028, dd, top, [0, y0 - .014, 0]); d.box(dw - .08, .12, dd - .06, mahogany, [0, y0 - .088, 0]); for (const x of [-1, 1]) { for (const z of [-1, 1]) d.leg(y0 - .15, .036, mahogany, [x * (dw / 2 - .07), 0, z * (dd / 2 - .06)]); d.plate([[-dd / 2, 0], [dd / 2 - .06, 0], [dd / 2 - .1, .035], [0, .05], [-dd / 2, .055]], .014, mahogany, [x * (dw / 2 - .01), y0, 0], [0, -1.571, 0], false, .001); } d.box(.4, .075, .012, mahogany, [0, y0 - .088, dd / 2 - .026]);
  const DX = W - .29, DZ = 1.4;
  room.place("desk", "Skrivebord", "Desk", "source", d, { at: [DX, 0, DZ], turn: RIGHT, solid: true, note: ["Bordet er sat til 75 cm i højden og er målestok for hele rummet.", "The desk is set to a height of 75 cm and gives the scale for the whole room."] });
  const bo = new Kit(); bo.books(.74, .22, .15, [-.56, 0, 0], room.rnd); bo.box(.2, .19, .17, plain("#2e2620", .6), [.5, .095, .01]);
  room.place("books", "Bøger og æske", "Books and box", "source", bo, { at: [W - .1, y0 + .001, DZ], turn: RIGHT });
  const wr = new Kit(); wr.plate([[-.17, -.11], [.17, -.11], [.17, .09], [.1, .1], [0, .13], [-.1, .1], [-.17, .09]], .022, plain("#6b4326", .7), [0, .014, 0], [-1.45, 0, 0]); wr.plate([[-.15, -.09], [.15, -.09], [.15, .075], [.09, .083], [0, .11], [-.09, .083], [-.15, .075]], .004, plain("#7d5230", .75), [0, .0255, .001], [-1.45, 0, 0]); wr.box(.075, .002, .04, M.paper, [0, .0305, .01], [.12, 0, 0], .001); wr.box(.19, .016, .12, plain("#4a3a2a", .75), [.0, .009, .19], [0, .12, 0], .003);
  room.place("folder", "Skrivemappe og hæfte", "Writing case and notebook", "source", wr, { at: [W - .3, y0 + .001, DZ - .26], turn: RIGHT });
  const fl = new Kit(); fl.turned([[0, 0], [.03, 0], [.008, .02], [.008, .05], [.026, .1], [.034, .19], [.031, .19], [.006, .06]], M.glass, [0, 0, 0]); fl.foliage([.06, .05, .06], 60, .05, M.leaf, [0, .23, 0], room.rnd); for (const q of [[-.03, .26, 0], [.04, .27, .01], [0, .29, -.03]] as P3[]) for (let i = 0; i < 3; i++) fl.ball(.03 - i * .006, plain(i ? "#e8c4ba" : "#d79f96", .8), [q[0], q[1] + i * .008, q[2]], [1, .7, 1]);
  room.place("roses", "Roser i glas", "Roses in a glass", "source", fl, { at: [W - .2, y0, DZ + .33] });
  room.place("inkset", "Blækhus og stålpen", "Inkwell and steel pen", "added", inkSet(), { at: [DX - .05, y0 + .001, DZ + .43], turn: RIGHT, note: ["HCA/XIII-25, 10 cm højt, bakken 22 cm i diameter. Givet til museet i 1906 af Harriet og Louise Melchior. Sættet ses ikke på træsnittet. Indtil midten af 1860’erne lader Andersen til at have foretrukket fjerpen.", "HCA/XIII-25, 10 cm high, the dish 22 cm across. Given to the museum in 1906 by Harriet and Louise Melchior. The set is not in the woodcut. Until the mid-1860s Andersen seems to have preferred a quill."] });
  room.place("chair1", "Stol ved skrivebordet", "Chair at the desk", "source", chair(mahogany, deep, "slat", .93), { at: [2.92, 0, 1.6], turn: LEFT, solid: true, note: ["Træsnittet viser ingen tværstykker i ryggen; de er tilføjet, for at stolen kan hænge sammen.", "The woodcut shows no rails in the back; they are added so that the chair holds together."] });
  room.place("chair2", "Stol", "Chair", "source", chair(mahogany, deep, "slat", .93), { at: [3.13, 0, 2.33], turn: RIGHT, solid: true, note: ["Kun sæde og forben ses på træsnittet.", "Only the seat and front legs are visible in the woodcut."] });
  const n = new Kit(), stripe = cloth("#7e3f3b", "stripe", 1); for (const z of [-.23, .23]) for (const q of [-1, 1]) n.tube([[q * .13, 0, z], [0, .36, z], [-q * .13, .7, z]], .01, mahogany); for (const x of [-.13, .13]) n.cyl(.012, .012, .54, mahogany, [x, .7, 0], [1.571, 0, 0]);
  { const q = new THREE.PlaneGeometry(1, .44, 40, 30), r = q.getAttribute("position"); for (let i = 0; i < r.count; i++) { const u = r.getX(i) * 2, z = r.getY(i), up = Math.max(0, Math.abs(u) - .8) * 5, low = Math.sqrt(Math.max(0, 1 - Math.min(1, Math.abs(u) / .8) ** 2)); r.setXYZ(i, Math.sign(u) * Math.min(1, Math.abs(u) / .8) * .13 + .008 * Math.sin(z * 60), .7 - .52 * low + up * (.07 + .018 * Math.sin(z * 34)), z * (1 - .55 * low)); } q.computeVertexNormals(); n.add(q, stripe); }
  for (let i = 0; i < 9; i++) n.box(.008, .09, .035, dark, [-.13, .06, -.2 + i * .05], [0, 0, .35], 0); for (const y of [.02, .1]) n.box(.014, .014, .46, dark, [-.13 - (y - .06) * .35, y, 0]);
  room.place("rack", "Holder med stribet stof", "Stand with striped cloth", "source", n, { at: [2.87, 0, .62], turn: .51, solid: true, note: ["Formentlig til aviser eller håndarbejde.", "Probably for newspapers or needlework."] });

  // Plants in the corner
  const pl = new Kit(); pl.cyl(.18, .18, .03, mahogany, [0, .62, 0]); pl.leg(.6, .045, mahogany, [0, 0, 0]); pl.cyl(.17, .15, .03, mahogany, [0, .02, 0]); pl.pot(.1, .17, [-.06, .635, .05]); pl.pot(.1, .17, [.13, .635, -.04]);
  pl.foliage([.27, .32, .24], 620, .075, M.leafDark, [.1, 1.12, .02], room.rnd); pl.foliage([.24, .26, .2], 330, .07, M.leaf, [-.02, 1.42, -.03], room.rnd); pl.foliage([.24, .28, .2], 130, .05, plain("#dcd3b8", .8), [-.02, 1.42, 0], room.rnd);
  for (let i = 0; i < 22; i++) { const q = i * 2.4, up = .16 + (i % 5) * .05, r = .34 - (i % 5) * .035, b = new THREE.PlaneGeometry(.05, 1, 2, 12), w = b.getAttribute("position"); for (let j = 0; j < w.count; j++) { const v = w.getY(j) + .5, x = w.getX(j) * (1 - v ** 2); w.setXYZ(j, x, up * Math.sin(v * 2.5) * 1.1, r * v); } b.computeVertexNormals(); pl.add(b, M.leaf, [-.2, 1.05, .12], [0, q, 0]); } pl.cyl(.02, .02, .3, plain("#6d6a45"), [-.2, .92, .12]);
  room.place("plants", "Potteplanter på bord", "Potted plants on a stand", "source", pl, { at: [2.95, 0, .24], solid: true, note: ["Arterne er ikke bestemt. Bordet er skjult på træsnittet og gættet.", "The species have not been identified. The stand is hidden in the woodcut and is conjecture."] });
  const ca = new Kit(); ca.pot(.085, .16, [0, 0, 0]); for (const [x, yy, r, s2] of [[0, .24, 0, 1], [.04, .38, -.4, .9], [-.06, .42, .5, .9], [.02, .54, .2, .95], [.08, .62, -.6, .8], [-.05, .66, .5, .8], [.02, .79, 0, .85]] as const) ca.ball(.085 * s2, plain("#5b7448", .75), [x, yy, 0], [.62, 1.05, .2], [0, .3, r]);
  room.place("cactus", "Figenkaktus", "Prickly pear", "source", ca, { at: [2.53, 0, -.24] });
  const sp = new Kit(); for (const x of [.8, 1.08, 2.24, 2.58]) { sp.pot(.055, .11, [x, .868, -.42]); sp.foliage([.08, .08, .07], 70, .05, M.leaf, [x, 1.05, -.42], room.rnd); sp.foliage([.08, .07, .07], 26, .035, plain("#c9847c", .8), [x, 1.08, -.42], room.rnd); }
  room.place("sillplants", "Blomster i vinduerne", "Flowers in the windows", "source", sp);

  // Right wall
  const fr = new Kit(); fr.picture(.46, .6, pale, { bar: .06, tone: ["#5a4f44", "#4a4038"], art: (c) => { c.filter = "blur(3px)"; c.fillStyle = "#6d5f50"; c.fillRect(0, 0, 256, 120); c.fillStyle = "#2f2923"; c.beginPath(); c.moveTo(40, 256); c.quadraticCurveTo(50, 150, 128, 146); c.quadraticCurveTo(206, 150, 216, 256); c.fill(); c.fillStyle = "#b99f84"; c.beginPath(); c.ellipse(128, 100, 26, 36, 0, 0, 7); c.fill(); c.fillStyle = "#4a3a2c"; c.beginPath(); c.ellipse(128, 76, 32, 24, 0, 3.1, 6.3); c.fill(); c.fillStyle = "#d9d0bf"; c.fillRect(116, 138, 24, 26); c.filter = "none"; } }); for (const x of [-.22, .22]) for (const yy of [-.29, .29]) fr.ball(.05, pale, [x, yy, .022], [1.1, 1.1, .4]);
  room.place("portrait", "Portræt i udskåret ramme", "Portrait in carved frame", "source", fr, { at: [W - .006, 1.8, .6], turn: RIGHT, note: ["Den portrætterede er ikke bestemt.", "The sitter has not been identified."] });
  const sh = new Kit(); sh.box(.56, .022, .17, pale, [0, 0, .085]); sh.box(.5, .02, .14, pale, [0, -.09, .07]); for (const x of [-.2, .2]) sh.plate([[0, 0], [.14, 0], [.1, -.05], [.06, -.12], [0, -.15]], .018, pale, [x, 0, 0], [0, -1.571, 0]); sh.box(.52, .1, .012, pale, [0, .06, .008]); for (let i = 0; i < 8; i++) { const x = -.22 + i * .063, h = .05 + (i * 37 % 5) * .012; sh.turned([[0, 0], [.018, 0], [.01, h * .4], [.016, h * .7], [0, h]], i % 3 ? M.white : M.clay, [x, .011, .09], 14); }
  room.place("shelf", "Hylde med småfigurer", "Shelf with small figures", "source", sh, { at: [W - .004, 1.73, 1.66], turn: RIGHT });
  room.place("shell", "Skildpaddeskjold", "Turtle shell", "source", turtle(), { at: [W - .13, 1.33, 1.72], turn: RIGHT + .5, note: ["Hænger i en snor under hylden, med bånd forneden.", "Hangs on a string under the shelf, with ribbons below."] });
}

/** Domed shell hanging with its back towards the room, about 17 × 23 cm. */
function turtle(): Kit {
  const k = new Kit(), draw = (ground: string, seam: string) => painted(512, 512, (c, r) => {
    c.fillStyle = ground; c.fillRect(0, 0, 512, 512); c.strokeStyle = seam; c.lineJoin = "round";
    const plate = (p: [number, number][]) => {
      // Growth rings: the outline again and again, smaller each time
      const x = p.reduce((n, q) => n + q[0], 0) / p.length, y = p.reduce((n, q) => n + q[1], 0) / p.length;
      for (let s = 1; s > .25; s -= .17) { c.lineWidth = s === 1 ? 9 : 2; c.globalAlpha = s === 1 ? 1 : .45; c.beginPath(); for (const q of p) c.lineTo(x + (q[0] - x) * s + r() * 2, y + (q[1] - y) * s + r() * 2); c.closePath(); c.stroke(); } c.globalAlpha = 1;
    };
    const Y = [58, 140, 222, 304, 386, 456];
    for (let i = 0; i < 5; i++) { const a = Y[i]!, b = Y[i + 1]!, m = (a + b) / 2; plate([[206, a], [306, a], [338, m], [306, b], [206, b], [174, m]]); }
    for (let i = 0; i < 4; i++) for (const s of [-1, 1]) { const a = (Y[i]! + Y[i + 1]!) / 2, b = (Y[i + 1]! + Y[i + 2]!) / 2, m = Y[i + 1]!, x = (v: number) => 256 + s * v; plate([[x(82), a], [x(50), m], [x(82), b], [x(196 - Math.abs(b - 256) * .22), b + (b - 256) * .06], [x(196 - Math.abs(a - 256) * .22), a + (a - 256) * .06]]); }
    c.lineWidth = 6; for (let i = 0; i < 24; i++) { const q = i * .2618 + .13; c.beginPath(); c.moveTo(256 + Math.cos(q) * 208, 256 + Math.sin(q) * 214); c.lineTo(256 + Math.cos(q) * 256, 256 + Math.sin(q) * 256); c.stroke(); }
  });
  const g = new THREE.SphereGeometry(1, 48, 24, 0, Math.PI), p = g.getAttribute("position"), uv = g.getAttribute("uv");
  for (let i = 0; i < p.count; i++) { const x = p.getX(i), y = p.getY(i), z = p.getZ(i); uv.setXY(i, .5 + x / 2, .5 + y / 2); p.setXYZ(i, x * .096 * (1 - y * .07), y * .115, Math.pow(z, .8) * .085); }
  g.computeVertexNormals();
  const bump = draw("#ffffff", "#000000"); bump.colorSpace = THREE.NoColorSpace;
  k.add(g, new THREE.MeshStandardMaterial({ map: draw("#b59a68", "#5d4526"), bumpMap: bump, bumpScale: 1.2, roughness: .5 }));
  k.add(new THREE.CircleGeometry(1, 40), plain("#a48a5c", .7), [0, 0, 0], [0, Math.PI, 0]).scale.set(.094, .113, 1);
  const cord = plain("#6e5a3a"); k.cyl(.0015, .0015, .31, cord, [0, .265, .02]); for (const x of [-1, 1]) k.tube([[x * .088, .07, .01], [x * .05, .112, .02], [0, .125, .02]], .0025, cord);
  // Knot and two ribbons twisted round each other, hanging down to the roses on the desk as in the woodcut
  const ribbon = plain("#aa9e86", .8); k.ball(.012, cord, [0, -.118, .012], [1.6, 1, 1]);
  for (const s of [-1, 1]) k.tube(Array.from({ length: 9 }, (_, i) => [s * .007 * Math.sin(i * 1.3), -.125 - i * .036, .012 + s * .005 * Math.cos(i * 1.3)] as P3), .0045, ribbon);
  return k;
}

export const rolighed: RoomDef = {
  id: "rolighed",
  title: { da: "Rolighed", en: "Rolighed" },
  place: { da: "Altanværelset på landstedet Rolighed, Østerbro", en: "The balcony room at the country house Rolighed, Østerbro, Copenhagen" },
  intro: [
    { da: "Værelset findes ikke længere. Det er bygget efter træsnittet ”H.C. Andersen i sin Dagligstue paa ’Rolighed’” fra 1875. H.C. Andersen var gæst hos familien Melchior på Rolighed og døde her den 4. august 1875. I 1867 skrev han blandt andet ”De smaa Grønne” på stedet.", en: "The balcony room no longer exists. It is modelled on the woodcut “H.C. Andersen i sin Dagligstue paa ‘Rolighed’” from 1875. Andersen was a guest of the Melchior family at Rolighed and died there on 4 August 1875. In 1867 he wrote “De smaa Grønne”, among other works, at the house." },
    { da: "H.C. Andersen havde to værelser på 1. sal, et altanværelse og et soveværelse. Nicolaj Bøgh skriver i Illustreret Tidende 1875, at Andersen i sin sidste tid tog til Rolighed, ”hvor de to smukke Værelser paa 1ste Sal, med Verandaen udenfor og Udsigten over Øresund, der altid vare ham overladte, stode færdige til at modtage ham” (se også Niels Oxenvads indledning til brevvekslingen med familien Melchior og Elith Reumert, H.C. Andersen og det Melchior’ske Hjem, 1925). Klik på udsigten for at læse digtet ”Rolighed”. Rummet er gråt som træsnittet; værelsets farver kendes ikke. Kun det tilføjede har farver: manuskriptet, blækhuset og pennen. Træsnittet viser værelset fra ét sted, så mål, bagvæg og alt, hvad der er skjult, er skønnet.", en: "Andersen had two rooms on the first floor, the balcony room and a bedroom. Nicolaj Bøgh writes in Illustreret Tidende, 1875, that in his last illness Andersen went to Rolighed, where “the two handsome rooms on the first floor, with the veranda outside and the view over the Sound, which were always given to him, stood ready to receive him” (see also Niels Oxenvad’s introduction to the correspondence with the Melchior family and Elith Reumert, H.C. Andersen og det Melchior’ske Hjem, 1925). Click the view to read the poem “Rolighed”. The room is grey like the woodcut; its real colours are not known. Only what was added has colour: the manuscript, the inkwell and the pen. The woodcut shows the room from one spot, so measurements, the rear wall and everything hidden are conjecture." },
    { da: "Fra altanen her så Andersen ud over Sundet. Om sankthansaften skrev han den 28. juni 1874 til grevinde Mimi Holstein: ”Jeg sad paa min Altan og saae paa Skibene”.", en: "From the balcony here Andersen looked out over the Sound. On 28 June 1874 he wrote to Countess Mimi Holstein about Midsummer Eve: “Jeg sad paa min Altan og saae paa Skibene” (I sat on my balcony looking at the ships)." },
  ],
  sources: [{ da: "Illustreret Tidende nr. 829, 15. august 1875, s. 442. Værelset er formentlig tegnet af Knud Gamborg (Museum Odense, HCA/1969/204).", en: "Illustreret Tidende no. 829, 15 August 1875, p. 442. The room was probably drawn by Knud Gamborg (Museum Odense, HCA/1969/204)." }, { da: "H.C. Andersen til grevinde Mimi Holstein, Rolighed 28. juni 1874, trykt i Anderseniana 1938, s. 290.", en: "H.C. Andersen to Countess Mimi Holstein, Rolighed, 28 June 1874, printed in Anderseniana 1938, p. 290." }],
  pictures: { shown: true, credit: { da: "Illustreret Tidende nr. 829, 15. august 1875, s. 442. Ophavsretten til træsnittene er udløbet. Værelset: Museum Odense, HCA/1969/204.", en: "Illustreret Tidende no. 829, 15 August 1875, p. 442. The woodcuts are out of copyright. The room: Museum Odense, HCA/1969/204." }, photos: [
    { src: "rooms/rolighed-1875-stuen.jpg", title: { da: "”H.C. Andersen i sin Dagligstue paa ’Rolighed’”", en: "“H.C. Andersen in his sitting room (dagligstue) at Rolighed”" }, no: "HCA/1969/204", link: "https://samlinger.museumodense.dk/HCA/1969/204" },
    { src: "rooms/rolighed-1875-huset.jpg", title: { da: "”Grosserer M.G. Melchiors Landsted ’Rolighed’, i hvilket H.C. Andersen døde den 4de August 1875”", en: "“The merchant M.G. Melchior's country house Rolighed, in which H.C. Andersen died on 4 August 1875”" } },
  ] },
  photos: (thing) => thing.id === "inkset" ? [{ src: "https://images.obm.dk/40389_download.jpg?height=900", title: thing.label, no: "HCA/XIII-25", link: "https://samlinger.museumodense.dk/HCA/XIII-25" }] : [],
  reading: {
    thing: "outside", title: "Rolighed", lang: "da", button: { da: "Læs digtet", en: "Read the poem (in Danish)" },
    stanzas: [
      ["Det gamle Kjøbenhavn groer over Volden,", "Det kneiser ungt ud mod de aabne Søer,", "Hvor “Rosenvænget” naaer til Øresund,", "Og Konstner-Navne lyse ud i Verden."],
      ["Her trives Roserne. Det vilde Vinløv", "Udfolder Efteraarets Farvepragt,", "Mens bag Kastanietræer og Hyld og Popler", "Et Hjem sig løfter, minderigt fra Fortid.", "Her Sangen lød: “Eleonora Ulfeldt”,", "Her Tænkeren sad under Poppelpilen", "Og lyttede til Aanden i Naturen."],
      ["Det Hjem er nu et lille “Rosenborg”,", "Med Taarn og med Altaner ud mod Sundet,", "Hvor Malmø og Landskrona sees i Solskin", "Og Tycho Brahes Ø og Gyldenlund.", "I Karavane Skibe gaae forbi,", "Slig Svaneflok, saa stor, kun sees i Sundet."],
      ["Naar saa i Aftnen Himlens Stjerner blinke,", "Og Fyret fra “Trekroner” lyser vidt om,", "Hvert Fartøi ude tænder sin Lanterne,", "Troer man at see et festbelyst Venedig,", "En svømmende, illumineret By.", "Dog skjønnest er her inden fire Vægge,", "I Gjestfrihedens lykkelige Hjem."],
      ["Johannes Ewald sang udødeligt", "Rungsteds Lyksalighed. O, havde han", "I vor Tid levet og i dette Hjem,", "I dette Hjertelag, hos disse Venner,", "Han havde sjunget da en deilig Sang", "Om “Rolighed” og Rosenvængets Roser."],
      ["Mit Hjem i Hjemmet, hvor bag Hyldens Hang", "Mit Liv fik Solskin og min Harpe Klang,", "Dig bringer jeg taknemlig, glad min Sang!"],
    ],
    source: {
      da: "H.C. Andersen, Kjøbenhavn 1872: tilegnelsesdigt til familien Melchior. Teksten her følger Illustreret Tidende nr. 829, 15. august 1875, s. 440, med en trykfejl (»skjønncst«) rettet.",
      en: "Hans Christian Andersen, Copenhagen 1872: dedication poem to the Melchior family. The text follows Illustreret Tidende no. 829, 15 August 1875, p. 440, with one misprint (“skjønncst”) corrected.",
    },
  },
  grey: true,
  size: { w: W, l: L, h: H },
  start: { at: [1.75, 1.62, 5.2], look: [1.8, 1.25, 0] },
  source: { at: EYE, look: [EYE[0], EYE[1], 0], fov: 37.4, shift: [.2686, .1675], label: { da: "Som på træsnittet", en: "As in the woodcut" } },
  desk: { at: [2.5, 1.4, 1.45], look: [DESK_X(), .75, 1.5] },
  manuscript: { url: "manuscripts/iisjomfruen/manuscript.json", at: [W - .37, .753, 1.58], turn: -Math.PI / 2, note: {
    da: "”Iisjomfruen” er ikke skrevet på Rolighed. Kladden blev til i Brunnen, Maxen og Sorø i sommeren 1861.", en: "“Iisjomfruen” was not written at Rolighed. The draft came about in Brunnen, Maxen and Sorø in the summer of 1861." } },
  build(room) {
    shell(room); furniture(room);
    room.lights.add(new THREE.HemisphereLight("#eef1f0", "#8d6d48", 1.35));
    // The light in the woodcut falls through the bay from the right on to the left wall
    room.sun("#ffeccb", 4.2, [6.4, 5.9, -5.2], [.5, 1.0, 1.0], 7);
    room.glow("#fff1de", 5, [1.7, 2.35, 3.3], true); room.glow("#e6eef2", 2, [1.65, 1.9, .35]);
  },
};
function DESK_X(): number { return W - .3; }
