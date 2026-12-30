import type * as THREE from "three";
import type { Text } from "../model/manuscript";

/** How well a thing is supported: shown in the source, conjecture, or added by the editors. */
export type Evidence = "source" | "guess" | "added";
/** `no` is the inventory number, `link` the page to read more on. */
export interface Photo { src: string; title: Text; no?: string; link?: string }
export interface Thing { id: string; label: Text; note?: Text; evidence: Evidence }
/** A text that can be read by clicking a thing. It stays in its own language. */
export interface Reading { thing: string; title: string; lang: "da"; stanzas: string[][]; button: Text; source: Text }
export interface Rect { x0: number; z0: number; x1: number; z1: number }
export type P3 = [number, number, number];
/** `shift` moves the picture off the line of sight, as in a drawing whose vanishing point is not in the middle; in picture heights. */
export interface View { at: P3; look: P3; fov?: number; shift?: [number, number] }

/** A room in metres. x runs from the left to the right wall seen towards the windows, z from the windows into the room, y up. */
export interface RoomDef {
  id: string;
  title: Text;
  place: Text;
  intro: Text[];
  sources: Text[];
  /** Pictures the room was built from. `shown` puts them on the page; otherwise they are fetched on demand. */
  pictures: { photos: Photo[]; credit: Text; shown: boolean };
  /** Photographs of a thing in the room, if there are any. */
  photos?(thing: Thing): Photo[];
  reading?: Reading;
  /** Black and white, like a print. Things that were added keep their colours. */
  grey?: boolean;
  size: { w: number; l: number; h: number };
  start: View;
  /** Same standpoint as the source picture, for comparison. */
  source: View & { label: Text };
  desk: View;
  /** Where a manuscript lies on the desk. Every manuscript in public/manuscripts can be chosen; `notes` says, for a manuscript id, how it relates to this room. */
  manuscript: { at: P3; turn: number; notes?: Record<string, Text> };
  /** Fills the room; called once. */
  build(room: import("./kit").Room): void;
}
export type Mat = THREE.Material;
