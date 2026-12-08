/** Orthogonal A* router on a regular grid, with bend, crossing and overlap penalties. */
import type { Box } from './scene.ts';

export const GRID = 10;
export type Dir = 0 | 1 | 2 | 3; // right, down, left, up
const DX = [1, 0, -1, 0];
const DY = [0, 1, 0, -1];

export type Point = [number, number];

export interface RouteEnd {
  /** Candidate grid points (a bus offers many). */
  points: Point[];
  /** Required direction when leaving (start) or arriving from (goal). */
  dir?: Dir;
}

const key = (x: number, y: number) => `${x},${y}`;

export class Router {
  private blocked = new Set<string>();
  /** Unit edges already used by wires: edge key → net id. */
  private edges = new Map<string, string>();
  private vertices = new Map<string, Set<string>>();
  private bounds: { x0: number; y0: number; x1: number; y1: number };

  constructor(obstacles: Box[], bounds: Box) {
    this.bounds = {
      x0: Math.floor(bounds.x / GRID) - 6,
      y0: Math.floor(bounds.y / GRID) - 6,
      x1: Math.ceil((bounds.x + bounds.w) / GRID) + 6,
      y1: Math.ceil((bounds.y + bounds.h) / GRID) + 6,
    };
    for (const o of obstacles) {
      for (let x = Math.ceil(o.x / GRID); x <= Math.floor((o.x + o.w) / GRID); x++) {
        for (let y = Math.ceil(o.y / GRID); y <= Math.floor((o.y + o.h) / GRID); y++) this.blocked.add(key(x, y));
      }
    }
  }

  private edgeKey(ax: number, ay: number, bx: number, by: number): string {
    return ax < bx || (ax === bx && ay < by) ? `${ax},${ay},${bx},${by}` : `${bx},${by},${ax},${ay}`;
  }

  /** Returns the polyline in pixels, or null if there is no path. */
  route(net: string, start: RouteEnd, goal: RouteEnd): Point[] | null {
    const toGrid = (p: Point): Point => [Math.round(p[0] / GRID), Math.round(p[1] / GRID)];
    const goals = new Set(goal.points.map((p) => key(...toGrid(p))));
    const goalCells = goal.points.map(toGrid);
    const starts = new Set(start.points.map((p) => key(...toGrid(p))));
    const h = (x: number, y: number) => Math.min(...goalCells.map(([gx, gy]) => Math.abs(gx - x) + Math.abs(gy - y)));

    interface State {
      x: number;
      y: number;
      d: number;
      g: number;
      f: number;
      parent?: State;
    }
    const heap: State[] = [];
    const push = (s: State) => {
      heap.push(s);
      let i = heap.length - 1;
      while (i > 0) {
        const p = (i - 1) >> 1;
        if (heap[p]!.f <= s.f) break;
        heap[i] = heap[p]!;
        i = p;
      }
      heap[i] = s;
    };
    const pop = (): State => {
      const top = heap[0]!;
      const last = heap.pop()!;
      if (heap.length) {
        let i = 0;
        for (;;) {
          let c = 2 * i + 1;
          if (c >= heap.length) break;
          if (c + 1 < heap.length && heap[c + 1]!.f < heap[c]!.f) c++;
          if (heap[c]!.f >= last.f) break;
          heap[i] = heap[c]!;
          i = c;
        }
        heap[i] = last;
      }
      return top;
    };

    const best = new Map<string, number>();
    for (const p of start.points) {
      const [x, y] = toGrid(p);
      push({ x, y, d: start.dir ?? -1, g: 0, f: h(x, y) });
    }
    const { x0, y0, x1, y1 } = this.bounds;

    while (heap.length) {
      const s = pop();
      if (goals.has(key(s.x, s.y))) {
        const cells: Point[] = [];
        for (let c: State | undefined = s; c; c = c.parent) cells.unshift([c.x, c.y]);
        this.commit(net, cells);
        return simplify(cells).map(([x, y]) => [x * GRID, y * GRID]);
      }
      for (let d = 0; d < 4; d++) {
        if (s.d >= 0 && d === (s.d + 2) % 4) continue; // no U-turns
        const x = s.x + DX[d]!;
        const y = s.y + DY[d]!;
        if (x < x0 || x > x1 || y < y0 || y > y1) continue;
        const k = key(x, y);
        const isGoal = goals.has(k);
        if (this.blocked.has(k) && !isGoal && !starts.has(k)) continue;
        let cost = 1;
        if (s.d >= 0 && d !== s.d) cost += 3;
        if (!s.parent && start.dir !== undefined && d !== start.dir) cost += 12;
        if (isGoal && goal.dir !== undefined && d !== (goal.dir + 2) % 4) cost += 12;
        const used = this.edges.get(this.edgeKey(s.x, s.y, x, y));
        if (used !== undefined) cost += used === net ? -0.5 : 60;
        const nets = this.vertices.get(k);
        if (nets && !nets.has(net)) cost += 4;
        const g = s.g + cost;
        const sk = `${x},${y},${d}`;
        if (g >= (best.get(sk) ?? Infinity)) continue;
        best.set(sk, g);
        push({ x, y, d, g, f: g + h(x, y), parent: s });
      }
    }
    return null;
  }

  private commit(net: string, cells: Point[]) {
    for (let i = 0; i < cells.length; i++) {
      const [x, y] = cells[i]!;
      const k = key(x, y);
      if (!this.vertices.has(k)) this.vertices.set(k, new Set());
      this.vertices.get(k)!.add(net);
      if (i) {
        const [px, py] = cells[i - 1]!;
        const e = this.edgeKey(px, py, x, y);
        const other = this.edges.get(e);
        if (other !== undefined && other !== net) this.overlapped = true;
        else this.edges.set(e, net);
      }
    }
  }

  /** True once two different nets were forced to share a segment. */
  overlapped = false;

  /** Points where three or more branches of the same net meet. `extra` adds stubs (buses, terminals). */
  junctions(extra: { net: string; at: Point; branches: number }[] = []): Point[] {
    const degree = new Map<string, number>();
    const bump = (net: string, x: number, y: number, by = 1) => {
      const k = `${net}|${x},${y}`;
      degree.set(k, (degree.get(k) ?? 0) + by);
    };
    for (const [e, net] of this.edges) {
      const [ax, ay, bx, by] = e.split(',').map(Number) as [number, number, number, number];
      bump(net, ax, ay);
      bump(net, bx, by);
    }
    for (const x of extra) bump(x.net, Math.round(x.at[0] / GRID), Math.round(x.at[1] / GRID), x.branches);
    const out = new Map<string, Point>();
    for (const [k, count] of degree) {
      if (count < 3) continue;
      const [x, y] = k.slice(k.lastIndexOf('|') + 1).split(',').map(Number) as [number, number];
      out.set(`${x},${y}`, [x * GRID, y * GRID]);
    }
    return [...out.values()];
  }
}

function simplify(cells: Point[]): Point[] {
  return cells.filter((c, i) => {
    const a = cells[i - 1];
    const b = cells[i + 1];
    if (!a || !b) return true;
    return !((a[0] === c[0] && c[0] === b[0]) || (a[1] === c[1] && c[1] === b[1]));
  });
}
