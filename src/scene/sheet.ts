import * as THREE from "three";
import { Line2 } from "three/addons/lines/Line2.js";
import { LineGeometry } from "three/addons/lines/LineGeometry.js";
import { LineMaterial } from "three/addons/lines/LineMaterial.js";
import type { Box, Piece } from "../model/manuscript";
import { bend, patchFromOutline, type Patch } from "./geometry";
import type { Vertex } from "./fold";

/** `warp`, if given, moves every point afterwards (in mm on the leaf, y down); `warpKey` says when it has changed. */
export interface Pose { angles: [number, number]; offset: number; z: number; warp?: (v: Vertex) => void; warpKey?: string }

/** One piece of paper: two printed faces, a thin edge, an optional outline and optional highlights. */
export class Sheet {
  readonly group = new THREE.Group();
  readonly mesh: THREE.Mesh<THREE.BufferGeometry, THREE.MeshLambertMaterial[]>;
  readonly outline: Line2;
  readonly highlights = new Map<string, THREE.Mesh>();
  private patch: Patch;
  private maps: THREE.Texture[];
  private key = "";

  /** facesUp: the front of the piece lies on the recto side of the leaf. */
  constructor(readonly piece: Piece, readonly facesUp: boolean, private hinge: number, private length: number,
    private thickness: number, images: { front: THREE.Texture; back: THREE.Texture }, private plain: [string, string],
    creases: { across: number[]; down: number[] } = { across: [], down: [] }) {
    this.patch = patchFromOutline(piece.outline, creases.across, creases.down);
    const { cols, rows, points, border } = this.patch;
    const n = points.length / 2, b = border.length;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(new Float32Array((2 * n + 2 * b) * 3), 3).setUsage(THREE.DynamicDrawUsage));
    g.setAttribute("normal", new THREE.BufferAttribute(new Float32Array((2 * n + 2 * b) * 3), 3).setUsage(THREE.DynamicDrawUsage));

    const uv = new Float32Array((2 * n + 2 * b) * 2);
    const front = piece.box, back = piece.backBox ?? front;
    const [recto, verso] = facesUp ? [front, back] : [back, front];
    const at = ([x0, y0, x1, y1]: Box, i: number) => [(points[2 * i]! - x0) / (x1 - x0), 1 - (points[2 * i + 1]! - y0) / (y1 - y0)] as const;
    for (let i = 0; i < n; i++) {
      const [u, v] = at(recto, i), [s, t] = at(verso, i);
      uv.set([u, v], 2 * i);                // seen from the recto side
      uv.set([1 - s, t], 2 * (n + i));      // seen from the verso side
    }
    g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));

    const up: number[] = [], down: number[] = [], edge: number[] = [];
    for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
      const a = r * (cols + 1) + c, d = a + 1, e = a + cols + 1, f = e + 1;
      up.push(a, e, d, d, e, f);
      down.push(n + a, n + d, n + e, n + d, n + f, n + e);
    }
    for (let i = 0; i < b; i++) {
      const j = (i + 1) % b, t = 2 * n, l = 2 * n + b;
      edge.push(t + i, t + j, l + i, t + j, l + j, l + i);
    }
    g.setIndex([...up, ...down, ...edge]);
    g.addGroup(0, up.length, 0); g.addGroup(up.length, down.length, 1); g.addGroup(up.length + down.length, edge.length, 2);

    this.maps = facesUp ? [images.front, images.back] : [images.back, images.front];
    if (!facesUp) this.plain = [plain[1], plain[0]];
    const paper = (map: THREE.Texture) => new THREE.MeshLambertMaterial({ map, side: THREE.FrontSide });
    this.mesh = new THREE.Mesh(g, [paper(this.maps[0]!), paper(this.maps[1]!),
      new THREE.MeshLambertMaterial({ color: "#cfc3a8", side: THREE.DoubleSide })]);
    this.mesh.castShadow = this.mesh.receiveShadow = true;
    if (piece.lost) {        // a ghost: what is not preserved can be seen through
      for (const m of this.mesh.material) { m.map = null; m.color.set("#f3ead2"); m.transparent = true; m.opacity = 0.32; m.depthWrite = false; }
      this.mesh.castShadow = false;
    }
    this.mesh.frustumCulled = false;
    this.mesh.userData.id = piece.id;

    this.outline = new Line2(new LineGeometry(), new LineMaterial({ color: "#00705c", linewidth: 3 }));
    this.outline.frustumCulled = false;
    this.outline.visible = false;
    this.group.add(this.mesh, this.outline);
  }

  addHighlight(id: string, side: "front" | "back", map: THREE.Texture): void {
    const up = (side === "front") === this.facesUp;
    const all = this.mesh.geometry, face = all.groups[up ? 0 : 1]!;
    const g = new THREE.BufferGeometry();
    for (const name of ["position", "normal", "uv"]) g.setAttribute(name, all.getAttribute(name));
    g.setIndex(all.index); g.setDrawRange(face.start, face.count);
    const m = new THREE.Mesh(g, new THREE.MeshBasicMaterial({ map, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -2 }));
    m.frustumCulled = false; m.visible = false; m.raycast = () => {};
    this.highlights.set(id, m);
    this.group.add(m);
  }

  /** Shows another picture on the front, or the photograph again. */
  setFront(map: THREE.Texture | null): void {
    const m = this.mesh.material[this.facesUp ? 0 : 1]!;
    m.map = map ?? this.maps[this.facesUp ? 0 : 1]!;
    m.color.set("#ffffff");
    m.needsUpdate = true;
  }

  setPlain(plain: boolean): void {
    if (this.piece.lost) return;
    this.mesh.material.slice(0, 2).forEach((m, i) => {
      m.map = plain ? null : this.maps[i]!;
      m.color.set(plain ? this.plain[i]! : "#ffffff");
      m.needsUpdate = true;
    });
  }

  /** Whether the outline is drawn on the recto-facing side; it follows the side the reader sees. */
  update(pose: Pose, outlineUp: boolean): void {
    const key = [...pose.angles, pose.offset, pose.z, outlineUp, pose.warpKey ?? ""].join();
    if (key === this.key) return;
    this.key = key;
    const { points, border } = this.patch, n = points.length / 2, b = border.length, half = this.thickness / 2;
    const pos = this.mesh.geometry.getAttribute("position") as THREE.BufferAttribute;
    const nor = this.mesh.geometry.getAttribute("normal") as THREE.BufferAttribute;
    const v: Vertex = { x: 0, y: 0, z: 0, nx: 0, ny: 0, nz: 0 }, warp = pose.warp;
    const at = (src: number, h: number, sign: number) => {
      const p = bend(points[2 * src]! - this.hinge, pose.offset + h, this.length, pose.angles);
      Object.assign(v, { x: this.hinge + p.x, y: points[2 * src + 1]!, z: pose.z + p.z, nx: sign * p.nx, ny: 0, nz: sign * p.nz });
      warp?.(v);
      return v;
    };
    const put = (i: number, src: number, h: number, sign: number) => {
      at(src, h, sign);
      pos.setXYZ(i, v.x, -v.y, v.z);
      nor.setXYZ(i, v.nx, -v.ny, v.nz);
    };
    for (let i = 0; i < n; i++) { put(i, i, half, 1); put(n + i, i, -half, -1); }
    for (let i = 0; i < b; i++) { put(2 * n + i, border[i]!, half, 1); put(2 * n + b + i, border[i]!, -half, 1); }
    pos.needsUpdate = nor.needsUpdate = true;
    this.mesh.geometry.computeBoundingSphere();
    this.mesh.geometry.computeBoundingBox();

    const line: number[] = [], h = outlineUp ? half + 0.15 : -half - 0.15;
    for (let i = 0; i <= b; i++) {
      at(border[i % b]!, h, 1);
      line.push(v.x, -v.y, v.z);
    }
    this.outline.geometry.setPositions(line);
  }

  dispose(): void {
    this.mesh.geometry.dispose();
    this.mesh.material.forEach((m) => m.dispose());
    this.maps.forEach((t) => t.dispose());
    this.outline.geometry.dispose(); this.outline.material.dispose();
    for (const m of this.highlights.values()) {
      const mat = m.material as THREE.MeshBasicMaterial; mat.map?.dispose(); mat.dispose(); m.geometry.dispose();
    }
  }
}
