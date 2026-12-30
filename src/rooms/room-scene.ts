import * as THREE from "three";
import { RoomEnvironment } from "three/addons/environments/RoomEnvironment.js";
import { manuscriptUrl, type CatalogueEntry } from "../model/catalogue";
import { Kit, M, Room } from "./kit";
import { ROOM_TEXTS } from "./texts";
import type { Evidence, P3, RoomDef, View } from "./types";
import { Ground, type Spot } from "./walk";

export const EVIDENCE_COLOUR: Record<Evidence, string> = { source: "#7fa89d", guess: "#d9a441", added: "#5b78c9" };
const EYE = 1.62, SPEED = 1.5, FOV = 62;
const angles = (at: P3, look: P3): [yaw: number, pitch: number] => { const d = look.map((v, i) => v - at[i]!) as P3; return [Math.atan2(-d[0], -d[2]), Math.atan2(d[1], Math.hypot(d[0], d[2]))]; };
const ease = (t: number) => t * t * (3 - 2 * t);
const near = (a: number, b: number) => b + Math.atan2(Math.sin(a - b), Math.cos(a - b));

export interface RoomEvents { select(id: string): void; hover(id: string | null): void; atDesk(yes: boolean): void; open(): void; read(): void }

/** Draws a room and moves the visitor through it. */
export class RoomScene {
  readonly room = new Room();
  readonly ground: Ground;
  readonly canvas: HTMLCanvasElement;
  readonly camera = new THREE.PerspectiveCamera(FOV, 1, .03, 60);
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private yaw = 0;
  private pitch = 0;
  private view: View | null = null;
  private keys = new Set<string>();
  private tour: { points: THREE.Vector3[]; ends: [number, number, number, number]; look: View; t: number; length: number; desk: boolean } | null = null;
  private frame = 0;
  private last = 0;
  private dirty = true;
  private press: { x: number; y: number; moved: boolean } | null = null;
  private desk = false;
  private marker: THREE.Mesh;
  private flat = new Map<THREE.Mesh, THREE.Material | THREE.Material[]>();
  private resize: ResizeObserver;
  private reduced = matchMedia("(prefers-reduced-motion: reduce)");
  paused = false;

  constructor(readonly def: RoomDef, ms: CatalogueEntry, private host: HTMLElement, private on: RoomEvents, loaded: () => void, failed: (url: string) => void) {
    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.shadowMap.enabled = true; this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping; this.renderer.toneMappingExposure = 1;
    this.canvas = this.renderer.domElement; host.append(this.canvas);
    const pmrem = new THREE.PMREMGenerator(this.renderer), env = new RoomEnvironment();
    this.scene.environment = pmrem.fromScene(env, .04).texture; this.scene.environmentIntensity = .3; env.dispose(); pmrem.dispose();
    this.scene.background = new THREE.Color("#cdd6d8");
    def.build(this.room);
    this.layManuscript(ms, loaded, failed);
    if (def.grey) this.print();
    this.scene.add(this.room.group, this.room.lights);
    this.ground = new Ground(def.size.w, def.size.l, this.room.solids);
    this.marker = new THREE.Mesh(new THREE.RingGeometry(.11, .14, 40), new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: .75, depthWrite: false }));
    this.marker.rotation.x = -Math.PI / 2; this.marker.visible = false; this.scene.add(this.marker);
    // Nothing in the room moves, so the shadows are drawn once
    this.renderer.shadowMap.autoUpdate = false; this.renderer.shadowMap.needsUpdate = true;

    this.canvas.addEventListener("pointerdown", this.down); this.canvas.addEventListener("pointermove", this.move);
    this.canvas.addEventListener("pointerup", this.up); this.canvas.addEventListener("pointercancel", () => { this.press = null; });
    this.canvas.addEventListener("pointerleave", () => { this.marker.visible = false; this.invalidate(); on.hover(null); });
    this.canvas.addEventListener("wheel", this.wheel, { passive: false });
    this.resize = new ResizeObserver(() => this.fit()); this.resize.observe(host);
    this.jump(def.start); this.fit();
    this.frame = requestAnimationFrame(this.loop);
  }

  /** Takes the colour out of everything that was not added. */
  private print(): void {
    const done = new Map<THREE.Material, THREE.Material>();
    const grey = (m: THREE.Material) => {
      let g = done.get(m);
      if (!g) {
        done.set(m, g = m.clone());
        g.onBeforeCompile = (s) => { s.fragmentShader = s.fragmentShader.replace("#include <dithering_fragment>", "#include <dithering_fragment>\nfloat ink = dot(gl_FragColor.rgb, vec3(.3, .59, .11)); gl_FragColor.rgb = vec3(mix(ink, smoothstep(0., 1., ink), .7));"); };
        g.customProgramCacheKey = () => "print";
      }
      return g;
    };
    for (const { thing, group } of this.room.things.values()) if (thing.evidence !== "added") group.traverse((o) => { if (o instanceof THREE.Mesh) o.material = Array.isArray(o.material) ? o.material.map(grey) : grey(o.material); });
    this.scene.background = new THREE.Color("#d2d2d2");
  }
  /** Walls, floor and other things as large as the room itself. */
  isShell(id: string): boolean { const g = this.room.things.get(id)?.group, s = g && new THREE.Box3().setFromObject(g).getSize(new THREE.Vector3()); return !s || Math.max(s.x, s.y, s.z) > 3; }

  /** Lays a manuscript on the desk at its real size: the first leaf with what is pasted on it today. Replaces the one lying there. */
  layManuscript(ms: CatalogueEntry, loaded: () => void = () => {}, failed: (url: string) => void = () => {}): void {
    const old = this.room.things.get("manuscript"), coloured = this.flat.size > 0;
    if (old) {
      this.setEvidence(false);
      this.room.group.remove(old.group); this.room.things.delete("manuscript");
      old.group.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const m of [o.material].flat()) { (m as THREE.MeshStandardMaterial).map?.dispose(); if (m !== M.paper) m.dispose(); } } });
    }
    const { at, turn } = this.def.manuscript, base = new URL(manuscriptUrl(ms.id), document.baseURI), k = new Kit();
    const loader = new THREE.TextureLoader(new THREE.LoadingManager(() => { this.renderer.shadowMap.needsUpdate = true; this.invalidate(); loaded(); }, undefined, failed));
    const [leaf] = ms.desk.sheets, mid = (b: number[]) => [(b[0]! + b[2]!) / 2000, (b[1]! + b[3]!) / 2000];
    const [cx, cy] = mid(leaf!.box);
    ms.desk.sheets.forEach(({ image, box }, i) => {
      const map = loader.load(new URL(image, base).href, () => this.invalidate()); map.colorSpace = THREE.SRGBColorSpace; map.anisotropy = 8;
      const [x, y] = mid(box), m = k.box((box[2] - box[0]) / 1000, .0006, (box[3] - box[1]) / 1000, M.paper, [x! - cx!, .001 + i * .0012, y! - cy!], [0, 0, 0], 0), side = m.material as THREE.Material;
      m.material = [side, side, new THREE.MeshStandardMaterial({ map, roughness: .95 }), side, side, side];
    });
    const note = this.def.manuscript.notes?.[ms.id] ?? { da: `${ROOM_TEXTS.da.msAdded} ${ms.shelfmark}.`, en: `${ROOM_TEXTS.en.msAdded} ${ms.shelfmark}.` };
    this.room.place("manuscript", ms.desk.label.da, ms.desk.label.en, "added", k, { at, turn, note: [note.da, note.en] });
    if (coloured) this.setEvidence(true);
    this.invalidate();
  }

  // --- moving ------------------------------------------------------------------------------------------------

  jump(v: View): void {
    this.tour = null; this.camera.position.set(...v.at); [this.yaw, this.pitch] = angles(v.at, v.look);
    this.view = v; this.setDesk(false); this.lens(); this.aim();
  }
  /** Walks to where the desk can be read, and bends over it. */
  goToDesk(): void { this.walk([this.def.desk.at[0], this.def.desk.at[2]], this.def.desk, true); }
  /** Turns towards a thing; walks closer if it is far away. */
  lookAt(id: string): void {
    const g = this.room.things.get(id)?.group; if (!g) return;
    const box = new THREE.Box3().setFromObject(g), c = box.getCenter(new THREE.Vector3()), s = box.getSize(new THREE.Vector3()), size = Math.max(s.x, s.y, s.z);
    if (size > 3) { const me = this.camera.position; this.walk([me.x, me.z], { at: [me.x, EYE, me.z], look: [c.x, c.y, c.z] }, false); return; }
    const want = Math.min(2.6, .75 + size * 1.25), p = this.camera.position, from = Math.atan2(p.x - c.x, p.z - c.z);
    // Try spots around the thing at the wanted distance, preferring the visitor's side
    let best: Spot | null = null, score = Infinity;
    for (let i = 0; i < 32; i++) for (const f of [1, 1.3, .75]) {
      const a = from + (i % 2 ? 1 : -1) * Math.ceil(i / 2) * .196, q: Spot = [c.x + Math.sin(a) * want * f, c.z + Math.cos(a) * want * f];
      const e = Math.abs(i / 32) + Math.abs(f - 1); if (e < score && this.ground.free(q)) { score = e; best = q; }
    }
    const [x, z] = best ?? [p.x, p.z]; this.walk([x, z], { at: [x, EYE, z], look: [c.x, c.y, c.z] }, false);
  }
  private walk(to: Spot, look: View | null, desk: boolean): void {
    const p = this.camera.position, way = this.ground.path([p.x, p.z], to); if (!way.length) return;
    this.free();
    const points = [p.clone(), ...way.map(([x, z]) => new THREE.Vector3(x, EYE, z))];
    // At the desk the head may lean out over the chair, which the feet cannot
    if (desk && look) points.push(new THREE.Vector3(...look.at));
    const length = points.reduce((n, q, i) => n + (i ? q.distanceTo(points[i - 1]!) : 0), 0);
    const end = points[points.length - 1]!, last = look ? angles(look.at[0] === end.x ? look.at : [end.x, end.y, end.z], look.look) : [this.heading(points), -.06];
    this.setDesk(false);
    this.tour = { points, ends: [this.yaw, this.pitch, near(last[0]!, this.yaw), last[1]!], look: look ?? this.def.start, t: 0, length, desk };
    if (this.reduced.matches) this.tour.t = 1;
  }
  private heading(points: THREE.Vector3[]): number { const b = points[points.length - 1]!, a = points[points.length - 2]!; return b.distanceTo(a) < .05 ? this.yaw : Math.atan2(a.x - b.x, a.z - b.z); }

  /** Leaves a fixed view: normal lens, eyes at normal height, feet on free floor. */
  private free(): void {
    if (this.view) { this.view = null; this.lens(); }
    const p = this.camera.position;
    if (!this.ground.free([p.x, p.z])) { const [q] = this.ground.path([p.x, p.z], [p.x, p.z]); if (q && !this.desk) p.set(q[0], EYE, q[1]); }
  }
  private setDesk(yes: boolean): void { if (yes !== this.desk) { this.desk = yes; this.on.atDesk(yes); } }

  private loop = (now: number) => {
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(.05, (now - this.last) / 1000); this.last = now;
    if (this.paused) return;
    if (this.tour) this.travel(dt); else if (this.keys.size) this.stride(dt);
    if (!this.dirty) return;
    this.dirty = false; this.renderer.render(this.scene, this.camera);
  };
  private travel(dt: number): void {
    const o = this.tour!; o.t = Math.min(1, o.t + dt / Math.max(.8, o.length / SPEED + .5));
    let s = ease(o.t) * o.length, i = 1;
    while (i < o.points.length - 1 && s > o.points[i]!.distanceTo(o.points[i - 1]!)) { s -= o.points[i]!.distanceTo(o.points[i - 1]!); i++; }
    const a = o.points[i - 1]!, b = o.points[i]!, d = b.distanceTo(a);
    this.camera.position.lerpVectors(a, b, d ? Math.min(1, s / d) : 1);
    const k = ease(o.t); this.yaw = o.ends[0] + (o.ends[2] - o.ends[0]) * k; this.pitch = o.ends[1] + (o.ends[3] - o.ends[1]) * k;
    this.aim();
    if (o.t >= 1) { this.tour = null; if (o.desk) { [this.yaw, this.pitch] = angles(o.look.at, o.look.look); this.aim(); this.setDesk(true); } }
  }
  private stride(dt: number): void {
    const has = (...k: string[]) => k.some((q) => this.keys.has(q)) ? 1 : 0;
    const turn = has("ArrowLeft") - has("ArrowRight"), ahead = has("ArrowUp", "w") - has("ArrowDown", "s"), side = has("d") - has("a");
    if (!turn && !ahead && !side) return;
    this.yaw += turn * dt * 1.4;
    if (ahead || side) {
      this.leaveDesk();
      const n = Math.hypot(ahead, side) || 1, v = dt * SPEED / n, p = this.camera.position, sin = Math.sin(this.yaw), cos = Math.cos(this.yaw);
      const [x, z] = this.ground.step([p.x, p.z], (-sin * ahead + cos * side) * v, (-cos * ahead - sin * side) * v);
      p.x = x; p.z = z; p.y += (EYE - p.y) * Math.min(1, dt * 6);
    }
    this.aim();
  }
  private leaveDesk(): void {
    if (this.desk) { const p = this.camera.position, [q] = this.ground.path([p.x, p.z], [p.x, p.z]); this.setDesk(false); if (q) p.set(q[0], p.y, q[1]); }
    this.free();
  }
  key(name: string, down: boolean): boolean {
    const k = name.length === 1 ? name.toLowerCase() : name;
    if (!["ArrowUp", "ArrowDown", "ArrowLeft", "ArrowRight", "w", "a", "s", "d"].includes(k)) return false;
    if (down) { this.tour = null; this.keys.add(k); } else this.keys.delete(k);
    return true;
  }
  releaseKeys(): void { this.keys.clear(); }
  get resting(): boolean { return !this.tour && !this.keys.size; }

  // --- looks -------------------------------------------------------------------------------------------------

  /** Colours everything by how well it is supported. */
  setEvidence(on: boolean): void {
    if (on === this.flat.size > 0) return;
    if (!on) { this.flat.forEach((m, mesh) => { mesh.material = m; }); this.flat.clear(); this.invalidate(); return; }
    const mats = Object.fromEntries(Object.entries(EVIDENCE_COLOUR).map(([k, c]) => [k, new THREE.MeshStandardMaterial({ color: c, roughness: .9, side: THREE.DoubleSide })])) as unknown as Record<Evidence, THREE.Material>;
    for (const { thing, group } of this.room.things.values()) group.traverse((o) => { if (o instanceof THREE.Mesh) { this.flat.set(o, o.material); o.material = mats[thing.evidence]; } });
    this.invalidate();
  }
  private lens(): void {
    const w = this.host.clientWidth || 1, h = this.host.clientHeight || 1, v = this.view, c = this.camera;
    c.aspect = w / h;
    let fov = v?.fov ?? FOV;
    // Narrow windows keep the width of the picture instead of its height
    const least = v?.shift ? 1.32 : 1; if (c.aspect < least) fov = 2 * Math.atan(Math.tan(fov * Math.PI / 360) * Math.min(1.9, least / c.aspect)) * 180 / Math.PI;
    c.fov = fov;
    if (v?.shift) { const f = Math.tan((v.fov ?? FOV) * Math.PI / 360) / Math.tan(fov * Math.PI / 360) * h; c.setViewOffset(w, h, v.shift[0] * f, v.shift[1] * f, w, h); } else c.clearViewOffset();
    c.updateProjectionMatrix(); this.invalidate();
  }
  private aim(): void { this.camera.rotation.set(this.pitch, this.yaw, 0, "YXZ"); this.invalidate(); }
  private fit(): void { this.renderer.setPixelRatio(Math.min(2, devicePixelRatio)); this.renderer.setSize(Math.max(1, this.host.clientWidth), Math.max(1, this.host.clientHeight)); this.lens(); }
  invalidate(): void { this.dirty = true; }
  /** Draws at once and returns the picture; for checks. */
  picture(): string { this.renderer.render(this.scene, this.camera); return this.canvas.toDataURL("image/png"); }

  // --- pointer -----------------------------------------------------------------------------------------------

  private hit(e: PointerEvent): { id: string; point: THREE.Vector3 } | null {
    const r = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2((e.clientX - r.left) / r.width * 2 - 1, 1 - (e.clientY - r.top) / r.height * 2), this.camera);
    const h = ray.intersectObject(this.room.group, true).find((q) => q.object.visible && q.object.userData.thing !== "curtains");
    return h ? { id: h.object.userData.thing as string, point: h.point } : null;
  }
  private onFloor = (h: { id: string; point: THREE.Vector3 }) => h.point.y < .03 && h.point.z > 0 && this.ground.free([h.point.x, h.point.z]);
  private down = (e: PointerEvent) => { if (e.isPrimary && e.button === 0) { this.press = { x: e.clientX, y: e.clientY, moved: false }; this.canvas.setPointerCapture(e.pointerId); } };
  private move = (e: PointerEvent) => {
    const p = this.press;
    if (!p) {
      if (e.pointerType !== "mouse" || this.tour) return;
      const h = this.hit(e), floor = !!h && this.onFloor(h); this.marker.visible = floor; if (floor) this.marker.position.set(h.point.x, .016, h.point.z);
      this.canvas.style.cursor = h?.id === "manuscript" || h?.id === this.def.reading?.thing || floor ? "pointer" : ""; this.on.hover(floor ? null : h?.id ?? null); this.invalidate(); return;
    }
    const dx = e.clientX - p.x, dy = e.clientY - p.y;
    if (!p.moved && Math.hypot(dx, dy) < 5) return;
    if (!p.moved) { p.moved = true; this.tour = null; this.marker.visible = false; if (this.view) { this.view = null; this.lens(); } }
    const k = this.camera.fov * Math.PI / 180 / this.host.clientHeight; this.yaw += dx * k; this.pitch = Math.max(-1.35, Math.min(1.2, this.pitch + dy * k)); p.x = e.clientX; p.y = e.clientY; this.aim();
  };
  private up = (e: PointerEvent) => {
    const p = this.press; this.press = null; if (!p || p.moved) return;
    const h = this.hit(e); if (!h) return;
    if (h.id === this.def.reading?.thing) { this.on.select(h.id); this.on.read(); }
    else if (h.id === "manuscript") this.on.open(); else if (this.onFloor(h)) { this.marker.visible = false; this.walk([h.point.x, h.point.z], null, false); } else this.on.select(h.id);
  };
  private wheel = (e: WheelEvent) => {
    e.preventDefault(); this.tour = null; this.leaveDesk();
    const p = this.camera.position, d = -Math.sign(e.deltaY) * .16, [x, z] = this.ground.step([p.x, p.z], -Math.sin(this.yaw) * d, -Math.cos(this.yaw) * d); p.set(x, EYE, z); this.aim();
  };

  dispose(): void {
    cancelAnimationFrame(this.frame); this.resize.disconnect(); this.setEvidence(false);
    this.scene.traverse((o) => { if (o instanceof THREE.Mesh) { o.geometry.dispose(); for (const m of [o.material].flat() as THREE.Material[]) { for (const v of Object.values(m)) if (v instanceof THREE.CanvasTexture) v.dispose(); m.dispose(); } } });
    this.scene.environment?.dispose(); this.renderer.dispose(); this.canvas.remove();
  }
}
