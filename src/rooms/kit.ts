import * as THREE from "three";
import { RoundedBoxGeometry } from "three/addons/geometries/RoundedBoxGeometry.js";
import type { Evidence, P3, Rect, Thing } from "./types";

export const seeded = (seed: number) => () => (seed = (seed * 16807) % 2147483647) / 2147483647;
export type Rnd = () => number;

/** Draws a texture in code; no photographs are used for surfaces. */
export function painted(w: number, h: number, draw: (c: CanvasRenderingContext2D, rnd: Rnd) => void, repeat?: [number, number], seed = 11): THREE.CanvasTexture {
  const canvas = document.createElement("canvas");
  canvas.width = w; canvas.height = h;
  draw(canvas.getContext("2d")!, seeded(seed));
  const t = new THREE.CanvasTexture(canvas);
  t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8;
  if (repeat) { t.wrapS = t.wrapT = THREE.RepeatWrapping; t.repeat.set(...repeat); }
  return t;
}
export const shade = (hex: string, by: number) => `#${new THREE.Color(hex).offsetHSL(0, 0, by).getHexString()}`;

const std = (o: THREE.MeshStandardMaterialParameters) => new THREE.MeshStandardMaterial(o);
export const plain = (color: string, roughness = .8, metalness = 0) => std({ color, roughness, metalness });
export function wood(color: string, roughness = .58): THREE.MeshStandardMaterial {
  const map = painted(256, 512, (c, r) => {
    c.fillStyle = color; c.fillRect(0, 0, 256, 512);
    for (let i = 0; i < 150; i++) {
      const x = r() * 256, a = r() * 14;
      c.strokeStyle = r() > .45 ? `rgba(20,8,2,${.05 + r() * .16})` : `rgba(255,190,120,${r() * .09})`; c.lineWidth = .5 + r() * 2.5;
      c.beginPath(); c.moveTo(x, 0); c.bezierCurveTo(x + a, 170, x - a, 340, x + a / 2, 512); c.stroke();
    }
  });
  return std({ map, roughness });
}
/** Woven or patterned cloth. */
export function cloth(color: string, pattern: "plain" | "damask" | "stripe" = "plain", repeat = 3): THREE.MeshStandardMaterial {
  return std({ roughness: .95, side: THREE.DoubleSide, map: painted(256, 256, (c, r) => {
    c.fillStyle = color; c.fillRect(0, 0, 256, 256);
    for (let i = 0; i < 5000; i++) { c.fillStyle = r() > .5 ? "rgba(255,255,255,.035)" : "rgba(0,0,0,.05)"; c.fillRect(r() * 256, r() * 256, 2, 1); }
    if (pattern === "damask") for (let i = 0; i < 16; i++) {
      // Sprigs in staggered rows: a stem with paired leaves
      c.save(); c.translate((i % 4) * 64 + (Math.floor(i / 4) % 2) * 32 + 16, Math.floor(i / 4) * 64 + 32); c.rotate(i % 2 ? .5 : -.5); c.fillStyle = "rgba(255,240,190,.075)"; c.fillRect(-1, -24, 2, 48);
      for (let k = -1; k <= 1; k++) for (const s of [-1, 1]) { c.beginPath(); c.ellipse(s * 9, k * 14, 10, 4.5, s * -.6, 0, 7); c.fill(); } c.restore();
    }
    if (pattern === "stripe") for (let i = 0; i < 256; i += 32) { c.fillStyle = "rgba(255,235,200,.55)"; c.fillRect(i, 0, 11, 256); c.fillStyle = "rgba(40,20,20,.35)"; c.fillRect(i + 15, 0, 5, 256); }
  }, [repeat, repeat]) });
}
export const M = {
  gold: plain("#a37b34", .38, .75), brass: plain("#8c7038", .35, .85), iron: plain("#3a3834", .5, .6), silver: plain("#b9bab6", .22, .9),
  white: plain("#ece7dc", .55), marble: plain("#e6e1d7", .38), paper: plain("#e6dbc0", .95), black: plain("#1c1917", .5),
  leaf: std({ color: "#4a6a35", roughness: .8, side: THREE.DoubleSide }), leafDark: std({ color: "#33512c", roughness: .8, side: THREE.DoubleSide }),
  clay: plain("#9a5a3c", .9), glass: new THREE.MeshPhysicalMaterial({ color: "#ffffff", roughness: .04, transparent: true, opacity: .28, depthWrite: false, clearcoat: 1 }),
};
const books = ["#5b2c22", "#6d4a2a", "#2c3a30", "#3a2a3a", "#7a6a4c", "#27343f", "#81422c", "#8c8062"].map((c) => plain(c, .75));

/** A group with the shapes that furniture is made of. All sizes in metres; positions are centres unless noted. */
export class Kit {
  readonly g = new THREE.Group();
  add(geometry: THREE.BufferGeometry, m: THREE.Material | THREE.Material[], at: P3 = [0, 0, 0], turn: P3 = [0, 0, 0]): THREE.Mesh {
    const mesh = new THREE.Mesh(geometry, m);
    mesh.position.set(...at); mesh.rotation.set(...turn); mesh.castShadow = mesh.receiveShadow = true;
    this.g.add(mesh);
    return mesh;
  }
  box(w: number, h: number, d: number, m: THREE.Material, at: P3, turn: P3 = [0, 0, 0], round = Math.min(.008, w / 5, h / 5, d / 5)) {
    return this.add(round > .0015 ? new RoundedBoxGeometry(w, h, d, 2, round) : new THREE.BoxGeometry(w, h, d), m, at, turn);
  }
  cyl(r0: number, r1: number, h: number, m: THREE.Material, at: P3, turn: P3 = [0, 0, 0], seg = 24) { return this.add(new THREE.CylinderGeometry(r1, r0, h, seg), m, at, turn); }
  ball(r: number, m: THREE.Material, at: P3, scale: P3 = [1, 1, 1], turn: P3 = [0, 0, 0]) { const b = this.add(new THREE.SphereGeometry(r, 24, 16), m, at, turn); b.scale.set(...scale); return b; }
  /** Turned shape; the profile is [radius, height] from the bottom, standing on `at`. */
  turned(profile: [number, number][], m: THREE.Material, at: P3, seg = 28) { return this.add(new THREE.LatheGeometry(profile.map((p) => new THREE.Vector2(...p)), seg), m, at); }
  /** A turned leg of the type on Andersen's desk. */
  leg(h: number, r: number, m: THREE.Material, at: P3) {
    const p: [number, number][] = [[.42, 0], [.5, .02], [.45, .13], [.75, .15], [.75, .18], [.5, .2], [.85, .5], [.95, .62], [.6, .66], [1.1, .69], [1.1, .75], [.65, .78], [1, .82], [1, .87], [.7, .9], [1, 1]];
    return this.turned(p.map(([a, b]) => [a * r, b * h]), m, at, 18);
  }
  tube(points: P3[], r: number, m: THREE.Material, closed = false) {
    const curve = new THREE.CatmullRomCurve3(points.map((p) => new THREE.Vector3(...p)), closed, "centripetal");
    return this.add(new THREE.TubeGeometry(curve, points.length * 10, r, 8, closed), m);
  }
  /** Flat outline in the xy plane, given thickness along z and centred on it. */
  plate(outline: [number, number][], d: number, m: THREE.Material, at: P3 = [0, 0, 0], turn: P3 = [0, 0, 0], smooth = false, bevel = .004) {
    const v = outline.map((p) => new THREE.Vector2(...p)), s = smooth ? new THREE.Shape(new THREE.SplineCurve([...v, v[0]!]).getPoints(outline.length * 6)) : new THREE.Shape(v);
    const g = new THREE.ExtrudeGeometry(s, { depth: d, bevelEnabled: bevel > 0, bevelSize: bevel, bevelThickness: bevel, bevelSegments: 2, curveSegments: 10 });
    g.translate(0, 0, -d / 2);
    const uv = g.getAttribute("uv"); for (let i = 0; i < uv.count; i++) uv.setXY(i, uv.getX(i) * 1.4, uv.getY(i) * 1.4);
    return this.add(g, m, at, turn);
  }
  /** Buttoned, upholstered back that follows a curve on the floor; `path` is [x, z, height of the top edge], its hollow side to the left. */
  tufted(path: P3[], foot: number, thick: number, m: THREE.Material) {
    const curve = new THREE.CatmullRomCurve3(path.map(([x, z, y]) => new THREE.Vector3(x, y, z)), false, "centripetal"), U = 150, V = 60, pos: number[] = [], uv: number[] = [], idx: number[] = [];
    const length = curve.getLength(), p = new THREE.Vector3(), t = new THREE.Vector3();
    for (let i = 0; i <= U; i++) {
      const u = i / U; curve.getPointAt(u, p); curve.getTangentAt(u, t); t.y = 0; t.normalize();
      const half = thick / 2 * Math.pow(Math.max(0, 1 - Math.abs(2 * u - 1) ** 14), .5), tall = p.y - foot - half;
      for (let j = 0; j <= V; j++) {
        const v = j / V, round = Math.min(1, Math.max(0, (v - .4) / .2)) * Math.PI;           // up the outside, over the top, down the inside
        const y = v < .4 ? tall * v / .4 : v > .6 ? tall * (1 - v) / .4 : tall + Math.sin(round) * half;
        const a = u * length / .17, b = y / .2, puff = v > .6 ? Math.sqrt(Math.abs(Math.sin(Math.PI * (a + b)) * Math.sin(Math.PI * (a - b)))) * .022 * Math.min(1, (v - .6) * 12) : 0;
        const out = v < .4 ? half : v > .6 ? -half - puff : Math.cos(round) * half;
        pos.push(p.x - t.z * out, foot + y, p.z + t.x * out); uv.push(u * length * 1.4, v * 2);
        if (i < U && j < V) { const q = i * (V + 1) + j; idx.push(q, q + 1, q + V + 1, q + 1, q + V + 2, q + V + 1); }
      }
    }
    const g = new THREE.BufferGeometry(); g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2)); g.setIndex(idx); g.computeVertexNormals();
    return this.add(g, m);
  }
  put(k: Kit, at: P3, turnY = 0): Kit { k.g.position.set(...at); k.g.rotation.y = turnY; this.g.add(k.g); return k; }

  /** Row of books along x, standing on `at` (left front). */
  books(length: number, h: number, d: number, at: P3, rnd: Rnd, m?: THREE.Material) {
    for (let x = 0; x < length - .012;) {
      const w = Math.min(m ? .03 : .016 + rnd() * .028, length - x), hh = m ? h : h * (.78 + rnd() * .22);
      this.box(w - .0015, hh, d * (m ? 1 : .85 + rnd() * .15), m ?? books[Math.floor(rnd() * books.length)]!, [at[0] + x + w / 2, at[1] + hh / 2, at[2]], [0, 0, 0], .003);
      x += w;
    }
  }
  book(w: number, h: number, d: number, i: number, at: P3, turnY = 0) {
    this.box(w, h, d, books[i % books.length]!, at, [0, turnY, 0], .002);
    this.box(w - .004, h * .7, d - .006, M.paper, [at[0] + .003, at[1], at[2]], [0, turnY, 0], 0);
  }
  /** Bunch of leaves and flowers: many small bent planes, kept to one mesh. */
  foliage(r: P3, count: number, size: number, m: THREE.Material, at: P3, rnd: Rnd) {
    const leaf = new THREE.PlaneGeometry(size * .55, size, 1, 2), p = leaf.getAttribute("position");
    for (let i = 0; i < p.count; i++) { if (Math.abs(p.getY(i)) > size * .4) p.setX(i, p.getX(i) * .2); else p.setZ(i, size * .12); }
    leaf.computeVertexNormals();
    const mesh = new THREE.InstancedMesh(leaf, m, count), o = new THREE.Object3D();
    for (let i = 0; i < count; i++) {
      const a = rnd() * 6.28, u = rnd() * 2 - 1, q = Math.cbrt(rnd()), s = Math.sqrt(1 - u * u);
      o.position.set(Math.cos(a) * s * q * r[0], u * q * r[1], Math.sin(a) * s * q * r[2]); o.rotation.set(rnd() * 6, rnd() * 6, rnd() * 6); o.scale.setScalar(.7 + rnd() * .6); o.updateMatrix();
      mesh.setMatrixAt(i, o.matrix);
    }
    mesh.position.set(...at); mesh.castShadow = mesh.receiveShadow = true; this.g.add(mesh);
  }
  pot(r: number, h: number, at: P3) { this.turned([[0, 0], [r * .7, 0], [r * .95, h * .82], [r * 1.08, h * .83], [r * 1.08, h], [r * .92, h], [r * .85, h * .9], [0, h * .9]], M.clay, at); }

  /** Framed picture in the xy plane, back on z = 0. The picture is only suggested: a toned field, no reproduction. */
  picture(w: number, h: number, frame: THREE.Material, o: { mat?: number; tone?: [string, string]; oval?: boolean; bar?: number; art?: (c: CanvasRenderingContext2D, rnd: Rnd) => void } = {}) {
    const b = o.bar ?? .028, [top, low] = o.tone ?? ["#cfc4a8", "#9d9076"];
    if (o.oval) {
      const ring = this.add(new THREE.TorusGeometry(.5, .06, 10, 56), frame, [0, 0, .015]); ring.scale.set(w, h, .5);
      const f = this.add(new THREE.CircleGeometry(.5, 48), this.tone(top, low), [0, 0, .012]); f.scale.set(w, h, 1);
      return;
    }
    for (const s of [-1, 1]) { this.box(w, b, .026, frame, [0, s * (h - b) / 2, .013]); this.box(b, h - 2 * b, .026, frame, [s * (w - b) / 2, 0, .013]); }
    this.add(new THREE.PlaneGeometry(w - 2 * b, h - 2 * b), o.mat ? M.white : this.tone(top, low), [0, 0, .009]);
    if (o.mat) this.add(new THREE.PlaneGeometry(w - 2 * b - 2 * o.mat, h - 2 * b - 2 * o.mat), this.tone(top, low), [0, 0, .011]);
    if (o.art) this.add(new THREE.PlaneGeometry(w - 2 * b, h - 2 * b), std({ roughness: .85, map: painted(256, 256, (c, r) => { c.fillStyle = low; c.fillRect(0, 0, 256, 256); o.art!(c, r); }) }), [0, 0, .012]);
  }
  private tone(top: string, low: string) {
    return std({ roughness: .8, map: painted(64, 64, (c) => { const g = c.createLinearGradient(0, 0, 10, 64); g.addColorStop(0, top); g.addColorStop(.55, shade(top, -.06)); g.addColorStop(1, low); c.fillStyle = g; c.fillRect(0, 0, 64, 64); }) });
  }
  /** Curtain that hangs from y = 0 downwards; `width(v)` and `shift(v)` shape it from top (0) to bottom (1). */
  curtain(h: number, m: THREE.Material, at: P3, folds: number, width: (v: number) => number, shift: (v: number) => number, depth = .03) {
    const g = new THREE.PlaneGeometry(1, 1, 90, 30), p = g.getAttribute("position");
    for (let i = 0; i < p.count; i++) {
      const u = p.getX(i), v = .5 - p.getY(i);
      p.setXYZ(i, shift(v) + u * width(v), -v * h, Math.sin(u * folds * 6.28 + v) * depth);
    }
    g.computeVertexNormals();
    const c = this.add(g, m, at); c.castShadow = false; return c;
  }
}
export const lace = () => std({ roughness: 1, side: THREE.DoubleSide, transparent: true, opacity: .92, color: "#efeade", alphaTest: .02, depthWrite: false, alphaMap: painted(256, 256, (c, r) => {
  c.fillStyle = "#b4b4b4"; c.fillRect(0, 0, 256, 256); c.strokeStyle = "rgba(0,0,0,.4)"; c.lineWidth = 1;
  for (let i = 0; i < 256; i += 5) { c.beginPath(); c.moveTo(i, 0); c.lineTo(i, 256); c.moveTo(0, i); c.lineTo(256, i); c.stroke(); }
  c.fillStyle = "rgba(255,255,255,.55)";
  for (let i = 0; i < 40; i++) { const x = r() * 256, y = r() * 256; for (let k = 0; k < 6; k++) { c.beginPath(); c.ellipse(x + Math.cos(k) * 7, y + Math.sin(k) * 7, 4, 2.5, k, 0, 7); c.fill(); } }
}, [3, 4]) });

/** Chair, seat towards +z. `back` chooses the type of back. */
export function chair(m: THREE.Material, seat: THREE.Material, back: "klismos" | "balloon" | "rail" | "slat", height = .88): Kit {
  const k = new Kit(), w = .45, d = .43, s = .45;
  k.plate([[-.19, -.21], [.19, -.21], [.225, .06], [.205, .19], [0, .225], [-.205, .19], [-.225, .06]], .045, m, [0, s - .045, 0], [1.571, 0, 0], true);
  k.ball(.5, seat, [0, s - .02, 0], [w * .93, .1, d * .95]);
  for (const x of [-1, 1]) {
    if (back === "klismos") k.plate([[0, 0], [.03, 0], [.012, .2], [0, .4], [-.045, .4], [-.03, .2]], .035, m, [x * .2, 0, .17], [0, -1.57, 0]);
    else k.leg(s - .06, .024, m, [x * .19, 0, .18]);
    k.tube([[x * .2, 0, -.27], [x * .2, .2, -.21], [x * .2, s, -.2], [x * .2, back === "balloon" ? s + .07 : height - .06, back === "balloon" ? -.21 : -.27]], .016, m);
  }
  if (back === "balloon") k.tube([[-.2, s + .05, -.2], [-.135, s + .13, -.215], [-.2, s + .3, -.245], [-.13, height - .02, -.27], [0, height, -.275], [.13, height - .02, -.27], [.2, s + .3, -.245], [.135, s + .13, -.215], [.2, s + .05, -.2]], .019, m);
  if (back === "balloon") k.box(.27, .035, .022, m, [0, s + .14, -.215]);
  if (back === "klismos" || back === "rail" || back === "slat") {
    const curve = new THREE.CylinderGeometry(.42, .42, back === "klismos" ? .15 : .075, 24, 1, true, Math.PI - .6, 1.2);
    const rail = k.add(curve, m, [0, height - .06, .1]); rail.scale.z = .9; (rail.material as THREE.Material).side = THREE.DoubleSide;
    k.box(.38, .03, .018, m, [0, back === "klismos" ? s + .12 : s + .22, -.23]);
  }
  return k;
}

/** HCA/XIII-25: glass inkwell on a round inlaid dish, 22 cm across and 10 cm high, and a pen with bamboo holder. */
export function inkSet(): Kit {
  const k = new Kit();
  const inlay = std({ roughness: .35, metalness: .5, map: painted(256, 256, (c, r) => {
    c.fillStyle = "#37342d"; c.fillRect(0, 0, 256, 256); c.strokeStyle = "#8b7038"; c.lineWidth = 3;
    for (let k = 0; k < 8; k++) { c.save(); c.translate(128, 128); c.rotate(k * .785); c.beginPath(); c.moveTo(48, 0); c.bezierCurveTo(70, -34, 100, -28, 108, 0); c.bezierCurveTo(98, 24, 70, 20, 62, 4); c.stroke(); c.beginPath(); c.arc(84, 0, 7, 0, 7); c.stroke(); c.restore(); }
    for (let i = 0; i < 160; i++) { const a = r() * 6.3, q = 40 + r() * 80; c.fillStyle = "rgba(150,120,60,.5)"; c.fillRect(128 + Math.cos(a) * q, 128 + Math.sin(a) * q, 4, 2); }
  }) });
  k.turned([[0, 0], [.05, 0], [.088, .008], [.098, .016], [.096, .019], [.085, .012], [.045, .009], [0, .009]], plain("#4a3323", .4, .3), [0, 0, 0], 48);
  k.add(new THREE.CircleGeometry(.086, 48), inlay, [0, .0125, 0], [-1.571, 0, 0]);
  k.turned([[0, .01], [.03, .01], [.034, .018], [.034, .028], [.05, .04], [.051, .05], [.04, .063], [.026, .07]], M.glass, [0, 0, 0], 40);
  k.turned([[0, .013], [.028, .013], [.031, .03], [.038, .038], [0, .038]], plain("#0d0f1c", .2), [0, 0, 0]);
  k.turned([[0, .069], [.027, .069], [.028, .077], [.036, .08], [.036, .085], [.03, .089], [0, .09]], M.brass, [0, 0, 0], 40);
  k.cyl(.027, .027, .002, inlay, [0, .0905, 0]);
  const pen = new Kit(), cane = plain("#b98a45", .5);
  pen.cyl(.0042, .005, .15, cane, [.105, 0, 0], [0, 0, 1.571]);
  for (const x of [.045, .09, .14]) pen.cyl(.0056, .0056, .003, plain("#6e4a20", .6), [x, 0, 0], [0, 0, 1.571]);
  pen.add(new THREE.ConeGeometry(.0036, .034, 12), M.silver, [.014, 0, 0], [0, 0, 1.571]);
  k.put(pen, [.005, .0215, .058], -.32); pen.g.rotation.z = .07;
  k.g.scale.set(1.12, 1.09, 1.12);
  return k;
}

/** Everything in one room: meshes, what they stand for, and what one cannot walk through. */
export class Room {
  readonly group = new THREE.Group();
  readonly things = new Map<string, { thing: Thing; group: THREE.Group }>();
  readonly solids: Rect[] = [];
  readonly lights = new THREE.Group();
  readonly rnd = seeded(29);
  place(id: string, da: string, en: string, evidence: Evidence, k: Kit, o: { at?: P3; turn?: number; solid?: boolean; note?: [string, string] } = {}): Kit {
    if (o.at) k.g.position.set(...o.at);
    if (o.turn) k.g.rotation.y = o.turn;
    this.group.add(k.g);
    k.g.traverse((m) => { m.userData.thing = id; });
    this.things.set(id, { thing: { id, label: { da, en }, evidence, note: o.note && { da: o.note[0], en: o.note[1] } }, group: k.g });
    if (o.solid) {
      k.g.updateMatrixWorld(true);
      const b = new THREE.Box3().setFromObject(k.g);
      this.solids.push({ x0: b.min.x, z0: b.min.z, x1: b.max.x, z1: b.max.z });
    }
    return k;
  }
  /** Daylight through the windows. `from` is the direction of the sun, `to` the point it is aimed at. */
  sun(color: string, strength: number, from: P3, to: P3, reach = 5) {
    const l = new THREE.DirectionalLight(color, strength), c = l.shadow.camera;
    l.position.set(...from); l.target.position.set(...to); l.castShadow = true;
    l.shadow.mapSize.set(2048, 2048); l.shadow.bias = -.0004; l.shadow.normalBias = .015; l.shadow.radius = 4;
    c.left = c.bottom = -reach; c.right = c.top = reach; c.near = .5; c.far = 25;
    this.lights.add(l, l.target);
  }
  glow(color: string, strength: number, at: P3, shadow = false) {
    const l = new THREE.PointLight(color, strength, 0, 1.6); l.position.set(...at);
    if (shadow) { l.castShadow = true; l.shadow.mapSize.set(1024, 1024); l.shadow.bias = -.002; l.shadow.normalBias = .03; l.shadow.radius = 6; }
    this.lights.add(l);
  }
}
