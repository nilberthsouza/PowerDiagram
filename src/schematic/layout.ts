/**
 * Layered layout. "from → to" flows downwards: rows come from the longest path,
 * columns from a spanning tree. Shunts and secondary devices sit beside their neighbour.
 */
import { textWidth } from '../core/text.ts';
import type { Theme } from '../core/theme.ts';
import { SYMBOL_MAP } from '../symbols/library.ts';
import { parseRef, type Equipment, type SchematicIR } from './ir.ts';

export const ROW = 80;
const SNAP = 10;
const snap = (v: number) => Math.round(v / SNAP) * SNAP;

export function labelLines(e: Equipment): string[] {
  const lines = [e.tag ?? e.name ?? ''];
  if (e.phase && !new RegExp(`\\b${e.phase}\\b`).test(lines[0]!)) lines[0] = lines[0] ? `${lines[0]} (${e.phase})` : e.phase;
  if (e.ratings?.length) lines.push(...e.ratings);
  if (e.functions?.length && e.type !== 'relay') lines.push(e.functions.join('/'));
  return lines.filter(Boolean);
}

export function autoLayout(ir: SchematicIR, theme: Theme): Map<string, { x: number; y: number }> {
  const byId = new Map(ir.equipment.map((e) => [e.id, e]));
  const power: [string, string, string?, string?][] = [];
  const signal: [string, string][] = [];
  for (const c of ir.connections) {
    const a = parseRef(c.from);
    const b = parseRef(c.to);
    if (!byId.has(a.equipment) || !byId.has(b.equipment) || a.equipment === b.equipment) continue;
    if (c.kind === 'signal') signal.push([a.equipment, b.equipment]);
    else power.push([a.equipment, b.equipment, a.terminal, b.terminal]);
  }

  // Elements drawn beside another one instead of in the vertical flow.
  const sideOf = new Map<string, string>();
  const degree = (id: string) => power.filter((p) => p[0] === id || p[1] === id);
  for (const e of ir.equipment) {
    if (e.grid || e.type === 'busbar') continue;
    const links = degree(e.id);
    if (links.length === 0) {
      const s = signal.find((p) => p[0] === e.id || p[1] === e.id);
      if (!s) continue;
      const other = s[0] === e.id ? s[1] : s[0];
      if (!sideOf.has(other)) sideOf.set(e.id, other);
    } else if (links.length === 1 && SYMBOL_MAP[e.type]?.shunt) {
      const p = links[0]!;
      const other = p[0] === e.id ? p[1] : p[0];
      const o = byId.get(other)!;
      // A shunt that is the only thing after its neighbour stays in line.
      const continues = power.some((q) => q !== p && q[0] === other);
      if (o.type !== 'busbar' && continues) sideOf.set(e.id, other);
    }
  }

  const main = ir.equipment.filter((e) => !sideOf.has(e.id)).map((e) => e.id);
  const edges = power.filter((p) => !sideOf.has(p[0]) && !sideOf.has(p[1]));
  const succ = new Map<string, string[]>(main.map((id) => [id, []]));
  const pred = new Map<string, string[]>(main.map((id) => [id, []]));
  // Drop back edges so ranks are well defined in meshed topologies.
  const state = new Map<string, number>();
  const visit = (id: string) => {
    state.set(id, 1);
    for (const [a, b] of edges) {
      if (a !== id || state.get(b) === 1) continue;
      if (!succ.get(a)!.includes(b)) {
        succ.get(a)!.push(b);
        pred.get(b)!.push(a);
      }
      if (!state.get(b)) visit(b);
    }
    state.set(id, 2);
  };
  const targets = new Set(edges.map((e) => e[1]));
  for (const id of main) if (!targets.has(id) && !state.get(id)) visit(id);
  for (const id of main) if (!state.get(id)) visit(id);

  const rank = new Map<string, number>();
  const rankOf = (id: string): number => {
    if (rank.has(id)) return rank.get(id)!;
    const preds = pred.get(id)!;
    const r = preds.length ? Math.max(...preds.map(rankOf)) + 1 : 0;
    rank.set(id, r);
    return r;
  };
  main.forEach(rankOf);
  // Pull source chains down so a second incomer meets the bus without a long drop.
  for (const id of [...main].sort((a, b) => rank.get(b)! - rank.get(a)!)) {
    const next = succ.get(id)!;
    if (next.length) {
      const r = Math.min(...next.map((n) => rank.get(n)!)) - 1;
      if (r > rank.get(id)! && pred.get(id)!.length === 0) rank.set(id, r);
    }
  }

  const children = new Map<string, string[]>(main.map((id) => [id, []]));
  const isChild = new Set<string>();
  for (const id of main) {
    const p = pred.get(id)!.find((x) => rank.get(x) === rank.get(id)! - 1) ?? pred.get(id)![0];
    if (p !== undefined) {
      children.get(p)!.push(id);
      isChild.add(id);
    }
  }
  const sides = new Map<string, string[]>();
  for (const [id, host] of sideOf) {
    if (!sides.has(host)) sides.set(host, []);
    sides.get(host)!.push(id);
  }

  const labelWidth = (id: string) => Math.max(0, ...labelLines(byId.get(id)!).map((l) => textWidth(l, theme.font, true)));
  /** Space needed left and right of the symbol centre. */
  const extent = (id: string) => ({ left: snap(Math.max(50, labelWidth(id) + 30)), right: 50 });

  const positions = new Map<string, { x: number; y: number }>();
  let cursor = 0;
  const placeSides = (host: string, x: number, y: number): number => {
    let right = x + extent(host).right;
    (sides.get(host) ?? []).forEach((id, i) => {
      const cx = snap(right + extent(id).left + 10);
      const boxed = degree(id).length === 0;
      positions.set(id, { x: cx, y: snap(y + (boxed ? 0 : 70)) });
      right = placeSides(id, cx, positions.get(id)!.y);
    });
    return right;
  };

  const place = (id: string): number => {
    const kids = children.get(id)!;
    const y = rank.get(id)! * ROW;
    const bus = byId.get(id)!.type === 'busbar';
    const sideWidth = (host: string): number => (sides.get(host) ?? []).reduce((w, s) => w + extent(s).left + extent(s).right + 10 + sideWidth(s), 0);
    let x: number;
    if (!kids.length) {
      x = snap(cursor + extent(id).left);
      cursor = x + extent(id).right + sideWidth(id) + 20;
    } else {
      const xs = kids.map(place);
      x = snap((Math.min(...xs) + Math.max(...xs)) / 2);
      if (!bus) cursor = Math.max(cursor, x + extent(id).right + sideWidth(id) + 20);
    }
    positions.set(id, { x, y });
    placeSides(id, x, y);
    return x;
  };
  const roots = main.filter((id) => !isChild.has(id));
  // Deepest trees first: they define the spine of the drawing.
  const depth = (id: string): number => 1 + Math.max(0, ...children.get(id)!.map(depth));
  roots.sort((a, b) => depth(b) - depth(a));
  roots.forEach(place);

  for (const e of ir.equipment) {
    if (e.grid) positions.set(e.id, { x: e.grid[0] * 100, y: e.grid[1] * ROW });
    else if (!positions.has(e.id)) {
      positions.set(e.id, { x: snap(cursor + 60), y: 0 });
      cursor += 140;
    }
  }
  return positions;
}
