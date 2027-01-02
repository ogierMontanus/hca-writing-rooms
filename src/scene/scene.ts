import * as THREE from "three";
import { OrbitControls } from "three/addons/controls/OrbitControls.js";
import type { Box, Manuscript, Piece } from "../model/manuscript";
import { ManuscriptState } from "../model/state";
import { Folder } from "./fold";
import { turnAngles } from "./geometry";
import { Sheet, type Pose } from "./sheet";

const GAP = 0.45;                 // visual distance between layers in mm; the paper itself is thinner
const DURATION = 1.15;            // seconds for one full turn
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const PLAIN: Record<Piece["kind"], [string, string]> = { leaf: ["#f0e4c4", "#e2d2a8"], pasted: ["#8cc9b8", "#d5e8e1"], loose: ["#f0e4c4", "#e2d2a8"] };

export interface SceneEvents {
  change(): void;                 // anything moved or came to rest
  hover(id: string | null): void;
  select(id: string): void;
}

/** Draws the manuscript and turns pointer gestures into requests to the state. */
export class ManuscriptScene {
  readonly state: ManuscriptState;
  readonly canvas: HTMLCanvasElement;
  private renderer: THREE.WebGLRenderer;
  private scene = new THREE.Scene();
  private camera = new THREE.PerspectiveCamera(32, 1, 50, 6000);
  private controls: OrbitControls;
  private sheets = new Map<string, Sheet>();
  readonly folder: Folder | null = null;
  private hinge: number;
  private length: number;
  private height: number;
  /** Right and lower edge of everything on the table, loose sheets included. */
  private right: number;
  private bottom: number;
  /** No turning or lifting by pointer, e.g. during the 4D view. */
  locked = false;
  private focused: Box | null = null;
  private marked = false;
  private pointed = new Set<string>();
  private frame = 0;
  private last = 0;
  private dirty = true;
  private resize: ResizeObserver;
  private reduced = matchMedia("(prefers-reduced-motion: reduce)");
  private gesture: { id: string; x: number; start: number; sign: number; moved: boolean } | null = null;

  constructor(m: Manuscript, private host: HTMLElement, base: string, private on: SceneEvents,
    loaded: () => void, fail: (url: string) => void) {
    this.state = new ManuscriptState(m);
    const points = m.pieces.filter((p) => p.kind !== "loose").flatMap((p) => [...p.outline, ...(p.missing ?? [])]);
    const all = m.pieces.flatMap((p) => [...p.outline, ...(p.missing ?? [])]);
    const xs = points.map((q) => q[0]);
    this.hinge = Math.min(...xs) - 0.5;
    this.length = Math.max(...xs) - this.hinge;
    this.height = Math.max(...points.map((q) => q[1]));
    this.right = Math.max(...all.map((q) => q[0]));
    this.bottom = Math.max(...all.map((q) => q[1]));

    this.renderer = new THREE.WebGLRenderer({ antialias: true });
    this.renderer.shadowMap.enabled = true;
    this.renderer.shadowMap.type = THREE.PCFShadowMap;
    this.canvas = this.renderer.domElement;
    host.append(this.canvas);
    this.scene.background = new THREE.Color("#53585a");

    this.scene.add(new THREE.AmbientLight("#ffffff", 2.1));
    const lamp = new THREE.DirectionalLight("#fff8ea", 1.25), cy = -this.height / 2;
    lamp.position.set(this.hinge - 260, cy + 320, 620);
    lamp.target.position.set(this.hinge, cy, 0);
    lamp.castShadow = true;
    lamp.shadow.mapSize.set(2048, 2048);
    lamp.shadow.radius = 5;
    lamp.shadow.bias = -0.0006; lamp.shadow.normalBias = 0.6;
    const reach = m.pieces.some((p) => p.kind === "loose") ? 620 : 330;
    Object.assign(lamp.shadow.camera, { left: -reach, right: reach, top: reach, bottom: -reach, near: 100, far: 1500 });
    this.scene.add(lamp, lamp.target);

    const table = new THREE.Mesh(new THREE.PlaneGeometry(4000, 4000), new THREE.MeshLambertMaterial({ color: "#5d6365" }));
    table.position.set(this.hinge, cy, -1);
    table.receiveShadow = true;
    this.scene.add(table);

    const loader = new THREE.TextureLoader(new THREE.LoadingManager(loaded, undefined, fail));
    const texture = (file: string) => {
      const t = loader.load(new URL(file, base).href, () => this.invalidate());
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.renderer.capabilities.getMaxAnisotropy();
      return t;
    };
    const ys = points.map((q) => q[1]);
    if (m.folding) this.folder = new Folder(m.folding, [Math.min(...xs), Math.min(...ys), Math.max(...xs), this.height],
      -m.thickness.value / 2, (this.state.leaves.length - 1) * GAP + m.thickness.value / 2);
    const creases = (p: Piece) => {
      const px = p.outline.map((q) => q[0]), py = p.outline.map((q) => q[1]);
      const frac = (axis: "x" | "y", v: number[]) => (m.folding?.steps ?? []).flatMap((s) =>
        s.turn || s.axis !== axis ? [] : [(s.at - Math.min(...v)) / (Math.max(...v) - Math.min(...v))]);
      return { across: frac("x", px), down: frac("y", py) };
    };
    const blank = () => ({ front: new THREE.Texture(), back: new THREE.Texture() });
    const add = (key: string, p: Piece) => {
      const images = p.lost ? blank() : { front: texture(p.front.image), back: texture(p.back.image) };
      const sheet = new Sheet(p, p.attach?.side !== "verso", this.hinge, this.length, m.thickness.value, images, PLAIN[p.kind], creases(p));
      for (const h of p.highlights ?? []) sheet.addHighlight(h.id, h.side, texture(h.image));
      this.sheets.set(key, sheet);
      this.scene.add(sheet.group);
    };
    for (const p of m.pieces) {
      add(p.id, p);
      if (p.missing) {
        const xs = p.missing.map((q) => q[0]), ys = p.missing.map((q) => q[1]);
        add(`${p.id}:lost`, { ...p, outline: p.missing, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)], lost: true, highlights: [] });
      }
    }

    this.controls = new OrbitControls(this.camera, this.canvas);
    this.controls.maxPolarAngle = Math.PI * 0.46;
    this.controls.minDistance = 120; this.controls.maxDistance = 1800;
    this.controls.addEventListener("change", () => this.invalidate());
    this.camera.up.set(0, 1, 0);

    // Capture: a gesture on a piece of paper must reach us before the camera controls see it.
    this.canvas.addEventListener("pointerdown", this.down, { capture: true });
    this.canvas.addEventListener("pointermove", this.move);
    this.canvas.addEventListener("pointerup", this.up);
    this.canvas.addEventListener("pointercancel", this.up);
    this.canvas.addEventListener("pointerleave", () => this.point(null));

    this.resize = new ResizeObserver(() => this.fit());
    this.resize.observe(host);
    this.fit();
    this.resetView();
    this.frame = requestAnimationFrame(this.loop);
  }

  resetView(): void {
    this.aim = null;
    if (this.focused) this.aimAt(this.focused);
    else if (this.folder && this.state.foldGoal > 0) this.aimAtFold();
    const { target, position } = this.aim ?? this.home();
    this.aim = null;
    this.controls.target.copy(target);
    this.camera.position.copy(position);
    this.controls.update();
    this.invalidate();
  }

  /** Moves the camera towards (factor > 1) or away from the point it looks at, within the same limits as the wheel. */
  zoom(factor: number): void {
    const { target, minDistance, maxDistance } = this.controls;
    const offset = this.camera.position.clone().sub(target);
    offset.setLength(THREE.MathUtils.clamp(offset.length() / factor, minDistance, maxDistance));
    this.camera.position.copy(target).add(offset);
    this.controls.update();
    this.invalidate();
  }

  turn(direction: 1 | -1): boolean { const ok = this.state.turn(direction); if (ok) this.changed(); return ok; }
  /** Unfolds (-1) or folds (1) the letter to its next resting point, or to a given one. */
  fold(direction: 1 | -1): boolean { const ok = this.state.foldStep(direction); if (ok) { this.aimAtFold(); this.changed(); } return ok; }
  foldTo(at: number): boolean { const ok = this.state.foldTo(at); if (ok) { this.aimAtFold(); this.changed(); } return ok; }

  /** Camera position and target the view glides to, e.g. the folded letter. */
  private aim: { target: THREE.Vector3; position: THREE.Vector3 } | null = null;
  private view(c: THREE.Vector3, spanX: number, spanY: number, tilt = 0.36) {
    const tan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov / 2));
    const d = Math.max(spanY / (2 * tan), spanX / (2 * tan * this.camera.aspect)) * 1.06;
    return { target: c, position: new THREE.Vector3(c.x, c.y - d * tilt, d * Math.sqrt(1 - tilt * tilt)) };
  }
  private home() {
    const left = this.hinge - this.length, right = Math.max(this.hinge + this.length, this.right);
    return this.view(new THREE.Vector3((left + right) / 2, -this.bottom / 2, 0), right - left + 30, this.bottom + 40);
  }
  /** Looks almost straight down at a rectangle, with a margin: for reading. */
  private aimAt([x0, y0, x1, y1]: Box): void { this.aim = this.view(new THREE.Vector3((x0 + x1) / 2, -(y0 + y1) / 2, 0), (x1 - x0) * 1.08, (y1 - y0) * 1.08, 0.1); }
  /** Glides to a rectangle in mm on the table, or back to the whole manuscript. */
  focus(box: Box | null): void {
    this.focused = box;
    if (box) this.aimAt(box); else this.aim = this.home();
    this.invalidate();
  }
  /** Opens the manuscript so that this leaf's front faces the reader. */
  openAt(id: string): void { this.state.jump(this.state.leaves.findIndex((l) => l.id === id)); this.changed(); }
  openAfter(turned: number): void { this.state.jump(turned); this.changed(); }
  /** Lays another picture on the front of a piece; null gives the photograph back. */
  setFront(id: string, map: THREE.Texture | null): void { this.sheets.get(id)?.setFront(map); this.invalidate(); }
  /** While folded the camera looks at the packet, a little to the right of it so that the caption has room. */
  private aimAtFold(): void {
    const f = this.folder, goal = this.state.foldGoal;
    if (!f) return;
    if (goal === 0) { this.aim = this.home(); return; }
    const [x0, y0, x1, y1] = f.boxes[goal]!, w = x1 - x0, hgt = y1 - y0;
    const span = Math.max(w * 2.4, 200);
    this.aim = this.view(new THREE.Vector3(x0 + w / 2 - span * 0.18, -(y0 + y1) / 2, 0), span, hgt + 70);
  }
  lift(id: string, up?: boolean): boolean { const ok = this.state.lift(id, up); if (ok) this.changed(); return ok; }
  show(id: string, lifted: boolean): boolean { const ok = this.state.show(id, lifted); if (ok) this.changed(); return ok; }

  setMarked(on: boolean): void { this.marked = on; this.invalidate(); }
  setPlain(on: boolean): void { this.sheets.forEach((s) => s.setPlain(on)); this.invalidate(); }
  setHighlight(id: string, on: boolean): void {
    this.sheets.forEach((s) => { const h = s.highlights.get(id); if (h) h.visible = on; });
    this.invalidate();
  }
  /** Outlines single pieces, for example while their button has the focus. */
  setPointed(ids: string[]): void { this.pointed = new Set(ids); this.invalidate(); }

  private pose(p: Piece): Pose {
    if (p.kind === "loose") return { angles: [0, 0], offset: 0, z: 0 };
    const leaves = this.state.leaves, layers = (side: string) =>
      Math.max(0, ...this.state.pasted.filter((q) => q.attach!.side === side).map((q) => q.attach!.layer));
    const above = layers("recto"), below = layers("verso"), slot = (above + below + 1) * GAP;
    const i = leaves.findIndex((l) => l.id === (p.attach?.to ?? p.id));
    const right = (leaves.length - 1 - i) * slot + below * GAP, left = i * slot + above * GAP;
    const t = this.state.get(leaves[i]!.id);
    if (!p.attach) return { angles: turnAngles(t), offset: 0, z: mix(right, left, t) };
    const l = this.state.get(p.id), offset = (p.attach.side === "recto" ? 1 : -1) * p.attach.layer * GAP;
    if (p.attach.side === "recto") return l > 0 ? { angles: turnAngles(l), offset, z: mix(right, left, l) }
      : { angles: turnAngles(t), offset, z: mix(right, left, t) };
    if (l === 0) return { angles: turnAngles(t), offset, z: mix(right, left, t) };
    const [a, b] = turnAngles(l);
    return { angles: [Math.PI - a, Math.PI - b], offset, z: mix(left, right, l) };
  }

  /** A section behind its leaf gets no outline; the line would show through the paper. */
  private facing({ id, attach }: Piece): boolean {
    return !!attach && (this.state.get(id) > 0 || (this.state.get(attach.to) < 0.5) === (attach.side === "recto"));
  }

  private place(): void {
    const done = this.state.fold, folder = this.folder;
    const warp = folder && done > 0 ? { warp: (v: Parameters<Folder["apply"]>[0]) => folder.apply(v, done), warpKey: `${done}` } : {};
    for (const s of this.sheets.values()) {
      const pose = { ...this.pose(s.piece), ...warp };
      s.update(pose, (pose.angles[0] + pose.angles[1]) / 2 < Math.PI / 2);
      s.outline.visible = this.facing(s.piece) && (this.marked || this.pointed.has(s.piece.id));
    }
  }

  private loop = (now: number) => {
    this.frame = requestAnimationFrame(this.loop);
    const dt = Math.min(0.05, (now - this.last) / 1000);
    this.last = now;
    const moving = this.state.tick(this.reduced.matches ? 1 : dt / DURATION);
    if (this.aim) {
      const k = this.reduced.matches ? 1 : Math.min(1, dt * 3);
      this.controls.target.lerp(this.aim.target, k); this.camera.position.lerp(this.aim.position, k);
      this.controls.update();
      if (this.camera.position.distanceTo(this.aim.position) < 0.5) this.aim = null;
      this.dirty = true;
    }
    if (moving) this.on.change();
    if (!moving && !this.dirty) return;
    this.dirty = false;
    this.place();
    this.renderer.render(this.scene, this.camera);
  };

  private changed(): void { this.invalidate(); this.on.change(); }
  invalidate(): void { this.dirty = true; }

  private fit(): void {
    const w = Math.max(1, this.host.clientWidth), h = Math.max(1, this.host.clientHeight);
    this.renderer.setPixelRatio(Math.min(2, devicePixelRatio));
    this.renderer.setSize(w, h);
    const narrower = Math.abs(this.camera.aspect - w / h) > 0.05;
    this.camera.aspect = w / h;
    this.camera.updateProjectionMatrix();
    if (narrower) this.resetView();
    this.invalidate();
  }

  // --- pointer -----------------------------------------------------------------------------------------------

  private ray(e: PointerEvent): THREE.Raycaster {
    const r = this.canvas.getBoundingClientRect(), ray = new THREE.Raycaster();
    ray.setFromCamera(new THREE.Vector2(((e.clientX - r.left) / r.width) * 2 - 1, 1 - ((e.clientY - r.top) / r.height) * 2), this.camera);
    return ray;
  }
  private hit(e: PointerEvent): string | null {
    const found = this.ray(e).intersectObjects([...this.sheets.values()].map((s) => s.mesh), false)[0];
    return (found?.object.userData.id as string | undefined) ?? null;
  }
  private tableX(e: PointerEvent): number | null {
    const p = this.ray(e).ray.intersectPlane(new THREE.Plane(new THREE.Vector3(0, 0, 1), 0), new THREE.Vector3());
    return p ? p.x : null;
  }

  private down = (e: PointerEvent) => {
    if (this.locked || e.button !== 0 || !e.isPrimary) return;
    const id = this.hit(e), x = this.tableX(e);
    if (!id || x === null || !this.state.hold(id)) return;
    e.stopImmediatePropagation();
    this.canvas.setPointerCapture(e.pointerId);
    const p = this.sheets.get(id)!.piece;
    this.gesture = { id, x, start: this.state.get(id), sign: p.attach?.side === "verso" ? 1 : -1, moved: false };
  };

  private move = (e: PointerEvent) => {
    const g = this.gesture;
    if (!g) { if (e.pointerType === "mouse" && !e.buttons) this.point(this.hit(e)); return; }
    const x = this.tableX(e);
    if (x === null) return;
    const d = (g.sign * (x - g.x)) / (1.7 * this.length);
    if (Math.abs(d) > 0.012) g.moved = true;
    if (g.moved) { this.state.drag(g.start + d); this.changed(); }
  };

  private up = () => {
    const g = this.gesture;
    if (!g) return;
    this.gesture = null;
    this.state.release();
    if (!g.moved) {
      if (this.sheets.get(g.id)!.piece.kind === "pasted") this.state.lift(g.id);
      this.on.select(g.id);
    }
    this.changed();
  };

  private point(id: string | null): void {
    this.canvas.style.cursor = id && this.state.free(id) ? "grab" : "";
    this.on.hover(id);
  }

  // --- output for checks and for the desk in the room --------------------------------------------------------

  /** Straight view from above of a rectangle in mm on the table; x runs from the spine, y down from the leaf's top. */
  snapshotFromAbove([x0, y0, x1, y1]: Box, pxPerMm = 4): string {
    const size = this.renderer.getSize(new THREE.Vector2()), ratio = this.renderer.getPixelRatio();
    const cam = new THREE.OrthographicCamera(x0, x1, -y0, -y1, 1, 2000);
    cam.position.z = 1000;
    this.renderer.setPixelRatio(1);
    this.renderer.setSize((x1 - x0) * pxPerMm, (y1 - y0) * pxPerMm, false);
    this.place();
    this.renderer.render(this.scene, cam);
    const url = this.canvas.toDataURL("image/png");
    this.renderer.setPixelRatio(ratio);
    this.renderer.setSize(size.x, size.y);
    this.invalidate();
    return url;
  }
  /** x position of the common hinge; a point at x lies at 2 * hinge - x once turned over. */
  get hingeX(): number { return this.hinge; }

  dispose(): void {
    cancelAnimationFrame(this.frame);
    this.resize.disconnect();
    this.controls.dispose();
    this.sheets.forEach((s) => s.dispose());
    this.renderer.dispose();
    this.canvas.remove();
  }
}
