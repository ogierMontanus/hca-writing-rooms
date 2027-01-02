import type { Manuscript, Piece } from "./manuscript";

/**
 * How far each leaf is turned and each pasted section is lifted (0 to 1). No 3D code here.
 *
 * Rules:
 * - A leaf turns only while every pasted section is down. A request to turn first lowers them.
 * - A section can be lifted only while its page is open and at rest.
 * - Where sections overlap (higher layer = on top), upper ones are lifted first and lowered last.
 * - A manuscript that can be folded starts folded up. It folds and unfolds only while every leaf is closed, and its
 *   leaves turn only while it lies open. `fold` counts the steps still folded.
 */
export class ManuscriptState {
  readonly leaves: Piece[];
  readonly pasted: Piece[];
  private value = new Map<string, number>();
  private target = new Map<string, number>();
  private held: string | null = null;
  /** Resting points of the folding, from open (0) to folded up; empty if the manuscript cannot be folded. */
  readonly foldStops: number[];
  private folded = 0;
  private foldTarget = 0;

  constructor(m: Manuscript) {
    this.leaves = m.pieces.filter((p) => p.kind === "leaf");
    this.pasted = m.pieces.filter((p) => p.kind === "pasted");
    for (const p of m.pieces) { this.value.set(p.id, 0); this.target.set(p.id, 0); }
    this.foldStops = m.folding ? [...new Set(m.folding.views.map((v) => v.at))].sort((a, b) => a - b) : [];
    this.folded = this.foldTarget = this.foldStops[this.foldStops.length - 1] ?? 0;
  }

  /** Steps still folded, as it is now (a fraction while moving) and as it is going to be. */
  get fold(): number { return this.folded; }
  get foldGoal(): number { return this.foldTarget; }
  /** Unfolds (-1) or folds (1) to the next resting point. Closes the leaves first. */
  canFold(direction: 1 | -1): boolean {
    return direction === 1 ? this.foldStops.some((s) => s > this.foldTarget) : this.foldStops.some((s) => s < this.foldTarget);
  }
  foldStep(direction: 1 | -1): boolean { return this.foldTo(direction === 1 ? this.foldStops.find((s) => s > this.foldTarget) : this.foldStops.findLast((s) => s < this.foldTarget)); }
  foldTo(at: number | undefined): boolean {
    if (at === undefined || !this.foldStops.includes(at) || this.held) return false;
    if (at > 0) { for (const p of this.pasted) this.target.set(p.id, 0); for (const l of this.leaves) this.target.set(l.id, 0); }
    this.foldTarget = at;
    return true;
  }
  private get closed(): boolean { return this.leaves.every((l) => this.get(l.id) === 0 && this.goal(l.id) === 0); }

  /** Opens the manuscript at once with this many leaves turned and every pasted section down. */
  jump(position: number): void {
    this.held = null;
    this.folded = this.foldTarget = 0;
    const set = (id: string, v: number) => { this.value.set(id, v); this.target.set(id, v); };
    for (const p of this.pasted) set(p.id, 0);
    this.leaves.forEach((l, i) => set(l.id, i < position ? 1 : 0));
  }

  get(id: string): number { return this.value.get(id) ?? 0; }
  goal(id: string): number { return this.target.get(id) ?? 0; }

  /** Number of leaves that are, or are about to be, turned to the left. */
  get position(): number { return this.leaves.filter((l) => this.goal(l.id) === 1).length; }
  get atRest(): boolean { return this.held === null && this.folded === this.foldTarget && [...this.value].every(([id, v]) => v === this.target.get(id)); }

  canTurn(direction: 1 | -1): boolean {
    if (this.folded > 0 || this.foldTarget > 0) return false;
    return direction === 1 ? this.position < this.leaves.length : this.position > 0;
  }

  turn(direction: 1 | -1): boolean {
    if (!this.canTurn(direction)) return false;
    const leaf = this.leaves[direction === 1 ? this.position : this.position - 1]!;
    for (const p of this.pasted) this.target.set(p.id, 0);
    this.target.set(leaf.id, direction === 1 ? 1 : 0);
    return true;
  }

  /** Sections on the pages now open, topmost first. */
  reachable(): Piece[] {
    return this.pasted
      .filter((p) => {
        const i = this.leaves.findIndex((l) => l.id === p.attach!.to);
        return p.attach!.side === "recto" ? i === this.position : i === this.position - 1;
      })
      .sort((a, b) => b.attach!.layer - a.attach!.layer);
  }

  /** Moves to the page that carries this section, and lifts or lowers it there. Sections under it are laid down. */
  show(id: string, lifted: boolean): boolean {
    const p = this.pasted.find((q) => q.id === id);
    if (!p) return false;
    const i = this.leaves.findIndex((l) => l.id === p.attach!.to), wanted = p.attach!.side === "recto" ? i : i + 1;
    while (this.position < wanted) this.turn(1);
    while (this.position > wanted) this.turn(-1);
    const ok = this.lift(id, lifted);
    if (ok) for (const q of this.neighbours(p, false)) this.target.set(q.id, 0);
    return ok;
  }

  private neighbours(p: Piece, above: boolean): Piece[] {
    return this.pasted.filter((q) => q.attach!.to === p.attach!.to && q.attach!.side === p.attach!.side &&
      (above ? q.attach!.layer > p.attach!.layer : q.attach!.layer < p.attach!.layer));
  }

  lift(id: string, up = this.goal(id) === 0): boolean {
    const p = this.reachable().find((q) => q.id === id);
    if (!p || this.leafHeld) return false;
    this.target.set(id, up ? 1 : 0);
    for (const q of this.neighbours(p, up)) this.target.set(q.id, up ? 1 : 0);
    return true;
  }

  private get leafHeld(): boolean { return this.leaves.some((l) => l.id === this.held); }

  /** May this piece be moved right now? Its neighbours and the leaf must be at rest and out of the way. */
  free(id: string): boolean {
    if (this.folded > 0) return false;
    const leafMoving = this.leaves.some((l) => this.get(l.id) !== 0 && this.get(l.id) !== 1);
    const leaf = this.leaves.findIndex((l) => l.id === id);
    if (leaf >= 0) {
      const otherMoving = this.leaves.some((l) => l.id !== id && this.get(l.id) !== 0 && this.get(l.id) !== 1);
      const next = this.get(id) < 1 ? this.leaves.slice(0, leaf).every((l) => this.get(l.id) === 1)
        : this.leaves.slice(leaf + 1).every((l) => this.get(l.id) === 0);
      return !otherMoving && next && this.pasted.every((p) => this.get(p.id) === 0 && p.id !== this.held);
    }
    const p = this.pasted.find((q) => q.id === id);
    if (!p || leafMoving || this.leafHeld) return false;
    // Going down is always allowed: a leaf that is waiting to turn depends on it.
    const goingDown = this.goal(id) === 0 && this.get(id) > 0;
    if (!goingDown && (!this.reachable().includes(p) || this.leaves.some((l) => this.get(l.id) !== this.goal(l.id)))) return false;
    return this.neighbours(p, true).every((q) => this.get(q.id) === 1) &&
      this.neighbours(p, false).every((q) => this.get(q.id) === 0);
  }

  hold(id: string): boolean {
    if (!this.free(id)) return false;
    this.held = id;
    return true;
  }
  drag(v: number): void {
    if (this.held) this.value.set(this.held, Math.min(1, Math.max(0, v)));
  }
  release(): void {
    if (this.held) this.target.set(this.held, this.get(this.held) > 0.5 ? 1 : 0);
    this.held = null;
    // A leaf let go on the other side takes the request to lift a section on the old page with it.
    const open = this.reachable();
    for (const p of this.pasted) if (!open.includes(p)) this.target.set(p.id, 0);
  }

  /** Moves everything that may move towards its goal. Returns true if something changed. */
  tick(step: number): boolean {
    let changed = false;
    if (this.folded !== this.foldTarget && this.closed) {
      const v = this.folded, goal = this.foldTarget;
      this.folded = goal > v ? Math.min(goal, v + step) : Math.max(goal, v - step);
      changed = true;
    }
    for (const [id, goal] of this.target) {
      const v = this.get(id);
      if (id === this.held || v === goal || !this.free(id)) continue;
      this.value.set(id, goal > v ? Math.min(goal, v + step) : Math.max(goal, v - step));
      changed = true;
    }
    return changed;
  }
}
